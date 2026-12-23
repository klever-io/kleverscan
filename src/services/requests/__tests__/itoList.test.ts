import api from '@/services/api';
import {
  addFailedKey,
  assetsByIdCall,
  itoAssetIds,
  itoListCall,
  itoRequestKey,
  itoSummaryCall,
  itoTableRequest,
  joinItoAssets,
  readItoStatus,
  removeFailedKey,
} from '../ito/list';

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const apiGet = api.get as jest.Mock;

const ito = (assetId: string, extra: object = {}) =>
  ({
    assetId,
    isActive: true,
    maxAmount: 1_000_000,
    mintedAmount: 250_000,
    receiverAddress: 'klv1receiver',
    packData: [{ key: 'KLV', packs: [{ amount: 1_000, price: 2_000_000 }] }],
    ...extra,
  }) as any;

const asset = (assetId: string, precision: number, extra: object = {}) =>
  ({
    assetId,
    precision,
    name: `${assetId} name`,
    ticker: assetId.split('-')[0],
    assetType: 'Fungible',
    logo: 'logo.png',
    verified: false,
    ...extra,
  }) as any;

const listResponse = (itos: unknown[], pagination: object = {}) => ({
  data: { itos },
  pagination: { totalPages: 1, totalRecords: itos.length, ...pagination },
  error: '',
});

beforeEach(() => apiGet.mockReset());

describe('readItoStatus', () => {
  it('is ended only for exactly that value', () => {
    expect(readItoStatus({ status: 'ended' })).toBe('ended');
  });

  it('falls back to active for anything else a URL can carry', () => {
    expect(readItoStatus(undefined)).toBe('active');
    expect(readItoStatus({})).toBe('active');
    expect(readItoStatus({ status: 'Ended' })).toBe('active');
    expect(readItoStatus({ status: ['ended', 'active'] })).toBe('active');
    expect(readItoStatus({ status: '' })).toBe('active');
  });

  it('still reads the old page link for the ended list', () => {
    expect(readItoStatus({ active: 'false' })).toBe('ended');
  });

  it('lets the status filter win over the old link, and ignores other old values', () => {
    expect(readItoStatus({ active: 'false', status: 'active' })).toBe('active');
    expect(readItoStatus({ active: 'true' })).toBe('active');
    expect(readItoStatus({ active: ['false', 'true'] })).toBe('active');
    expect(readItoStatus({ active: 'False' })).toBe('active');
  });
});

describe('itoListCall', () => {
  it('asks for active offerings as active=true and ended as active=false', async () => {
    apiGet.mockResolvedValue(listResponse([]));
    await itoListCall(2, 20, 'active');
    await itoListCall(1, 10, 'ended', 'KLV');
    expect(apiGet).toHaveBeenNthCalledWith(1, {
      route: 'ito/list',
      query: { page: 2, limit: 20, active: true },
    });
    expect(apiGet).toHaveBeenNthCalledWith(2, {
      route: 'ito/list',
      query: { page: 1, limit: 10, active: false, asset: 'KLV' },
    });
  });

  it('rejects an error answer instead of passing it on as an empty list', async () => {
    apiGet.mockResolvedValue({ error: 'boom', data: null });
    await expect(itoListCall(1, 10, 'active')).rejects.toThrow('boom');
  });

  it('rejects an answer without a list', async () => {
    apiGet.mockResolvedValue({ error: '', data: {} });
    await expect(itoListCall(1, 10, 'active')).rejects.toThrow();
  });
});

describe('itoAssetIds', () => {
  it('collects the sold assets and their currencies once each', () => {
    expect(
      itoAssetIds([
        ito('AAA-1'),
        ito('BBB-2', {
          packData: [
            { key: 'KLV', packs: [] },
            { key: 'USDX-9ZZZ', packs: [] },
          ],
        }),
        ito('CCC-3', { packData: undefined }),
      ]),
    ).toEqual(['AAA-1', 'KLV', 'BBB-2', 'USDX-9ZZZ', 'CCC-3']);
  });
});

describe('assetsByIdCall', () => {
  it('looks the ids up in calls of fifty and keys the answer by id', async () => {
    const ids = Array.from({ length: 60 }, (_, index) => `A${index}`);
    apiGet
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [asset('A0', 2)] },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [asset('A55', 4)] },
      });
    const assets = await assetsByIdCall(ids);
    expect(apiGet).toHaveBeenCalledTimes(2);
    expect(apiGet.mock.calls[0][0].query.limit).toBe(50);
    expect(apiGet.mock.calls[1][0].query).toEqual({
      asset: ids.slice(50).join(','),
      limit: 10,
    });
    expect(Object.keys(assets)).toEqual(['A0', 'A55']);
  });

  it('rejects when a lookup fails', async () => {
    apiGet.mockResolvedValue({ error: 'down' });
    await expect(assetsByIdCall(['A'])).rejects.toThrow('down');
  });

  it('answers an empty map when the lookup returns no asset list', async () => {
    apiGet.mockResolvedValueOnce({ error: '' });
    expect(await assetsByIdCall(['A'])).toEqual({});
    apiGet.mockResolvedValueOnce({ error: '', data: {} });
    expect(await assetsByIdCall(['A'])).toEqual({});
  });
});

describe('joinItoAssets', () => {
  const assets = {
    'AAA-1': asset('AAA-1', 3, {
      royalties: { itoFixed: 5_000_000, itoPercentage: 12 },
    }),
    KLV: asset('KLV', 6),
    'TKN-1AB2': asset('TKN-1AB2', 4),
  };

  it('divides amounts by the asset precision and prices by the currency precision', () => {
    const [parsed] = joinItoAssets(
      [
        ito('AAA-1', {
          packData: [
            { key: 'KLV', packs: [{ amount: 1_000, price: 2_000_000 }] },
            { key: 'TKN-1AB2', packs: [{ amount: 5_000, price: 1_500 }] },
          ],
        }),
      ],
      assets,
    );
    expect(parsed.maxAmount).toBe(1_000);
    expect(parsed.mintedAmount).toBe(250);
    expect(parsed.packData).toEqual([
      {
        key: 'KLV',
        precision: 6,
        packs: [{ amount: 1, price: 2, rawPrice: 2_000_000 }],
      },
      {
        key: 'TKN-1AB2',
        precision: 4,
        packs: [{ amount: 5, price: 0.15, rawPrice: 1_500 }],
      },
    ]);
    expect(parsed).toMatchObject({
      name: 'AAA-1 name',
      ticker: 'AAA',
      assetType: 'Fungible',
      precision: 3,
      logo: 'logo.png',
      assetLogo: 'logo.png',
      verified: false,
      royalties: { fixed: 5, percentage: 12 },
    });
  });

  it('does not change the response it was given', () => {
    const raw = ito('AAA-1');
    const before = JSON.stringify(raw);
    joinItoAssets([raw], assets);
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('leaves out an offering whose asset is unknown, and keeps the rest', () => {
    const parsed = joinItoAssets([ito('ZZZ-9'), ito('AAA-1')], assets);
    expect(parsed.map(item => item.assetId)).toEqual(['AAA-1']);
  });

  it('warns with the asset id when it leaves an offering out, and only then', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      joinItoAssets([ito('AAA-1')], assets);
      expect(warn).not.toHaveBeenCalled();
      joinItoAssets([ito('ZZZ-9')], assets);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]).toContain('ZZZ-9');
    } finally {
      warn.mockRestore();
    }
  });

  it('carries startTime through to the row', () => {
    const [row] = joinItoAssets([ito('AAA-1', { startTime: 1234 })], assets);
    expect(row.startTime).toBe(1234);
  });

  it('leaves out a currency whose precision is unknown', () => {
    const [parsed] = joinItoAssets(
      [
        ito('AAA-1', {
          packData: [
            { key: 'NOPE-0000', packs: [{ amount: 1, price: 1 }] },
            { key: 'KLV', packs: [{ amount: 1_000, price: 1_000_000 }] },
          ],
        }),
      ],
      assets,
    );
    expect(parsed.packData.map(info => info.key)).toEqual(['KLV']);
  });

  it('keeps a currency whose pack list is missing, with no packs', () => {
    const [parsed] = joinItoAssets(
      [ito('AAA-1', { packData: [{ key: 'KLV' }] })],
      assets,
    );
    expect(parsed.packData).toEqual([{ key: 'KLV', precision: 6, packs: [] }]);
  });

  it('reads a missing maximum as zero, an offering without a cap', () => {
    const [parsed] = joinItoAssets([ito('AAA-1', { maxAmount: undefined })], {
      'AAA-1': asset('AAA-1', 3),
    });
    expect(parsed.maxAmount).toBe(0);
  });

  it('reads a royalty block with neither field as zero', () => {
    const [parsed] = joinItoAssets([ito('AAA-1')], {
      'AAA-1': asset('AAA-1', 0, { royalties: {} }),
      KLV: asset('KLV', 6),
    });
    expect(parsed.royalties).toEqual({ fixed: 0, percentage: 0 });
  });

  it('reads a missing minted amount, pack list and royalties as empty', () => {
    const [parsed] = joinItoAssets(
      [ito('AAA-1', { mintedAmount: undefined, packData: undefined })],
      { 'AAA-1': asset('AAA-1', 0) },
    );
    expect(parsed.mintedAmount).toBe(0);
    expect(parsed.packData).toEqual([]);
    expect(parsed.royalties).toEqual({ fixed: 0, percentage: 0 });
  });
});

describe('joinItoAssets with an empty currency entry', () => {
  const assets = { 'AAA-1': asset('AAA-1', 3), KLV: asset('KLV', 6) };

  it('skips a null entry in the pack list and keeps the valid currency', () => {
    const packData = [
      null,
      { key: 'KLV', packs: [{ amount: 1_000, price: 2_000_000 }] },
    ];
    const [parsed] = joinItoAssets([ito('AAA-1', { packData })], assets);
    expect(parsed.packData).toEqual([
      {
        key: 'KLV',
        precision: 6,
        packs: [{ amount: 1, price: 2, rawPrice: 2_000_000 }],
      },
    ]);
    expect(parsed.packData).not.toBe(packData);
  });

  it('keeps every entry when none is empty', () => {
    const packData = [
      { key: 'KLV', packs: [{ amount: 1_000, price: 2_000_000 }] },
    ];
    const [parsed] = joinItoAssets([ito('AAA-1', { packData })], assets);
    expect(parsed.packData.map(info => info.key)).toEqual(['KLV']);
  });

  it('keeps a royalty of zero and falls back to zero when it is absent', () => {
    const [zero] = joinItoAssets([ito('AAA-1')], {
      ...assets,
      'AAA-1': asset('AAA-1', 3, {
        royalties: { itoFixed: 0, itoPercentage: 0 },
      }),
    });
    expect(zero.royalties).toEqual({ fixed: 0, percentage: 0 });
    const [absent] = joinItoAssets([ito('AAA-1')], assets);
    expect(absent.royalties).toEqual({ fixed: 0, percentage: 0 });
  });
});

describe('itoRequestKey', () => {
  const base = { status: 'ended', asset: 'AAA-1', page: '2', limit: '20' };

  it('is the same for the same request', () => {
    expect(itoRequestKey({ ...base }, 0)).toBe(itoRequestKey({ ...base }, 0));
  });

  it('differs when status, asset, page, limit or the retry counter differs', () => {
    const key = itoRequestKey(base, 0);
    expect(itoRequestKey({ ...base, status: 'active' }, 0)).not.toBe(key);
    expect(itoRequestKey({ ...base, asset: 'BBB-2' }, 0)).not.toBe(key);
    expect(itoRequestKey({ ...base, page: '3' }, 0)).not.toBe(key);
    expect(itoRequestKey({ ...base, limit: '50' }, 0)).not.toBe(key);
    expect(itoRequestKey(base, 1)).not.toBe(key);
  });

  it('ignores URL params the request does not read, and reads a bad page as the default', () => {
    expect(itoRequestKey({ ...base, utm: 'x', tab: 'y' }, 0)).toBe(
      itoRequestKey(base, 0),
    );
    expect(itoRequestKey({ page: 'Infinity' }, 0)).toBe(
      itoRequestKey({ page: '1', limit: '10' }, 0),
    );
    expect(itoRequestKey(undefined, 0)).toBe(
      itoRequestKey({ status: 'bogus' }, 0),
    );
  });
});

describe('itoTableRequest', () => {
  it('reads status and asset from the URL and nothing else', async () => {
    apiGet
      .mockResolvedValueOnce(listResponse([ito('AAA-1')]))
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [asset('AAA-1', 0), asset('KLV', 6)] },
      });
    const response = await itoTableRequest(3, 20, {
      status: 'ended',
      asset: 'AAA-1',
      page: '3',
      limit: '20',
      tab: 'x',
    });
    expect(apiGet.mock.calls[0][0].query).toEqual({
      page: 3,
      limit: 20,
      active: false,
      asset: 'AAA-1',
    });
    expect(apiGet.mock.calls[1][0].query).toEqual({
      asset: 'AAA-1,KLV',
      limit: 2,
    });
    expect((response.data as any).itos).toHaveLength(1);
    expect(response.pagination?.totalRecords).toBe(1);
  });

  it('sends no asset filter when the URL has none, whatever else it holds', async () => {
    apiGet.mockResolvedValueOnce(listResponse([]));
    await itoTableRequest(1, 10, { tab: 'x', asset: ['A', 'B'], foo: 'bar' });
    expect(apiGet.mock.calls[0][0].query).toEqual({
      page: 1,
      limit: 10,
      active: true,
    });
  });

  it('makes no asset lookup for an empty page', async () => {
    apiGet.mockResolvedValueOnce(listResponse([]));
    const response = await itoTableRequest(1, 10, {});
    expect(apiGet).toHaveBeenCalledTimes(1);
    expect((response.data as any).itos).toEqual([]);
  });

  it('rejects when the asset lookup fails, so the page can say so', async () => {
    apiGet
      .mockResolvedValueOnce(listResponse([ito('AAA-1')]))
      .mockResolvedValueOnce({ error: 'assets down' });
    await expect(itoTableRequest(1, 10, {})).rejects.toThrow('assets down');
  });
});

describe('itoSummaryCall', () => {
  it('reads every page of active offerings and the ended count', async () => {
    apiGet.mockImplementation(({ query }) => {
      if (query.active === false) {
        return Promise.resolve(listResponse([], { totalRecords: 37 }));
      }
      return Promise.resolve(
        listResponse([ito(`P${query.page}-1`)], {
          totalPages: 3,
          totalRecords: 250,
        }),
      );
    });
    const summary = await itoSummaryCall();
    expect(summary.active.map(item => item.assetId)).toEqual([
      'P1-1',
      'P2-1',
      'P3-1',
    ]);
    expect(summary.activeTotal).toBe(250);
    expect(summary.endedTotal).toBe(37);
  });

  it('asks for 100 active offerings per page and one ended record', async () => {
    apiGet.mockImplementation(({ query }) =>
      Promise.resolve(
        listResponse(query.active === false ? [] : [ito('P1')], {
          totalPages: 3,
        }),
      ),
    );
    await itoSummaryCall();
    const calls = apiGet.mock.calls.map(([call]) => call.query);
    const active = calls.filter(query => query.active === true);
    expect(active).toHaveLength(3);
    active.forEach(query => expect(query.limit).toBe(100));
    expect(calls.filter(query => query.active === false)).toEqual([
      { page: 1, limit: 1, active: false },
    ]);
  });

  it('stops after five pages however many the API reports', async () => {
    apiGet.mockImplementation(({ query }) =>
      Promise.resolve(
        listResponse(query.active === false ? [] : [ito(`P${query.page}`)], {
          totalPages: 40,
          totalRecords: 4000,
        }),
      ),
    );
    const summary = await itoSummaryCall();
    expect(summary.active).toHaveLength(5);
  });

  it('counts one page and the fetched offerings when the answers carry no pagination', async () => {
    apiGet.mockImplementation(({ query }) =>
      Promise.resolve({
        error: '',
        data: { itos: query.active === false ? [] : [ito('P1'), ito('P2')] },
      }),
    );
    const summary = await itoSummaryCall();
    expect(apiGet).toHaveBeenCalledTimes(2);
    expect(summary.active.map(item => item.assetId)).toEqual(['P1', 'P2']);
    expect(summary.activeTotal).toBe(2);
    expect(summary.endedTotal).toBe(0);
  });

  it('does the same when pagination is present but has no totals', async () => {
    apiGet.mockImplementation(({ query }) =>
      Promise.resolve({
        error: '',
        data: { itos: query.active === false ? [] : [ito('P1')] },
        pagination: {},
      }),
    );
    const summary = await itoSummaryCall();
    expect(apiGet).toHaveBeenCalledTimes(2);
    expect(summary.activeTotal).toBe(1);
    expect(summary.endedTotal).toBe(0);
  });
});

describe('failed request keys', () => {
  const empty: ReadonlySet<string> = new Set();

  it('adds a key and returns the same set when it is already there', () => {
    const withB = addFailedKey(empty, 'B');
    expect(Array.from(withB)).toEqual(['B']);
    expect(addFailedKey(withB, 'B')).toBe(withB);
  });

  it('removes a key and returns the same set when it is not there', () => {
    const both = addFailedKey(addFailedKey(empty, 'A'), 'B');
    expect(Array.from(removeFailedKey(both, 'A'))).toEqual(['B']);
    expect(removeFailedKey(both, 'C')).toBe(both);
  });

  it('keeps the newer failure marked when an older request fails later, or succeeds later', () => {
    const afterB = addFailedKey(empty, 'B');
    const afterA = addFailedKey(afterB, 'A');
    expect(afterA.has('B')).toBe(true);
    const afterAOk = removeFailedKey(afterA, 'A');
    expect(afterAOk.has('B')).toBe(true);
    expect(afterAOk.has('A')).toBe(false);
  });

  it('does not change the set it was given', () => {
    const base = addFailedKey(empty, 'A');
    addFailedKey(base, 'B');
    removeFailedKey(base, 'A');
    expect(Array.from(base)).toEqual(['A']);
  });
});
