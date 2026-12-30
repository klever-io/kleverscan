import api from '@/services/api';
import { Transaction } from '@klever/connect';
import {
  MULTISIGN_PENDING_JSON_MESSAGE,
  MULTISIGN_PENDING_MESSAGE,
  MULTISIGN_STALE_NONCE_ERROR,
  MULTISIGN_UNSIGNED_ERROR,
} from '.';
import { submitMultisignTx } from './submit';

jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn(tx => ({ built: tx })) },
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

const mockedPost = api.post as jest.Mock;
const mockedFromTransaction = Transaction.fromTransaction as jest.Mock;

const RawData = { Sender: 'c2VuZGVy', Nonce: 7 };
const unsignedTx = { txHash: 'abc123', result: { RawData } };

const walletReturning = (json: unknown) => ({
  signTransaction: jest.fn().mockResolvedValue({ toJSON: () => json }),
});

const walletRejecting = (message: string) => ({
  signTransaction: jest.fn().mockRejectedValue(new Error(message)),
});

const PENDING_REJECTION = 'Failed to sign transaction: MULTISIG_PENDING';

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  mockedPost.mockReset();
  mockedFromTransaction.mockClear();
});

describe('submitMultisignTx to the Multisign service', () => {
  it('signs and posts even when the sign choice is off', async () => {
    const wallet = walletReturning({ RawData, Signature: ['c2ln'] });
    mockedPost.mockResolvedValue({ data: {}, error: '' });

    const result = await submitMultisignTx({
      wallet,
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: false,
      signTx: false,
    });

    expect(wallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(mockedFromTransaction).toHaveBeenCalledWith(unsignedTx.result);
    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(mockedPost).toHaveBeenCalledWith(
      expect.objectContaining({
        route: 'transaction',
        tries: 1,
        body: {
          hash: 'abc123',
          address: 'klv1sender',
          raw: { rawData: RawData, Signature: ['c2ln'] },
        },
      }),
    );
    expect(result).toEqual({
      ok: true,
      message: 'Transaction built and signed',
    });
  });

  it('does not post when the wallet returns no signature', async () => {
    for (const json of [
      { RawData, Signature: [] },
      { RawData, Signature: [''] },
      { RawData },
    ]) {
      const result = await submitMultisignTx({
        wallet: walletReturning(json),
        unsignedTx,
        address: 'klv1sender',
        downloadJSON: false,
        signTx: true,
      });

      expect(result).toEqual({ ok: false, message: MULTISIGN_UNSIGNED_ERROR });
    }
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it("returns the service's message when the post is refused", async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'transaction chain id does not match this network',
    });

    const result = await submitMultisignTx({
      wallet: walletReturning({ RawData, Signature: ['c2ln'] }),
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: false,
      signTx: true,
    });

    expect(result).toEqual({
      ok: false,
      message: 'Transaction chain id does not match this network',
    });
  });

  it('returns the stale nonce message when the nonce was already used', async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'transaction nonce is lower than account nonce',
    });

    const result = await submitMultisignTx({
      wallet: walletReturning({ RawData, Signature: ['c2ln'] }),
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: false,
      signTx: true,
    });

    expect(result).toEqual({ ok: false, message: MULTISIGN_STALE_NONCE_ERROR });
  });
});

describe('submitMultisignTx when the wallet hands the transaction to Multisign itself', () => {
  it.each([
    [false, true, MULTISIGN_PENDING_MESSAGE],
    [true, true, MULTISIGN_PENDING_JSON_MESSAGE],
  ])(
    'succeeds without posting or a file when it still waits for signers (download: %s)',
    async (downloadJSON, signTx, message) => {
      const result = await submitMultisignTx({
        wallet: walletRejecting(PENDING_REJECTION),
        unsignedTx,
        address: 'klv1sender',
        downloadJSON,
        signTx,
      });

      expect(result).toEqual({ ok: true, message });
      expect(mockedPost).not.toHaveBeenCalled();
    },
  );

  it('succeeds when the service already holds every signature it is sent', async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'address has already signed this transaction',
    });

    const result = await submitMultisignTx({
      wallet: walletReturning({ RawData, Signature: ['c2ln', 'b3RoZXI='] }),
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: false,
      signTx: true,
    });

    expect(result).toEqual({
      ok: true,
      message: 'Transaction built and signed',
    });
  });

  it('still throws when the user rejects in the wallet', async () => {
    await expect(
      submitMultisignTx({
        wallet: walletRejecting('Failed to sign transaction: Unknown error'),
        unsignedTx,
        address: 'klv1sender',
        downloadJSON: false,
        signTx: true,
      }),
    ).rejects.toThrow('Unknown error');
    expect(mockedPost).not.toHaveBeenCalled();
  });
});

describe('submitMultisignTx as a JSON export', () => {
  it('returns the transaction unsigned when signing is off', async () => {
    const wallet = walletReturning({ RawData, Signature: ['c2ln'] });

    const result = await submitMultisignTx({
      wallet,
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: true,
      signTx: false,
    });

    expect(wallet.signTransaction).not.toHaveBeenCalled();
    expect(mockedPost).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    expect(result.exportFile?.fileName).toBe('multisign-abc123.json');
    expect(result.exportFile?.signatures).toBe(0);
    expect(JSON.parse(result.exportFile!.text)).toEqual({
      RawData,
      Signature: [],
    });
  });

  it('returns no file when the wallet returns no signature', async () => {
    const result = await submitMultisignTx({
      wallet: walletReturning({ RawData }),
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: true,
      signTx: true,
    });

    expect(result).toEqual({ ok: false, message: MULTISIGN_UNSIGNED_ERROR });
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('returns the transaction signed when signing is on', async () => {
    const wallet = walletReturning({ RawData, Signature: ['c2ln'] });

    const result = await submitMultisignTx({
      wallet,
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: true,
      signTx: true,
    });

    expect(wallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(mockedPost).not.toHaveBeenCalled();
    expect(result.exportFile?.signatures).toBe(1);
    expect(JSON.parse(result.exportFile!.text)).toEqual({
      RawData,
      Signature: ['c2ln'],
    });
  });

  it('starts no download by itself', async () => {
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click');

    await submitMultisignTx({
      wallet: walletReturning({ RawData, Signature: ['c2ln'] }),
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: true,
      signTx: true,
    });

    expect(click).not.toHaveBeenCalled();
  });
});
