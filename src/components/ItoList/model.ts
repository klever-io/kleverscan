import { IPackInfo } from '@/types/contracts';

export type ItoAvailability =
  | 'public'
  | 'whitelist'
  | 'upcoming'
  | 'soldOut'
  | 'notOnSale'
  | 'ended';

/** The fields the availability rules read; raw and parsed ITOs both fit. */
export interface IItoSaleState {
  isActive?: boolean;
  startTime?: number;
  endTime?: number;
  maxAmount?: number;
  mintedAmount?: number;
  packData?: IPackInfo[];
  isWhitelistActive?: boolean;
  whitelistStartTime?: number;
  whitelistEndTime?: number;
}

const hasPacks = (packData?: IPackInfo[]): boolean =>
  Array.isArray(packData) &&
  packData.some(info => Array.isArray(info?.packs) && info.packs.length > 0);

// A ratio of same-unit amounts: the precision division does not change it.
export const isSoldOut = (ito: IItoSaleState): boolean => {
  const max = ito.maxAmount ?? 0;
  return max > 0 && (ito.mintedAmount ?? 0) >= max;
};

/**
 * Times are in seconds. The chain needs the flag on, the start reached and
 * the end not passed (the end second included).
 */
export const isWhitelistInForce = (
  ito: IItoSaleState,
  nowSeconds: number,
): boolean => {
  if (ito.isWhitelistActive !== true) return false;
  const start = ito.whitelistStartTime ?? 0;
  const end = ito.whitelistEndTime ?? 0;
  if (start > 0 && nowSeconds < start) return false;
  return end <= 0 || nowSeconds <= end;
};

/** Closed by its owner or past its end time: how `ito/list` splits ended from active (measured on mainnet and testnet). */
export const isEnded = (ito: IItoSaleState, nowSeconds: number): boolean => {
  if (ito.isActive === false) return true;
  const end = ito.endTime ?? 0;
  return end > 0 && nowSeconds >= end;
};

export const itoAvailability = (
  ito: IItoSaleState,
  nowSeconds: number,
): ItoAvailability => {
  if (isEnded(ito, nowSeconds)) return 'ended';
  if (isSoldOut(ito)) return 'soldOut';
  if (!hasPacks(ito.packData)) return 'notOnSale';
  if (nowSeconds < (ito.startTime ?? 0)) return 'upcoming';
  if (isWhitelistInForce(ito, nowSeconds)) return 'whitelist';
  return 'public';
};

/** `USDX-9ZZZ` reads as `USDX`; KLV and KFI carry no suffix. */
export const currencyTicker = (key: string): string => key.split('-')[0];

export interface IItoPrice {
  amount: number;
  currency: string;
  /** Decimals of the currency, when known. */
  precision?: number;
}

/** The lowest pack price per currency, on packs already divided by precision. */
export const pricesByCurrency = (packData?: IPackInfo[]): IItoPrice[] => {
  if (!Array.isArray(packData)) return [];
  return packData.reduce<IItoPrice[]>((prices, info) => {
    const amounts = (info?.packs ?? [])
      .map(pack => pack.price)
      .filter(price => Number.isFinite(price) && price >= 0);
    if (amounts.length === 0) return prices;
    return [
      ...prices,
      {
        amount: Math.min(...amounts),
        currency: info.key,
        precision: info.precision,
      },
    ];
  }, []);
};

export interface IItoPriceFrom extends IItoPrice {
  /** Currencies beyond the one shown. */
  more: number;
}

/**
 * One figure per row: prices in different currencies cannot be ranked, so KLV
 * leads when the ITO sells in it and the first listed currency otherwise.
 */
export const priceFrom = (packData?: IPackInfo[]): IItoPriceFrom | null => {
  const prices = pricesByCurrency(packData);
  if (prices.length === 0) return null;
  const shown = prices.find(price => price.currency === 'KLV') ?? prices[0];
  return { ...shown, more: prices.length - 1 };
};

/** 0 to 1, or null for an ITO without a maximum. */
export const soldShare = (ito: IItoSaleState): number | null => {
  const max = ito.maxAmount ?? 0;
  if (!(max > 0)) return null;
  const minted = ito.mintedAmount ?? 0;
  if (!Number.isFinite(minted) || minted <= 0) return 0;
  return Math.min(minted / max, 1);
};

export interface IItoSummary {
  counts: Record<ItoAvailability, number>;
  /** Asset ids of every currency an ITO is priced in, KLV first. */
  currencies: string[];
}

export const summarizeItos = (
  itos: IItoSaleState[],
  nowSeconds: number,
): IItoSummary => {
  const counts: Record<ItoAvailability, number> = {
    public: 0,
    whitelist: 0,
    upcoming: 0,
    soldOut: 0,
    notOnSale: 0,
    ended: 0,
  };
  const currencies = new Set<string>();
  itos.forEach(ito => {
    counts[itoAvailability(ito, nowSeconds)] += 1;
    (ito.packData ?? []).forEach(info => {
      if (info?.key && info.packs?.length) currencies.add(info.key);
    });
  });
  const sorted = Array.from(currencies).sort((a, b) => {
    if (a === 'KLV') return -1;
    if (b === 'KLV') return 1;
    return a.localeCompare(b);
  });
  return { counts, currencies: sorted };
};

const PRICE_DIGITS = 6;

const MAX_PRICE_DIGITS = 20;

/**
 * A price below 1,000 written out: the compact formatter turns 0.001 KLV
 * into "0 KLV". Null from 1,000 up, where the compact form reads better.
 */
export const exactSmallPrice = (
  amount: number,
  precision: number = PRICE_DIGITS,
): string | null => {
  if (!Number.isFinite(amount) || amount < 0 || amount >= 1000) return null;
  // The precision comes from the API; toLocaleString throws outside 0..100.
  const digits =
    Number.isInteger(precision) &&
    precision >= 0 &&
    precision <= MAX_PRICE_DIGITS
      ? precision
      : PRICE_DIGITS;
  const written = amount.toLocaleString('en-US', {
    maximumFractionDigits: digits,
  });
  return amount > 0 && Number(written) === 0
    ? `<${(10 ** -digits).toFixed(digits)}`
    : written;
};
