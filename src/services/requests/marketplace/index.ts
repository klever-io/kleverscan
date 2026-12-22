import api from '@/services/api';
import {
  IMarketplaceOrdersResponse,
  IMarketplaceResponse,
  IMarketplacesResponse,
} from '@/types/marketplaces';
import { getPrecision } from '@/utils/precisionFunctions';

export const marketplacesListCall = async (
  page: number,
  limit: number,
): Promise<IMarketplacesResponse> => {
  const res: IMarketplacesResponse = await api.get({
    route: 'marketplaces/list',
    query: { page, limit },
  });
  if (res.error) throw new Error(String(res.error));
  return res;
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
  total: number;
  byMarketplace: Record<string, number>;
  complete: boolean;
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
  });

// One shared request instead of one per row: per-row counts hit HTTP 429.
export const openListingsCall = async (): Promise<IOpenListings> => {
  const first = await openListingsPage(1);
  if (first?.error) throw new Error('open listings unavailable');

  const orders: { marketplaceId?: unknown }[] = [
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
    orders.push(...(next?.data?.orders ?? []));
  }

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
  const total = known ? reported : orders.length;

  return {
    total,
    byMarketplace,
    complete: known && orders.length === total && ignored === 0,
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
