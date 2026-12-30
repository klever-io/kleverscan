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
      AssetTrigger: TXType.AssetTrigger,
      Buy: TXType.Buy,
      Deposit: TXType.Deposit,
      SmartContract: TXType.SmartContract,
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

  it('counts a Burn under the asset burned, and no other trigger', () => {
    const trigger = (triggerType: unknown, assetId?: string) =>
      spentAsset({
        type: TXType.AssetTrigger,
        payload: { amount: 5, triggerType, assetId },
      });
    expect(trigger(1, 'TKN')).toBe('TKN');
    expect(trigger(0, 'TKN')).toBeNull();
    expect(trigger(2, 'TKN')).toBeNull();
    expect(trigger(undefined, 'TKN')).toBeNull();
    expect(trigger('1', 'TKN')).toBeNull();
    expect(trigger(1)).toBeNull();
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

  const invoke = (callValue: unknown, type: number = TXType.SmartContract) => ({
    type,
    payload: { callValue },
  });

  it('counts each call value of a smart contract under its asset', () => {
    expect(
      costsOf([invoke({ KLV: 5, TKN: 7 }), invoke({ TKN: 3 }), transfer(1)]),
    ).toEqual({ KLV: 6, TKN: 10 });
  });

  it.each([0, -5, NaN, Infinity, -Infinity, '5', null, undefined, {}])(
    'does not count the call value %p',
    units => {
      expect(costsOf([invoke({ TKN: units })])).toEqual({});
    },
  );

  it.each([[[5, 6]], [null]])(
    'does not read a call value that is not a map: %p',
    callValue => {
      expect(costsOf([invoke(callValue)])).toEqual({});
    },
  );

  it('counts a call value above 2^53 as the float it is', () => {
    expect(costsOf([invoke({ TKN: 2 ** 60 })])).toEqual({ TKN: 2 ** 60 });
  });

  it('reads call values of a smart contract only', () => {
    expect(costsOf([invoke({ TKN: 7 }, TXType.Transfer)])).toEqual({});
  });

  it('counts a Burn under its asset and leaves Mint and Wipe out', () => {
    const trigger = (triggerType: number, assetId = 'TKN') => ({
      type: TXType.AssetTrigger,
      payload: { amount: 5, triggerType, assetId },
    });
    expect(costsOf([trigger(1), trigger(0), trigger(2)])).toEqual({ TKN: 5 });
    expect(costsOf([trigger(1, 'COLL/5')])).toEqual({});
  });

  const itoBuy = (currencyAmount: unknown, currencyId: unknown = 'CUR') => ({
    type: TXType.Buy,
    payload: { buyType: 0, currencyId, amount: 500, currencyAmount },
  });

  it('counts what an ITO Buy pays under its currency, not what it buys', () => {
    expect(costsOf([itoBuy(40), itoBuy(2), transfer(1, 'CUR')])).toEqual({
      CUR: 43,
    });
  });

  it.each([undefined, null, 0, -5, NaN, Infinity, -Infinity, '40'])(
    'does not guess the price of an ITO Buy with currency amount %p',
    currencyAmount => {
      expect(costsOf([itoBuy(currencyAmount)])).toEqual({});
    },
  );

  it('leaves an ITO Buy paid in a single NFT or without a currency out', () => {
    expect(costsOf([itoBuy(40, 'COLL/5'), itoBuy(40, null)])).toEqual({});
  });

  it('reads a currency amount of an ITO Buy only', () => {
    const withCurrencyAmount = (type: number, buyType: unknown) => ({
      type,
      payload: { buyType, currencyId: 'CUR', amount: 500, currencyAmount: 40 },
    });
    expect(
      costsOf([
        withCurrencyAmount(TXType.Buy, 1),
        withCurrencyAmount(TXType.Buy, undefined),
        withCurrencyAmount(TXType.Buy, false),
        withCurrencyAmount(TXType.Sell, 0),
      ]),
    ).toEqual({ CUR: 500 });
  });

  const feeIn = (amount: number, precision: number, assetId = 'TKN') =>
    Object.fromEntries(
      sumCosts([transfer(5, 'TKN')], 0, {}, { assetId, amount, precision }),
    );

  it('rounds a fee in another asset to whole units and adds it to the amount', () => {
    expect(0.07 * 10 ** 2).toBeGreaterThan(7);
    expect(feeIn(0.07, 2)).toEqual({ TKN: 12 });
    expect(feeIn(1.5, 0, 'FEE')).toEqual({ TKN: 5, FEE: 2 });
  });

  it.each([
    ['a negative amount', -1, 2, 'TKN'],
    ['an infinite amount', Infinity, 2, 'TKN'],
    ['a precision that is not a number', 1, NaN, 'TKN'],
    ['a single NFT', 1, 2, 'COLL/5'],
  ])(
    'ignores a fee in another asset with %s',
    (_label, amount, precision, id) => {
      expect(feeIn(amount, precision, id)).toEqual({ TKN: 5 });
    },
  );

  it('skips an asset id that is not a string', () => {
    expect(costsOf([transfer(5, 7 as any), invoke({ TKN: 1 })])).toEqual({
      TKN: 1,
    });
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

  it('prefers the fetched balance over the list, which may be another account', () => {
    const fetched = new Map([['TKN', 5]]);
    const listed = [{ assetId: 'TKN', balance: 1000 }];
    expect(exceedsBalance(costs('TKN', 10), listed, fetched)).toBe(true);
    expect(
      exceedsBalance(
        costs('TKN', 10),
        [{ assetId: 'TKN', balance: 5 }],
        new Map([['TKN', 1000]]),
      ),
    ).toBe(false);
    expect(exceedsBalance(costs('TKN', 10), listed, new Map())).toBe(true);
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
