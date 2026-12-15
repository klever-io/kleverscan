import api from '@/services/api';
import { Transaction } from '@klever/connect';
import { MULTISIGN_STALE_NONCE_ERROR, MULTISIGN_UNSIGNED_ERROR } from '.';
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

const capturedDownloads: { name: string; body: Blob }[] = [];

beforeAll(() => {
  Object.assign(URL, {
    createObjectURL: jest.fn(() => 'blob:mock'),
    revokeObjectURL: jest.fn(),
  });
});

beforeEach(() => {
  mockedPost.mockReset();
  mockedFromTransaction.mockClear();
  capturedDownloads.length = 0;
  (URL.createObjectURL as jest.Mock).mockImplementation((blob: Blob) => {
    capturedDownloads.push({ name: '', body: blob });
    return 'blob:mock';
  });
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    capturedDownloads[capturedDownloads.length - 1].name = this.download;
  });
});

afterEach(() => jest.restoreAllMocks());

const downloadedJSON = () =>
  new Promise<unknown>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(JSON.parse(String(reader.result)));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(capturedDownloads[0].body);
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

describe('submitMultisignTx as a JSON download', () => {
  it('downloads the transaction unsigned when signing is off', async () => {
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
    expect(capturedDownloads[0].name).toBe('multisign-abc123.json');
    expect(await downloadedJSON()).toEqual({ RawData, Signature: [] });
    expect(result).toEqual({
      ok: true,
      message: 'Transaction built and saved',
    });
  });

  it('does not save a file as signed when the wallet returns no signature', async () => {
    const result = await submitMultisignTx({
      wallet: walletReturning({ RawData }),
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: true,
      signTx: true,
    });

    expect(result).toEqual({ ok: false, message: MULTISIGN_UNSIGNED_ERROR });
    expect(capturedDownloads).toHaveLength(0);
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('downloads the transaction signed when signing is on', async () => {
    const wallet = walletReturning({ RawData, Signature: ['c2ln'] });

    await submitMultisignTx({
      wallet,
      unsignedTx,
      address: 'klv1sender',
      downloadJSON: true,
      signTx: true,
    });

    expect(wallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(mockedPost).not.toHaveBeenCalled();
    expect(await downloadedJSON()).toEqual({ RawData, Signature: ['c2ln'] });
  });
});
