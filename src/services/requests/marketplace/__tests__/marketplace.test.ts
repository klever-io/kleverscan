const mockGet = jest.fn();
const mockGetPrecision = jest.fn();

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: (...args: unknown[]) => mockGet(...args) },
}));
jest.mock('@/utils/precisionFunctions', () => ({
  __esModule: true,
  getPrecision: (...args: unknown[]) => mockGetPrecision(...args),
}));
jest.mock('../../assets', () => ({
  __esModule: true,
  requestAssets: jest.fn(),
}));

import {
  activeListingsCountCall,
  activeListingsQueryKey,
  MAX_MARKETPLACES_FETCH_PAGES,
  MAX_OPEN_LISTING_PAGES,
  marketplaceLookup,
  marketplaceOrdersCall,
  marketplacesCountCall,
  marketplacesListCall,
  OPEN_LISTINGS_QUERY_KEY,
  openListingsCall,
} from '..';

const ok = (extra: Record<string, unknown> = {}) => ({
  error: '',
  code: 'successful',
  ...extra,
});

const order = (orderId: string, currencyId: string) => ({
  orderId,
  currencyId,
  price: 1000,
  status: 'created',
  endTime: 1,
});

beforeEach(() => {
  mockGet.mockReset();
  mockGetPrecision.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('marketplacesListCall', () => {
  const row = (id: string) => ({ id, name: `Market ${id}` });
  const listPage = (rows: unknown[], totalPages = 1) =>
    ok({ data: { marketplaces: rows }, pagination: { totalPages } });
  const ids = (res: { data: { marketplaces: { id: string }[] } }) =>
    res.data.marketplaces.map(m => m.id);

  it('asks for the whole list, not the requested page', async () => {
    mockGet.mockResolvedValue(listPage([]));
    await marketplacesListCall(3, 20);
    expect(mockGet.mock.calls[0][0]).toEqual({
      route: 'marketplaces/list',
      query: { page: 1, limit: 100 },
    });
  });

  it('gives the same pages when the API answers in another row order', async () => {
    const all = ['e', 'b', 'a', 'd', 'c'].map(row);
    mockGet.mockResolvedValueOnce(listPage(all));
    const firstPage1 = await marketplacesListCall(1, 3);
    mockGet.mockResolvedValueOnce(listPage(all));
    const firstPage2 = await marketplacesListCall(2, 3);
    mockGet.mockResolvedValueOnce(listPage([...all].reverse()));
    const secondPage1 = await marketplacesListCall(1, 3);
    mockGet.mockResolvedValueOnce(listPage([...all].reverse()));
    const secondPage2 = await marketplacesListCall(2, 3);

    expect(ids(secondPage1)).toEqual(ids(firstPage1));
    expect(ids(secondPage2)).toEqual(ids(firstPage2));
    expect([...ids(firstPage1), ...ids(firstPage2)]).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  it('removes duplicate rows by id', async () => {
    mockGet.mockResolvedValue(listPage([row('a'), row('b'), row('a')]));
    const res = await marketplacesListCall(1, 10);
    expect(ids(res)).toEqual(['a', 'b']);
    expect(res.pagination.totalRecords).toBe(2);
  });

  it('slices the page and computes the pagination itself', async () => {
    mockGet.mockResolvedValue(listPage(['a', 'b', 'c', 'd', 'e'].map(row)));
    const res = await marketplacesListCall(2, 2);
    expect(ids(res)).toEqual(['c', 'd']);
    expect(res.pagination).toEqual({
      self: 2,
      next: 3,
      previous: 1,
      perPage: 2,
      totalPages: 3,
      totalRecords: 5,
    });
  });

  it('answers a page past the end with no rows', async () => {
    mockGet.mockResolvedValue(listPage(['a', 'b'].map(row)));
    const res = await marketplacesListCall(4, 10);
    expect(res.data.marketplaces).toEqual([]);
    expect(res.pagination.totalPages).toBe(1);
  });

  it('fetches the second API page when totalPages is 2', async () => {
    mockGet
      .mockResolvedValueOnce(listPage([row('b'), row('a')], 2))
      .mockResolvedValueOnce(listPage([row('c')], 2));
    const res = await marketplacesListCall(1, 10);
    expect(mockGet.mock.calls.map(c => c[0].query.page)).toEqual([1, 2]);
    expect(ids(res)).toEqual(['a', 'b', 'c']);
  });

  it('stops fetching at the page cap', async () => {
    mockGet.mockImplementation(async ({ query }) =>
      listPage([row(`m${query.page}`)], 9),
    );
    await marketplacesListCall(1, 10);
    expect(mockGet).toHaveBeenCalledTimes(MAX_MARKETPLACES_FETCH_PAGES);
  });

  it('throws on an error response instead of returning it', async () => {
    mockGet.mockResolvedValue({ error: 'boom', code: 'internal_error' });
    await expect(marketplacesListCall(1, 10)).rejects.toThrow('boom');
  });

  it('throws when a later API page fails', async () => {
    mockGet
      .mockResolvedValueOnce(listPage([row('a')], 2))
      .mockResolvedValueOnce({ error: 'late', code: 'internal_error' });
    await expect(marketplacesListCall(1, 10)).rejects.toThrow('late');
  });
});

describe('marketplacesCountCall', () => {
  it('asks for one record and reads the total from the pagination', async () => {
    mockGet.mockResolvedValue(ok({ pagination: { totalRecords: 14 } }));
    await expect(marketplacesCountCall()).resolves.toBe(14);
    expect(mockGet.mock.calls[0][0]).toEqual({
      route: 'marketplaces/list',
      query: { limit: 1 },
      tries: 1,
    });
  });

  it('returns zero as a real value', async () => {
    mockGet.mockResolvedValue(ok({ pagination: { totalRecords: 0 } }));
    await expect(marketplacesCountCall()).resolves.toBe(0);
  });

  it.each([
    ['missing pagination', undefined],
    ['negative', { totalRecords: -1 }],
    ['fractional', { totalRecords: 1.5 }],
    ['NaN', { totalRecords: NaN }],
    ['Infinity', { totalRecords: Infinity }],
    ['string', { totalRecords: '4' }],
  ])('returns undefined for %s', async (_name, pagination) => {
    mockGet.mockResolvedValue(ok({ pagination }));
    await expect(marketplacesCountCall()).resolves.toBeUndefined();
  });

  it('throws on an error response', async () => {
    mockGet.mockResolvedValue({ error: 'boom', code: 'internal_error' });
    await expect(marketplacesCountCall()).rejects.toThrow();
  });
});

describe('activeListingsCountCall', () => {
  it('sends the count query for the marketplace', async () => {
    mockGet.mockResolvedValue(ok({ pagination: { totalRecords: 4 } }));
    await activeListingsCountCall('c0ffee0000000001');
    expect(mockGet.mock.calls[0][0]).toEqual({
      route: 'marketplaces/orders/list',
      query: {
        active: 'true',
        status: 'created',
        limit: 1,
        id: 'c0ffee0000000001',
      },
      tries: 1,
    });
  });

  it.each([
    [4, 4],
    [0, 0],
  ])('returns totalRecords %s as %s', async (total, expected) => {
    mockGet.mockResolvedValue(ok({ pagination: { totalRecords: total } }));
    await expect(activeListingsCountCall('c0ffee0000000001')).resolves.toBe(
      expected,
    );
  });

  it.each([
    ['missing pagination', undefined],
    ['negative', { totalRecords: -1 }],
    ['fractional', { totalRecords: 1.5 }],
    ['NaN', { totalRecords: NaN }],
    ['Infinity', { totalRecords: Infinity }],
    ['string', { totalRecords: '4' }],
  ])('returns undefined for %s', async (_name, pagination) => {
    mockGet.mockResolvedValue(ok({ pagination }));
    await expect(
      activeListingsCountCall('c0ffee0000000001'),
    ).resolves.toBeUndefined();
  });

  it('throws on an error response, like the deployer count', async () => {
    mockGet.mockResolvedValue({ error: 'boom', code: 'internal_error' });
    await expect(activeListingsCountCall('c0ffee0000000001')).rejects.toThrow();
  });

  it('keys the query per marketplace', () => {
    expect(activeListingsQueryKey('a')).not.toEqual(
      activeListingsQueryKey('b'),
    );
  });
});

describe('marketplaceOrdersCall', () => {
  const response = (orders: unknown[]) =>
    ok({ data: { orders }, pagination: { totalPages: 1, perPage: 10 } });

  it('sends the detail-page query', async () => {
    mockGet.mockResolvedValue(response([]));
    await marketplaceOrdersCall('abcdef0123456789', 2, 10);
    expect(mockGet.mock.calls[0][0]).toEqual({
      route: 'marketplaces/orders/list',
      query: {
        id: 'abcdef0123456789',
        sortBy: 'endTime',
        orderBy: 'desc',
        page: 2,
        limit: 10,
      },
      tries: 1,
    });
  });

  it('attaches the precision of each order currency', async () => {
    mockGet.mockResolvedValue(
      response([order('1', 'KLV'), order('2', 'KDA-ABCD')]),
    );
    mockGetPrecision.mockResolvedValue({ KLV: 6, 'KDA-ABCD': 2 });
    const res = await marketplaceOrdersCall('m', 1, 10);
    expect(res.data.orders.map(o => o.precision)).toEqual([6, 2]);
    expect(res.pagination).toEqual({ totalPages: 1, perPage: 10 });
  });

  it('resolves several orders of one currency in a single lookup', async () => {
    mockGet.mockResolvedValue(
      response([order('1', 'KLV'), order('2', 'KLV'), order('3', 'KDA-ABCD')]),
    );
    mockGetPrecision.mockResolvedValue({ KLV: 6, 'KDA-ABCD': 2 });
    await marketplaceOrdersCall('m', 1, 10);
    expect(mockGetPrecision).toHaveBeenCalledTimes(1);
    expect(mockGetPrecision).toHaveBeenCalledWith(['KLV', 'KDA-ABCD']);
  });

  it('does not look up anything for an empty page', async () => {
    mockGet.mockResolvedValue(response([]));
    await marketplaceOrdersCall('m', 1, 10);
    expect(mockGetPrecision).not.toHaveBeenCalled();
  });

  it('keeps the orders with precision undefined when the lookup fails', async () => {
    mockGet.mockResolvedValue(response([order('1', 'KLV')]));
    mockGetPrecision.mockRejectedValue(new Error('down'));
    const res = await marketplaceOrdersCall('m', 1, 10);
    expect(res.data.orders).toHaveLength(1);
    expect(res.data.orders[0].precision).toBeUndefined();
  });

  it('leaves precision undefined for a currency the lookup did not return', async () => {
    mockGet.mockResolvedValue(
      response([order('1', 'KLV'), order('2', 'KDA-ABCD')]),
    );
    mockGetPrecision.mockResolvedValue({ KLV: 6 });
    const res = await marketplaceOrdersCall('m', 1, 10);
    expect(res.data.orders.map(o => o.precision)).toEqual([6, undefined]);
  });

  it('rejects a precision that is not a whole number', async () => {
    mockGet.mockResolvedValue(response([order('1', 'KLV')]));
    mockGetPrecision.mockResolvedValue({ KLV: -1 });
    const res = await marketplaceOrdersCall('m', 1, 10);
    expect(res.data.orders[0].precision).toBeUndefined();
  });

  it('returns an empty list without a precision lookup when there is no data', async () => {
    mockGet.mockResolvedValue(ok());
    const result = await marketplaceOrdersCall('m1', 1, 10);
    expect(result.data.orders).toEqual([]);
    expect(mockGetPrecision).not.toHaveBeenCalled();
  });

  it('throws on an error response without looking up precisions', async () => {
    mockGet.mockResolvedValue({ error: 'boom', code: 'internal_error' });
    await expect(marketplaceOrdersCall('m', 1, 10)).rejects.toThrow('boom');
    expect(mockGetPrecision).not.toHaveBeenCalled();
  });
});

describe('openListingsCall', () => {
  const order = (marketplaceId: unknown) => ({ marketplaceId });
  const page = (orders: unknown[], totalPages: number, totalRecords: unknown) =>
    ok({ data: { orders }, pagination: { totalPages, totalRecords } });

  it('sends one query for all open orders, page and limit last', async () => {
    mockGet.mockResolvedValue(page([order('a')], 1, 1));
    await openListingsCall();
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet.mock.calls[0][0]).toEqual({
      route: 'marketplaces/orders/list',
      query: { active: 'true', status: 'created', page: 1, limit: 100 },
      tries: 1,
    });
    expect(Object.keys(mockGet.mock.calls[0][0].query)).toEqual([
      'active',
      'status',
      'page',
      'limit',
    ]);
    expect(mockGet.mock.calls[0][0].tries).toBe(1);
  });

  it('groups one page by marketplace and reports it complete', async () => {
    mockGet.mockResolvedValue(page([order('a'), order('b'), order('a')], 1, 3));
    await expect(openListingsCall()).resolves.toEqual({
      total: 3,
      byMarketplace: { a: 2, b: 1 },
      complete: true,
      lowerBound: false,
      retryable: false,
    });
  });

  it('answers an empty network as complete with a total of 0', async () => {
    mockGet.mockResolvedValue(page([], 0, 0));
    await expect(openListingsCall()).resolves.toEqual({
      total: 0,
      byMarketplace: {},
      complete: true,
      lowerBound: false,
      retryable: false,
    });
  });

  it('gathers three pages one after the other', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const pages = [
      page([order('a'), order('a')], 3, 5),
      page([order('b'), order('a')], 3, 5),
      page([order('b')], 3, 5),
    ];
    mockGet.mockImplementation(async ({ query }) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight--;
      return pages[query.page - 1];
    });
    await expect(openListingsCall()).resolves.toEqual({
      total: 5,
      byMarketplace: { a: 3, b: 2 },
      complete: true,
      lowerBound: false,
      retryable: false,
    });
    expect(mockGet.mock.calls.map(c => c[0].query.page)).toEqual([1, 2, 3]);
    expect(maxInFlight).toBe(1);
  });

  it('answers a first page without data as an empty, incomplete result', async () => {
    mockGet.mockResolvedValue(ok({ pagination: { totalPages: 1 } }));
    await expect(openListingsCall()).resolves.toEqual({
      total: undefined,
      byMarketplace: {},
      complete: false,
      lowerBound: false,
      retryable: false,
    });
  });

  it.each([
    ['missing', undefined],
    ['negative', -1],
    ['fractional', 1.5],
    ['a string', '2'],
  ])(
    'leaves the total undefined, not the row count, when totalRecords is %s',
    async (_name, totalRecords) => {
      mockGet.mockResolvedValue(
        page([order('a'), order('b')], 1, totalRecords),
      );
      await expect(openListingsCall()).resolves.toEqual({
        total: undefined,
        byMarketplace: { a: 1, b: 1 },
        complete: false,
        lowerBound: false,
        retryable: false,
      });
    },
  );

  it('counts an order repeated between pages once and reports incomplete', async () => {
    const withId = (orderId: string, marketplaceId: string) => ({
      orderId,
      marketplaceId,
    });
    mockGet
      .mockResolvedValueOnce(page([withId('o1', 'a'), withId('o2', 'a')], 2, 4))
      .mockResolvedValueOnce(
        page([withId('o2', 'a'), withId('o3', 'b')], 2, 4),
      );
    await expect(openListingsCall()).resolves.toEqual({
      total: 4,
      byMarketplace: { a: 2, b: 1 },
      complete: false,
      lowerBound: true,
      retryable: false,
    });
  });

  it('makes exactly one request when the pagination has no totalPages', async () => {
    mockGet.mockResolvedValue(
      ok({ data: { orders: [order('a')] }, pagination: { totalRecords: 1 } }),
    );
    await expect(openListingsCall()).resolves.toEqual({
      total: 1,
      byMarketplace: { a: 1 },
      complete: true,
      lowerBound: false,
      retryable: false,
    });
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('keeps the rows of page one when page two has no data', async () => {
    mockGet
      .mockResolvedValueOnce(page([order('a'), order('b')], 2, 3))
      .mockResolvedValueOnce(ok());
    await expect(openListingsCall()).resolves.toEqual({
      total: 3,
      byMarketplace: { a: 1, b: 1 },
      complete: false,
      lowerBound: true,
      retryable: false,
    });
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('stops at the page cap and reports incomplete', async () => {
    mockGet.mockImplementation(async ({ query }) =>
      page([order(`m${query.page}`)], 9, 9),
    );
    const result = await openListingsCall();
    expect(mockGet).toHaveBeenCalledTimes(MAX_OPEN_LISTING_PAGES);
    expect(result.total).toBe(9);
    expect(result.complete).toBe(false);
    expect(result.retryable).toBe(false);
    expect(Object.keys(result.byMarketplace)).toHaveLength(
      MAX_OPEN_LISTING_PAGES,
    );
  });

  it('returns what it gathered, incomplete, when a later page fails', async () => {
    mockGet
      .mockResolvedValueOnce(page([order('a')], 3, 3))
      .mockResolvedValueOnce({ error: 'boom', code: 'internal_error' });
    await expect(openListingsCall()).resolves.toEqual({
      total: 3,
      byMarketplace: { a: 1 },
      complete: false,
      lowerBound: false,
      retryable: true,
    });
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('reports a lower bound when the page cap cuts the tally short', async () => {
    mockGet.mockImplementation(async ({ query }) =>
      page([order('a')], 9, 9 + query.page),
    );
    const result = await openListingsCall();
    expect(result.complete).toBe(false);
    expect(result.lowerBound).toBe(true);
    expect(result.retryable).toBe(false);
  });

  it('reports no lower bound for a complete tally', async () => {
    mockGet.mockResolvedValue(page([order('a')], 1, 1));
    const result = await openListingsCall();
    expect(result.complete).toBe(true);
    expect(result.lowerBound).toBe(false);
  });

  it('throws when the first page fails', async () => {
    mockGet.mockResolvedValue({ error: 'boom', code: 'internal_error' });
    await expect(openListingsCall()).rejects.toThrow();
  });

  it.each([
    ['missing', undefined],
    ['NaN', NaN],
    ['negative', -1],
    ['fractional', 1.5],
    ['a string', '1'],
  ])('leaves the total undefined, incomplete, for %s', async (_n, bad) => {
    mockGet.mockResolvedValue(page([order('a'), order('a')], 1, bad));
    await expect(openListingsCall()).resolves.toEqual({
      total: undefined,
      byMarketplace: { a: 2 },
      complete: false,
      lowerBound: false,
      retryable: false,
    });
  });

  it.each([[undefined], [''], [7], [null]])(
    'ignores an order whose marketplaceId is %j, and is then incomplete',
    async bad => {
      mockGet.mockResolvedValue(page([order('a'), order(bad)], 1, 2));
      await expect(openListingsCall()).resolves.toEqual({
        total: 2,
        byMarketplace: { a: 1 },
        complete: false,
        lowerBound: false,
        retryable: false,
      });
    },
  );

  it('is incomplete when fewer orders arrive than the total says', async () => {
    mockGet.mockResolvedValue(page([order('a')], 1, 4));
    expect((await openListingsCall()).complete).toBe(false);
  });

  it('has a stable query key', () => {
    expect(OPEN_LISTINGS_QUERY_KEY).toEqual(['marketplaceOpenListings']);
  });
});

describe('marketplaceLookup', () => {
  const found = { id: 'c0ffee0000000001', ownerAddress: 'klv1owner0000' };

  it('finds a marketplace and sends the detail request', async () => {
    mockGet.mockResolvedValue(ok({ data: { assets: found } }));
    await expect(marketplaceLookup('c0ffee0000000001')).resolves.toEqual({
      status: 'found',
      marketplace: found,
    });
    expect(mockGet.mock.calls[0][0].route).toBe(
      'marketplaces/c0ffee0000000001',
    );
  });

  it.each(['cannot find marketplace in database', 'Marketplace not found'])(
    'reports missing for the error "%s"',
    async error => {
      mockGet.mockResolvedValue({ data: null, error, code: 'internal_error' });
      await expect(marketplaceLookup('c0ffee0000000001')).resolves.toEqual({
        status: 'missing',
      });
    },
  );

  it('reports unavailable for a server failure', async () => {
    mockGet.mockResolvedValue({
      data: null,
      error: 'request failed with status 500',
      code: 'internal_error',
    });
    await expect(marketplaceLookup('c0ffee0000000001')).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('reports unavailable when the request throws', async () => {
    mockGet.mockRejectedValue(new Error('network down'));
    await expect(marketplaceLookup('c0ffee0000000001')).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    ['no data and no error', ok()],
    ['an undefined answer', undefined],
    ['a non-string error', { data: null, error: { code: 1 } }],
  ])('reports unavailable for %s', async (_name, answer) => {
    mockGet.mockResolvedValue(answer);
    await expect(marketplaceLookup('c0ffee0000000001')).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
