import { exactAmount } from '@/components/DataList/format';
import { MarketplaceOrderState } from '@/services/requests/marketplace/orderStatus';
import { IMarketplaceOrder } from '@/types/marketplaces';

export type EndsUnit = 'minute' | 'hour' | 'day';

export type EndsLabel =
  | { kind: 'unknown' }
  | { kind: 'future' | 'past'; value: number; unit: EndsUnit };

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

export const endsLabel = (
  endTimeSeconds: number,
  nowSeconds: number,
): EndsLabel => {
  if (
    !Number.isFinite(endTimeSeconds) ||
    endTimeSeconds <= 0 ||
    !Number.isFinite(nowSeconds)
  ) {
    return { kind: 'unknown' };
  }

  const delta = endTimeSeconds - nowSeconds;
  const kind = delta > 0 ? 'future' : 'past';
  const seconds = Math.abs(delta);

  if (seconds >= DAY) {
    return { kind, value: Math.floor(seconds / DAY), unit: 'day' };
  }
  if (seconds >= HOUR) {
    return { kind, value: Math.floor(seconds / HOUR), unit: 'hour' };
  }
  return {
    kind,
    value: Math.max(1, Math.floor(seconds / MINUTE)),
    unit: 'minute',
  };
};

const UNIT_SUFFIX: Record<EndsUnit, string> = {
  minute: 'Minute',
  hour: 'Hour',
  day: 'Day',
};

export const endsKey = (label: Exclude<EndsLabel, { kind: 'unknown' }>) =>
  `Orders.Ends.${label.kind === 'future' ? 'Future' : 'Past'}${UNIT_SUFFIX[label.unit]}`;

const TYPE_KEYS: Record<string, string> = {
  BuyItNow: 'Orders.Type.BuyItNow',
  Auction: 'Orders.Type.Auction',
};

export const orderTypeLabelKey = (marketType: string): string | undefined =>
  Object.prototype.hasOwnProperty.call(TYPE_KEYS, marketType)
    ? TYPE_KEYS[marketType]
    : undefined;

export const STATE_LABEL_KEYS: Record<MarketplaceOrderState, string> = {
  open: 'Orders.Status.Open',
  expired: 'Orders.Status.Expired',
  ended: 'Orders.Status.Ended',
  sold: 'Orders.Status.Sold',
  canceled: 'Orders.Status.Canceled',
};

export const priceDigits = (
  price: number | string,
  precision: number | undefined,
): string | undefined => {
  if (
    typeof precision !== 'number' ||
    !Number.isInteger(precision) ||
    precision < 0
  ) {
    return undefined;
  }
  const amount = exactAmount(price, precision);
  return amount === '--' ? undefined : amount;
};

export type AmountKind = 'price' | 'bid' | 'reserve';

export const AMOUNT_LABEL_KEYS: Record<'bid' | 'reserve', string> = {
  bid: 'Orders.Amount.Bid',
  reserve: 'Orders.Amount.Reserve',
};

const isPositiveAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

// An auction's `price` is its instant-buy price and can be 0: what matters is
// the current bid, else the reserve. A zero reserve carries no amount.
export const displayAmount = (
  order: Pick<
    IMarketplaceOrder,
    'marketType' | 'price' | 'currentBid' | 'reservePrice'
  >,
): { amount: number | undefined; kind: AmountKind } => {
  if (order.marketType !== 'Auction') {
    return { amount: order.price, kind: 'price' };
  }
  if (isPositiveAmount(order.currentBid)) {
    return { amount: order.currentBid, kind: 'bid' };
  }
  return {
    amount: isPositiveAmount(order.reservePrice)
      ? order.reservePrice
      : undefined,
    kind: 'reserve',
  };
};

export const nftId = (collectionId: string, assetId: string): string =>
  `${collectionId}/${assetId}`;

export const nftHref = (collectionId: string, assetId: string): string =>
  `/asset/${encodeURIComponent(collectionId)}/${encodeURIComponent(assetId)}`;
