import {
  accountBalances,
  exceedsBalance,
  SPENDING_TYPES,
  spentAsset,
  sumCosts,
} from '../balanceCheck';
import { mapTransactionError } from '@/utils/transactionError';
import { TXType } from '@klever/connect';

const payload = {
  amount: 5,
  kda: 'POOL',
  assetId: 'TKN',
  currencyId: 'CUR',
  buyType: 0,
};

const costsOf = (
  items: { type: number; payload: any }[],
  fee = 0,
  royalties = {},
) => Object.fromEntries(sumCosts(items, fee, royalties));

const transfer = (amount: unknown, kda?: string) => ({
  type: SPENDING_TYPES.Transfer,
  payload: { amount, kda },
});

describe('spentAsset', () => {
  it('uses the type numbers of the SDK', () => {
    expect(SPENDING_TYPES).toEqual({
      Transfer: TXType.Transfer,
      Freeze: TXType.Freeze,
      Buy: TXType.Buy,
      Deposit: TXType.Deposit,
    });
  });

  it.each([
    ['Transfer', 'POOL'],
    ['Freeze', 'POOL'],
    ['Deposit', 'CUR'],
    ['CreateAsset', null],
    ['CreateValidator', null],
    ['ValidatorConfig', null],
    ['Unfreeze', null],
    ['Delegate', null],
    ['Undelegate', null],
    ['Withdraw', null],
    ['Claim', null],
    ['Unjail', null],
    ['AssetTrigger', null],
    ['SetAccountName', null],
    ['Proposal', null],
    ['Vote', null],
    ['ConfigITO', null],
    ['Buy', null],
    ['Sell', null],
    ['CancelMarketOrder', null],
    ['CreateMarketplace', null],
    ['ConfigMarketplace', null],
    ['ITOTrigger', null],
    ['UpdateAccountPermission', null],
    ['SmartContract', null],
  ])('%s spends its amount from %p', (name, expected) => {
    const type = TXType[name as keyof typeof TXType] as number;
    expect(spentAsset({ type, payload })).toBe(expected);
  });

  it('falls back to KLV for a Transfer or Freeze without kda', () => {
    expect(spentAsset(transfer(5))).toBe('KLV');
    expect(spentAsset({ type: TXType.Freeze, payload: { amount: 5 } })).toBe(
      'KLV',
    );
  });

  it('counts a market Buy under its currency and an ITO Buy not at all', () => {
    const market = { ...payload, buyType: 1 };
    expect(spentAsset({ type: TXType.Buy, payload: market })).toBe('CUR');
    expect(spentAsset({ type: TXType.Buy, payload })).toBeNull();
    expect(
      spentAsset({ type: TXType.Buy, payload: { amount: 5, buyType: 1 } }),
    ).toBeNull();
  });

  it('does not guess a currency for a Deposit without one', () => {
    expect(
      spentAsset({ type: TXType.Deposit, payload: { amount: 5, kda: 'POOL' } }),
    ).toBeNull();
  });
});

describe('sumCosts', () => {
  it('adds the amounts of the same asset together', () => {
    expect(
      costsOf([transfer(600, 'TKN'), transfer(600, 'TKN'), transfer(7)]),
    ).toEqual({ TKN: 1200, KLV: 7 });
  });

  it.each([0, -5, NaN, Infinity, -Infinity, '5', null, undefined])(
    'does not count the amount %p',
    amount => {
      expect(costsOf([transfer(amount, 'TKN')])).toEqual({});
    },
  );

  it('does not let a negative amount offset another item', () => {
    expect(costsOf([transfer(600, 'TKN'), transfer(-500, 'TKN')])).toEqual({
      TKN: 600,
    });
  });

  it('does not let a NaN amount hide another item', () => {
    expect(costsOf([transfer(NaN, 'TKN'), transfer(600, 'TKN')])).toEqual({
      TKN: 600,
    });
  });

  it('counts an amount above 2^53 as the float it is', () => {
    expect(costsOf([transfer(2 ** 60, 'TKN')])).toEqual({ TKN: 2 ** 60 });
  });

  it('leaves a single NFT out, as amount and as royalty', () => {
    expect(
      costsOf([transfer(1, 'COLL/5')], 0, {
        'COLL/5': { totalFee: '1', precision: 0 },
      }),
    ).toEqual({});
  });

  it('rounds the fee to whole KLV units', () => {
    expect(2.007 * 10 ** 6).toBeGreaterThan(2007000);
    expect(costsOf([], 2.007)).toEqual({ KLV: 2007000 });
  });

  it('ignores a fee that is not a positive number and keeps the amounts', () => {
    expect(costsOf([transfer(5)], NaN)).toEqual({ KLV: 5 });
    expect(costsOf([transfer(5)], -1)).toEqual({ KLV: 5 });
  });

  it('rounds a royalty to whole units and adds it to the amount', () => {
    expect(Number('0.07') * 10 ** 2).toBeGreaterThan(7);
    expect(
      costsOf([transfer(10, 'TKN')], 0, {
        TKN: { totalFee: '0.07', precision: 2 },
        KLV: { totalFee: '1.5', precision: 6 },
      }),
    ).toEqual({ TKN: 17, KLV: 1500000 });
  });
});

describe('accountBalances', () => {
  it('reads KLV from the account when it is not among the assets', () => {
    const balances = accountBalances({
      balance: 500,
      assets: { TKN: { balance: 9 } },
    });
    expect(Object.fromEntries(balances)).toEqual({ TKN: 9, KLV: 500 });
  });

  it('prefers the KLV asset entry over the account balance', () => {
    const balances = accountBalances({
      balance: 500,
      assets: { KLV: { balance: 300 } },
    });
    expect(balances.get('KLV')).toBe(300);
  });

  it('folds NFT keys into their collection', () => {
    const balances = accountBalances({
      assets: { 'COLL/1': { balance: 1 }, 'COLL/2': { balance: 1 } },
    });
    expect(balances.get('COLL')).toBe(2);
    expect(balances.has('COLL/1')).toBe(false);
  });

  it('reads an account without assets as holding nothing', () => {
    expect(Object.fromEntries(accountBalances({ assets: null }))).toEqual({
      KLV: 0,
    });
  });
});

describe('exceedsBalance', () => {
  const costs = (assetId: string, amount: number) =>
    new Map([[assetId, amount]]);

  it('compares with a positive listed balance', () => {
    const listed = [{ assetId: 'TKN', balance: 1000 }];
    expect(exceedsBalance(costs('TKN', 1000), listed, null)).toBe(false);
    expect(exceedsBalance(costs('TKN', 1001), listed, null)).toBe(true);
  });

  it('does not warn on a zero or missing balance that was never fetched', () => {
    expect(exceedsBalance(costs('TKN', 5), [], null)).toBe(false);
    expect(
      exceedsBalance(costs('TKN', 5), [{ assetId: 'TKN', balance: 0 }], null),
    ).toBe(false);
    expect(exceedsBalance(costs('TKN', 5), undefined, null)).toBe(false);
  });

  it('reads a fetched account without the asset as a balance of 0', () => {
    expect(exceedsBalance(costs('TKN', 5), [], new Map())).toBe(true);
    expect(exceedsBalance(costs('TKN', 5), [], new Map([['TKN', 0]]))).toBe(
      true,
    );
  });

  it('uses the fetched balance when the list has none', () => {
    const fetched = new Map([['TKN', 500]]);
    expect(exceedsBalance(costs('TKN', 500), [], fetched)).toBe(false);
    expect(exceedsBalance(costs('TKN', 501), [], fetched)).toBe(true);
  });

  it('does not warn on one unit above 2^53, which a float cannot tell apart', () => {
    const listed = [{ assetId: 'TKN', balance: 2 ** 53 }];
    expect(exceedsBalance(costs('TKN', 2 ** 53 + 1), listed, null)).toBe(false);
    expect(exceedsBalance(costs('TKN', 2 ** 53 + 2), listed, null)).toBe(true);
  });

  it('does not warn when nothing is spent', () => {
    expect(exceedsBalance(new Map(), [], new Map())).toBe(false);
  });
});

describe('the error for an asset ID without a collection', () => {
  it('reaches the toast with its own text', () => {
    expect(
      mapTransactionError(
        new Error('Select a collection before entering an asset ID'),
      ),
    ).toBe('Select a collection before entering an asset ID');
  });
});
