import { IMarketplaceOrderRow } from '@/types/marketplaces';

export interface BuyDefaults {
  buyType: 1;
  id: string;
  currencyId?: string;
  amount?: number;
}

type BuyOrder = Pick<
  IMarketplaceOrderRow,
  'orderId' | 'currencyId' | 'price' | 'precision'
>;

// Mirrors addPrecision in Contract/utils.ts: the buy form turns its display
// amount back into the raw price this way on submit.
const submittedRaw = (display: number, precision: number): number =>
  Math.round(display * 10 ** precision);

const displayPrice = (
  price: number,
  precision: number | undefined,
): number | undefined => {
  if (!Number.isSafeInteger(price) || price <= 0) return undefined;
  if (
    typeof precision !== 'number' ||
    !Number.isInteger(precision) ||
    precision < 0 ||
    !Number.isFinite(10 ** precision)
  ) {
    return undefined;
  }
  const digits = String(price).padStart(precision + 1, '0');
  const display = Number(
    precision > 0
      ? `${digits.slice(0, -precision)}.${digits.slice(-precision)}`
      : digits,
  );
  return submittedRaw(display, precision) === price ? display : undefined;
};

export const buyDefaults = (order: BuyOrder): BuyDefaults => {
  const defaults: BuyDefaults = { buyType: 1, id: order.orderId };
  const { currencyId } = order;
  if (typeof currencyId !== 'string' || currencyId === '') return defaults;
  defaults.currencyId = currencyId;

  // The form upper-cases the currency before it looks up the precision.
  if (currencyId !== currencyId.toUpperCase()) return defaults;
  const amount = displayPrice(order.price, order.precision);
  if (amount !== undefined) defaults.amount = amount;
  return defaults;
};
