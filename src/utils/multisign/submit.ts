import { Transaction } from '@klever/connect';
import api from '@/services/api';
import { Service } from '@/types';
import {
  hasSignatures,
  isAlreadySignedError,
  isMultisigPendingError,
  MULTISIGN_PENDING_JSON_MESSAGE,
  MULTISIGN_PENDING_MESSAGE,
  MULTISIGN_UNSIGNED_ERROR,
  multisignPostErrorMessage,
  shouldSignMultisignTx,
} from '.';
import { buildMultisignExport, IMultisignExport } from './export';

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
  exportFile?: IMultisignExport;
}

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
    let signedTx: { toJSON: () => unknown };
    try {
      signedTx = await wallet.signTransaction(
        Transaction.fromTransaction(unsignedTx.result as never),
      );
    } catch (error) {
      if (!isMultisigPendingError(error)) throw error;
      return {
        ok: true,
        message: downloadJSON
          ? MULTISIGN_PENDING_JSON_MESSAGE
          : MULTISIGN_PENDING_MESSAGE,
      };
    }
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
    return {
      ok: true,
      message: '',
      exportFile: buildMultisignExport(unsignedTx.txHash, rawData, Signature),
    };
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

  if (multiSignRes?.error && !isAlreadySignedError(multiSignRes.error)) {
    return {
      ok: false,
      message: multisignPostErrorMessage(multiSignRes.error, false),
    };
  }

  return { ok: true, message: 'Transaction built and signed' };
};
