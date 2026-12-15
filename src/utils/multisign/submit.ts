import { Transaction } from '@klever/connect';
import api from '@/services/api';
import { Service } from '@/types';
import {
  hasSignatures,
  MULTISIGN_UNSIGNED_ERROR,
  multisignPostErrorMessage,
  shouldSignMultisignTx,
} from '.';

interface IMultisignSigner {
  signTransaction: (tx: Transaction) => Promise<{ toJSON: () => unknown }>;
}

interface IUnsignedMultisignTx {
  txHash: string;
  result: { RawData: Record<string, unknown> } & Record<string, unknown>;
}

export interface ISubmitMultisignTx {
  wallet: IMultisignSigner;
  unsignedTx: IUnsignedMultisignTx;
  address: string;
  downloadJSON: boolean;
  signTx: boolean;
}

export interface IMultisignSubmitResult {
  ok: boolean;
  message: string;
}

const downloadMultisignJSON = (
  hash: string,
  RawData: Record<string, unknown>,
  Signature: string[],
) => {
  const blob = new Blob([JSON.stringify({ RawData, Signature }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `multisign-${hash}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const submitMultisignTx = async ({
  wallet,
  unsignedTx,
  address,
  downloadJSON,
  signTx,
}: ISubmitMultisignTx): Promise<IMultisignSubmitResult> => {
  let rawData = unsignedTx.result.RawData;
  let Signature: string[] = [];
  const sign = shouldSignMultisignTx(downloadJSON, signTx);

  if (sign) {
    const signedTx = await wallet.signTransaction(
      Transaction.fromTransaction(unsignedTx.result as never),
    );
    const signedJSON = signedTx.toJSON() as {
      RawData: Record<string, unknown>;
      Signature?: string[];
    };
    rawData = signedJSON.RawData;
    Signature = Array.isArray(signedJSON.Signature) ? signedJSON.Signature : [];
  }

  if ((sign || !downloadJSON) && !hasSignatures(Signature)) {
    return { ok: false, message: MULTISIGN_UNSIGNED_ERROR };
  }

  if (downloadJSON) {
    downloadMultisignJSON(unsignedTx.txHash, rawData, Signature);
    return { ok: true, message: 'Transaction built and saved' };
  }

  const multiSignRes = await api.post({
    route: 'transaction',
    service: Service.MULTISIGN,
    body: {
      hash: unsignedTx.txHash,
      address,
      raw: { rawData, Signature },
    },
    tries: 1,
  });

  if (multiSignRes?.error) {
    return {
      ok: false,
      message: multisignPostErrorMessage(multiSignRes.error, false),
    };
  }

  return { ok: true, message: 'Transaction built and signed' };
};
