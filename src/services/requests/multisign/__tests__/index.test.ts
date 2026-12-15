import api from '@/services/api';
import { requestMultisign } from '../index';

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));

jest.mock('react-toastify', () => ({
  toast: { warning: jest.fn(), error: jest.fn() },
}));

const mockedGet = api.get as jest.Mock;

const signers = [
  { address: 'klv1a', weight: 1, signed: true },
  { address: 'klv1b', weight: 1, signed: false },
];

describe('requestMultisign', () => {
  beforeEach(() => mockedGet.mockReset());

  it('exposes the lowercase threshold the API sends as Threshold', async () => {
    mockedGet.mockResolvedValue([{ hash: 'a', threshold: 2, signers }]);

    const result = await requestMultisign('klv1a');

    expect(result).toEqual([
      { hash: 'a', Threshold: 2, signers, noSignerSigned: true },
    ]);
    expect(result[0]).not.toHaveProperty('threshold');
  });

  it('keeps reading the capitalised key the old API sent', async () => {
    mockedGet.mockResolvedValue([{ hash: 'a', Threshold: 3, signers }]);

    const [tx] = await requestMultisign('klv1a');

    expect(tx.Threshold).toBe(3);
  });

  it('skips entries that are not objects instead of losing the list', async () => {
    mockedGet.mockResolvedValue([null, 'x', { hash: 'a', threshold: 1 }]);

    expect(await requestMultisign('klv1a')).toEqual([
      { hash: 'a', Threshold: 1, noSignerSigned: true },
    ]);
  });

  it('flags, without hiding, records no signer has signed yet', async () => {
    const unsigned = {
      hash: 'proposed',
      threshold: 2,
      signers: signers.map(signer => ({ ...signer, signed: false })),
      raw: { RawData: {}, Signature: [] },
    };
    const signed = {
      hash: 'cosigned',
      threshold: 2,
      signers,
      raw: { RawData: {}, Signature: ['c2ln'] },
    };
    const markedOnly = {
      hash: 'marked-only',
      threshold: 2,
      signers,
      raw: { RawData: {} },
    };
    mockedGet.mockResolvedValue([unsigned, signed, markedOnly]);

    const result = await requestMultisign('klv1a');

    expect(result.map((tx: { hash: string }) => tx.hash)).toEqual([
      'proposed',
      'cosigned',
      'marked-only',
    ]);
    expect(
      result.map((tx: { noSignerSigned: boolean }) => tx.noSignerSigned),
    ).toEqual([true, false, true]);
  });

  it('returns an empty list when the API answers with an error', async () => {
    mockedGet.mockResolvedValue({ data: null, error: 'x' });

    expect(await requestMultisign('klv1a')).toEqual([]);
  });

  it('returns an empty list when the body is not a list', async () => {
    mockedGet.mockResolvedValue({ hash: 'a', threshold: 1 });

    expect(await requestMultisign('klv1a')).toEqual([]);
  });

  it('does not call the API without a wallet', async () => {
    expect(await requestMultisign('')).toEqual([]);
    expect(mockedGet).not.toHaveBeenCalled();
  });
});
