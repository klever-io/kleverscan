import { KLV_PRECISION } from '@/utils/globalVariables';

export interface IBalanceCheckItem {
  type: number;
  payload: any;
}

export interface IRoyaltyTotals {
  [assetId: string]: { totalFee: string; precision: number };
}

// A fee paid in another asset than KLV, in whole units of that asset.
export interface IAssetFee {
  assetId: string;
  amount: number;
  precision: number;
}

interface IAccountBalances {
  balance?: number;
  assets?: { [assetId: string]: { balance?: number } } | null;
}

// TXType numbers of @klever/connect, kept literal so this file stays a leaf.
export const SPENDING_TYPES = {
  Transfer: 0,
  Freeze: 4,
  AssetTrigger: 11,
  Buy: 17,
  Deposit: 23,
  SmartContract: 63,
};

const ITO_BUY = 0;
const MARKET_BUY = 1;
const BURN = 1;

const positive = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

// Asset the sender pays `payload.amount` from; null when that is not provable.
export const spentAsset = ({
  type,
  payload,
}: IBalanceCheckItem): string | null => {
  switch (type) {
    case SPENDING_TYPES.Transfer:
    case SPENDING_TYPES.Freeze:
      return payload.kda || 'KLV';
    case SPENDING_TYPES.Deposit:
      return payload.currencyId || null;
    case SPENDING_TYPES.AssetTrigger:
      // A Burn takes from what the sender holds; Mint and Wipe do not.
      return payload.triggerType === BURN ? payload.assetId || null : null;
    case SPENDING_TYPES.Buy:
      // A market buy pays its amount as the price; an ITO buy receives it.
      return payload.buyType === MARKET_BUY ? payload.currencyId || null : null;
    default:
      return null;
  }
};

// Assets a smart contract call sends along: a map of asset to units.
const callValues = ({
  type,
  payload,
}: IBalanceCheckItem): [string, unknown][] => {
  const callValue = payload?.callValue;
  const isMap =
    !!callValue && typeof callValue === 'object' && !Array.isArray(callValue);
  return type === SPENDING_TYPES.SmartContract && isMap
    ? Object.entries(callValue)
    : [];
};

// Units per asset the queue takes from the sender; `feeKlv` is in whole KLV.
export const sumCosts = (
  items: IBalanceCheckItem[],
  feeKlv: number,
  royalties: IRoyaltyTotals,
  assetFee?: IAssetFee,
): Map<string, number> => {
  const costs = new Map<string, number>();
  const add = (assetId: string, units: number) => {
    // A single NFT (COLL/nonce) has no balance of its own to compare with.
    if (!units || typeof assetId !== 'string' || assetId.includes('/')) return;
    costs.set(assetId, (costs.get(assetId) ?? 0) + units);
  };

  items.forEach(item => {
    const amount = positive(item.payload?.amount);
    const assetId = amount ? spentAsset(item) : null;
    if (assetId) add(assetId, amount);
    callValues(item).forEach(([id, units]) => add(id, positive(units)));
    // An ITO buy pays its currency amount; without one the price is unknown.
    if (item.type === SPENDING_TYPES.Buy && item.payload?.buyType === ITO_BUY) {
      add(item.payload.currencyId, positive(item.payload.currencyAmount));
    }
  });

  add('KLV', Math.round(positive(feeKlv) * 10 ** KLV_PRECISION));
  if (assetFee) {
    const { assetId, amount, precision } = assetFee;
    add(assetId, Math.round(positive(amount) * 10 ** precision));
  }

  Object.entries(royalties).forEach(([assetId, { totalFee, precision }]) => {
    add(assetId, Math.round(positive(Number(totalFee)) * 10 ** precision));
  });

  return costs;
};

// Balance per asset of an account response; NFT keys fold into the collection.
export const accountBalances = (
  account: IAccountBalances,
): Map<string, number> => {
  const balances = new Map<string, number>();
  Object.entries(account.assets ?? {}).forEach(([assetId, asset]) => {
    const collection = assetId.split('/')[0];
    balances.set(
      collection,
      (balances.get(collection) ?? 0) + positive(asset?.balance),
    );
  });
  if (!account.assets?.KLV) {
    balances.set('KLV', positive(account.balance));
  }
  return balances;
};

// `fetched` holds the sender's own balances and wins over the list, which may
// be another account's. Without it a zero or missing balance does not warn.
export const exceedsBalance = (
  costs: Map<string, number>,
  listed: { assetId: string; balance?: number }[] | undefined,
  fetched: Map<string, number> | null,
): boolean =>
  Array.from(costs).some(([assetId, amount]) => {
    const inList = listed?.find(item => item.assetId === assetId)?.balance;
    const balance = fetched ? (fetched.get(assetId) ?? 0) : inList || undefined;
    return balance !== undefined && balance < amount;
  });
