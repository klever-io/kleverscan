import api from '@/services/api';
import {
  IMarketplace,
  IMarketplaceOrdersResponse,
  IMarketplaceResponse,
  IMarketplacesResponse,
} from '@/types/marketplaces';
import { getPrecision } from '@/utils/precisionFunctions';

export const MARKETPLACES_FETCH_PAGE_SIZE = 100;
export const MAX_MARKETPLACES_FETCH_PAGES = 5;

const fetchMarketplacesPage = async (
  page: number,
): Promise<IMarketplacesResponse> => {
  const res: IMarketplacesResponse = await api.get({
    route: 'marketplaces/list',
    query: { page, limit: MARKETPLACES_FETCH_PAGE_SIZE },
  });
  if (res.error) throw new Error(String(res.error));
  return res;
};

// The API orders rows differently per request, so paging it would repeat one
// marketplace and hide another: fetch the list, order it here, then slice.
export const marketplacesListCall = async (
  page: number,
  limit: number,
): Promise<IMarketplacesResponse> => {
  const first = await fetchMarketplacesPage(1);
  const rows: IMarketplace[] = [...(first.data?.marketplaces ?? [])];
  const totalPages = first.pagination?.totalPages;
  const lastPage = Number.isInteger(totalPages)
    ? Math.min(totalPages, MAX_MARKETPLACES_FETCH_PAGES)
    : 1;
  for (let next = 2; next <= lastPage; next++) {
    const res = await fetchMarketplacesPage(next);
    rows.push(...(res.data?.marketplaces ?? []));
  }

  const unique = Array.from(
    new Map(rows.map(row => [row.id, row] as const)).values(),
  ).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const pages = Math.ceil(unique.length / limit);
  const start = (page - 1) * limit;
  return {
    ...first,
    data: { ...first.data, marketplaces: unique.slice(start, start + limit) },
    pagination: {
      self: page,
      next: Math.min(page + 1, Math.max(pages, 1)),
      previous: Math.max(page - 1, 1),
      perPage: limit,
      totalPages: pages,
      totalRecords: unique.length,
    },
  };
};

export const marketplacesCountCall = async (): Promise<number | undefined> => {
  const res = await api.get({
    route: 'marketplaces/list',
    query: { limit: 1 },
    tries: 1,
  });
  if (res?.error) throw new Error('marketplaces count unavailable');

  const total = res?.pagination?.totalRecords;
  return Number.isInteger(total) && total >= 0 ? total : undefined;
};

export const activeListingsQueryKey = (
  marketplaceId: string,
): [string, string] => ['marketplaceActiveListings', marketplaceId];

export const activeListingsCountCall = async (
  marketplaceId: string,
): Promise<number | undefined> => {
  const res = await api.get({
    route: 'marketplaces/orders/list',
    query: {
      active: 'true',
      status: 'created',
      limit: 1,
      id: marketplaceId,
    },
    tries: 1,
  });
  if (res?.error) throw new Error('active listings unavailable');

  const total = res?.pagination?.totalRecords;
  return Number.isInteger(total) && total >= 0 ? total : undefined;
};

export interface IOpenListings {
  total: number | undefined;
  byMarketplace: Record<string, number>;
  complete: boolean;
  // Incomplete, but nothing failed or was skipped: the counts are true minimums.
  lowerBound: boolean;
  // True only when a page failed: asking again can then complete the tally.
  retryable: boolean;
}

export const OPEN_LISTINGS_QUERY_KEY = ['marketplaceOpenListings'] as const;

export const MAX_OPEN_LISTING_PAGES = 5;
const OPEN_LISTINGS_PAGE_SIZE = 100;

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

const openListingsPage = (page: number) =>
  api.get({
    route: 'marketplaces/orders/list',
    query: {
      active: 'true',
      status: 'created',
      page,
      limit: OPEN_LISTINGS_PAGE_SIZE,
    },
    tries: 1,
  });

// One shared request instead of one per row: per-row counts hit HTTP 429.
export const openListingsCall = async (): Promise<IOpenListings> => {
  const first = await openListingsPage(1);
  if (first?.error) throw new Error('open listings unavailable');

  const rows: { orderId?: unknown; marketplaceId?: unknown }[] = [
    ...(first?.data?.orders ?? []),
  ];
  const totalPages = first?.pagination?.totalPages;
  const lastPage = Number.isInteger(totalPages)
    ? Math.min(totalPages, MAX_OPEN_LISTING_PAGES)
    : 1;

  let pageFailed = false;
  for (let page = 2; page <= lastPage; page++) {
    const next = await openListingsPage(page);
    if (next?.error) {
      pageFailed = true;
      break;
    }
    rows.push(...(next?.data?.orders ?? []));
  }

  const seen = new Set<string>();
  const orders = rows.filter(({ orderId }) => {
    if (typeof orderId !== 'string') return true;
    if (seen.has(orderId)) return false;
    seen.add(orderId);
    return true;
  });

  const byMarketplace: Record<string, number> = {};
  let ignored = 0;
  orders.forEach(({ marketplaceId }) => {
    if (typeof marketplaceId !== 'string' || marketplaceId === '') {
      ignored++;
      return;
    }
    byMarketplace[marketplaceId] = (byMarketplace[marketplaceId] ?? 0) + 1;
  });

  const reported = first?.pagination?.totalRecords;
  const known = isCount(reported);
  const total = known ? reported : undefined;

  const complete = known && orders.length === total && ignored === 0;

  return {
    total,
    byMarketplace,
    complete,
    lowerBound: !complete && !pageFailed && known && ignored === 0,
    retryable: pageFailed,
  };
};

export const marketplaceOrdersCall = async (
  marketplaceId: string,
  page: number,
  limit: number,
): Promise<IMarketplaceOrdersResponse> => {
  const res: IMarketplaceOrdersResponse = await api.get({
    route: 'marketplaces/orders/list',
    query: {
      id: marketplaceId,
      sortBy: 'endTime',
      orderBy: 'desc',
      page,
      limit,
    },
    tries: 1,
  });
  if (res.error) throw new Error(String(res.error));

  const orders = res.data?.orders ?? [];
  const currencyIds = Array.from(
    new Set(orders.map(order => order.currencyId)),
  );

  let precisions: Record<string, number> = {};
  if (currencyIds.length > 0) {
    try {
      precisions = await getPrecision(currencyIds);
    } catch (error) {
      console.error(error);
    }
  }

  return {
    ...res,
    data: {
      ...res.data,
      orders: orders.map(order => {
        const precision = precisions?.[order.currencyId];
        return {
          ...order,
          precision:
            Number.isInteger(precision) && precision >= 0
              ? precision
              : undefined,
        };
      }),
    },
  };
};

export const getMarketplace = async (
  marketplaceId: string,
  page: number,
): Promise<IMarketplaceResponse> => {
  const res: IMarketplaceResponse = await api.get({
    route: `marketplaces/${encodeURIComponent(marketplaceId)}`,
    query: { page },
  });
  return res;
};

export type MarketplaceLookup =
  | { status: 'found'; marketplace: IMarketplace }
  | { status: 'missing' }
  | { status: 'unavailable' };

export const marketplaceLookup = async (
  marketplaceId: string,
): Promise<MarketplaceLookup> => {
  let res: IMarketplaceResponse | undefined;
  try {
    res = await getMarketplace(marketplaceId, 1);
  } catch {
    return { status: 'unavailable' };
  }
  const marketplace = res?.data?.assets;
  if (marketplace) return { status: 'found', marketplace };
  // api.get does not pass the HTTP status through, so the error text decides.
  const error = res?.error as unknown;
  if (typeof error === 'string' && /cannot find|not found/i.test(error)) {
    return { status: 'missing' };
  }
  return { status: 'unavailable' };
};
