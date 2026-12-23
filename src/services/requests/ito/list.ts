import api from '@/services/api';
import { IAsset, IITO, IPaginatedResponse, IParsedITO } from '@/types';
import { IPackInfo } from '@/types/contracts';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { normalizePageParam } from '@/utils/table';
import { ParsedUrlQuery } from 'querystring';

export type ItoStatus = 'active' | 'ended';

export const ITO_STATUSES: ItoStatus[] = ['active', 'ended'];

/** Anything but exactly `ended` is the default list; `active=false` is the old page's link for the ended one. */
export const readItoStatus = (query: ParsedUrlQuery | undefined): ItoStatus =>
  query?.status === 'ended' ||
  (query?.status === undefined && query?.active === 'false')
    ? 'ended'
    : 'active';

const singleParam = (
  value: string | string[] | undefined,
): string | undefined =>
  typeof value === 'string' && value ? value : undefined;

const ASSETS_PER_CALL = 50;

interface IItoListResponse extends IPaginatedResponse {
  data: { itos: IITO[] };
}

export const itoListCall = async (
  page: number,
  limit: number,
  status: ItoStatus,
  asset?: string,
): Promise<IItoListResponse> => {
  const response = await api.get({
    route: 'ito/list',
    query: {
      page,
      limit,
      active: status === 'active',
      ...(asset ? { asset } : {}),
    },
  });
  if (response?.error) throw new Error(String(response.error));
  if (!Array.isArray(response?.data?.itos)) {
    throw new Error('ito/list answered without a list');
  }
  return response;
};

/** The sold assets and every currency they are priced in, in one lookup. */
export const itoAssetIds = (itos: IITO[]): string[] => {
  const ids = new Set<string>();
  itos.forEach(ito => {
    ids.add(ito.assetId);
    (ito.packData ?? []).forEach(info => info?.key && ids.add(info.key));
  });
  return Array.from(ids);
};

export const assetsByIdCall = async (
  ids: string[],
): Promise<Record<string, IAsset>> => {
  const assets: Record<string, IAsset> = {};
  for (let start = 0; start < ids.length; start += ASSETS_PER_CALL) {
    const chunk = ids.slice(start, start + ASSETS_PER_CALL);
    const response = await api.get({
      route: 'assets/list',
      query: { asset: chunk.join(','), limit: chunk.length },
    });
    if (response?.error) throw new Error(String(response.error));
    (response?.data?.assets ?? []).forEach((asset: IAsset) => {
      assets[asset.assetId] = asset;
    });
  }
  return assets;
};

/**
 * Amounts and prices divided by their precisions, in the shape the
 * participate dialog reads. Copies, since the raw response sits in the query
 * cache. An ITO or currency without a known precision is left out: its
 * amounts would be off by a power of ten.
 */
export const joinItoAssets = (
  itos: IITO[],
  assets: Record<string, IAsset>,
): IParsedITO[] =>
  itos.reduce<IParsedITO[]>((parsed, ito) => {
    const asset = assets[ito.assetId];
    if (!asset) {
      console.warn('ito/list: no asset found for', ito.assetId);
      return parsed;
    }
    const divisor = 10 ** asset.precision;

    const packData = (ito.packData ?? []).reduce<IPackInfo[]>((infos, info) => {
      if (!info || typeof info !== 'object') return infos;
      const currency = assets[info.key];
      if (!currency) return infos;
      const currencyDivisor = 10 ** currency.precision;
      return [
        ...infos,
        {
          key: info.key,
          precision: currency.precision,
          packs: (info.packs ?? []).map(pack => ({
            amount: pack.amount / divisor,
            price: pack.price / currencyDivisor,
            rawPrice: pack.price,
          })),
        },
      ];
    }, []);

    return [
      ...parsed,
      {
        ...ito,
        packData,
        maxAmount: (ito.maxAmount ?? 0) / divisor,
        mintedAmount: (ito.mintedAmount ?? 0) / divisor,
        name: asset.name,
        ticker: asset.ticker,
        assetType: asset.assetType,
        precision: asset.precision,
        logo: asset.logo,
        assetLogo: asset.logo,
        verified: asset.verified,
        royalties: {
          fixed: (asset.royalties?.itoFixed ?? 0) / 10 ** KLV_PRECISION,
          percentage: asset.royalties?.itoPercentage ?? 0,
        },
      } as IParsedITO,
    ];
  }, []);

/** What `itoTableRequest` reads from the URL, as one string, plus the retry counter. */
export const itoRequestKey = (
  query: ParsedUrlQuery | undefined,
  refreshKey: number,
): string =>
  JSON.stringify([
    readItoStatus(query),
    singleParam(query?.asset) ?? null,
    normalizePageParam(query?.page, 1),
    normalizePageParam(query?.limit, 10, 100),
    refreshKey,
  ]);

export const addFailedKey = (
  keys: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> => (keys.has(key) ? keys : new Set(keys).add(key));

export const removeFailedKey = (
  keys: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> => {
  if (!keys.has(key)) return keys;
  const next = new Set(keys);
  next.delete(key);
  return next;
};

export const itoTableRequest = async (
  page: number,
  limit: number,
  query: ParsedUrlQuery | undefined,
): Promise<IPaginatedResponse> => {
  const response = await itoListCall(
    page,
    limit,
    readItoStatus(query),
    singleParam(query?.asset),
  );
  const { itos } = response.data;
  const assets = itos.length > 0 ? await assetsByIdCall(itoAssetIds(itos)) : {};
  return { ...response, data: { itos: joinItoAssets(itos, assets) } };
};

// The breakdown covers at most the first 500 active offerings; the headline uses totalRecords.
const SUMMARY_PAGE_SIZE = 100;
const SUMMARY_MAX_PAGES = 5;

export interface IItoSummaryData {
  active: IITO[];
  activeTotal: number;
  endedTotal: number;
}

/** Every active ITO (the breakdown is counted over them) and the ended count. */
export const itoSummaryCall = async (): Promise<IItoSummaryData> => {
  const [first, ended] = await Promise.all([
    itoListCall(1, SUMMARY_PAGE_SIZE, 'active'),
    itoListCall(1, 1, 'ended'),
  ]);
  const active = [...first.data.itos];
  const pages = Math.min(first.pagination?.totalPages ?? 1, SUMMARY_MAX_PAGES);
  for (let page = 2; page <= pages; page++) {
    const next = await itoListCall(page, SUMMARY_PAGE_SIZE, 'active');
    active.push(...next.data.itos);
  }
  return {
    active,
    activeTotal: first.pagination?.totalRecords ?? active.length,
    endedTotal: ended.pagination?.totalRecords ?? 0,
  };
};
