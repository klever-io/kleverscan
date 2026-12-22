import {
  currencyTicker,
  exactSmallPrice,
  isEnded,
  isSoldOut,
  isWhitelistInForce,
  itoAvailability,
  priceFrom,
  pricesByCurrency,
  soldShare,
  summarizeItos,
} from '../model';

const NOW = 1_800_000_000;
const packs = (key: string, ...prices: number[]) => ({
  key,
  packs: prices.map(price => ({ amount: 1, price })),
});

describe('isSoldOut', () => {
  it('is true once everything offered is minted', () => {
    expect(isSoldOut({ maxAmount: 10, mintedAmount: 10 })).toBe(true);
    expect(isSoldOut({ maxAmount: 10, mintedAmount: 11 })).toBe(true);
  });

  it('is false below the maximum and for an offering without one', () => {
    expect(isSoldOut({ maxAmount: 10, mintedAmount: 9 })).toBe(false);
    expect(isSoldOut({ maxAmount: 0, mintedAmount: 500 })).toBe(false);
    expect(isSoldOut({ mintedAmount: 500 })).toBe(false);
    expect(isSoldOut({ maxAmount: 10 })).toBe(false);
  });
});

describe('isWhitelistInForce', () => {
  it('holds inside the window, in seconds', () => {
    expect(
      isWhitelistInForce(
        { whitelistStartTime: NOW - 10, whitelistEndTime: NOW + 10 },
        NOW,
      ),
    ).toBe(true);
  });

  it('holds before the end time, in seconds, when there is no start time', () => {
    expect(isWhitelistInForce({ whitelistEndTime: NOW + 10 }, NOW)).toBe(true);
  });

  it('ends at the end time and has not begun before the start time', () => {
    expect(isWhitelistInForce({ whitelistEndTime: NOW }, NOW)).toBe(false);
    expect(isWhitelistInForce({ whitelistEndTime: NOW - 1 }, NOW)).toBe(false);
    expect(
      isWhitelistInForce(
        { whitelistStartTime: NOW + 1, whitelistEndTime: NOW + 10 },
        NOW,
      ),
    ).toBe(false);
  });

  it('follows the flag when there is no end time', () => {
    expect(isWhitelistInForce({ isWhitelistActive: true }, NOW)).toBe(true);
    expect(isWhitelistInForce({ isWhitelistActive: false }, NOW)).toBe(false);
    expect(isWhitelistInForce({}, NOW)).toBe(false);
  });

  it('lets a passed end time close a list the flag still calls active', () => {
    expect(
      isWhitelistInForce(
        { isWhitelistActive: true, whitelistEndTime: NOW - 1 },
        NOW,
      ),
    ).toBe(false);
  });
});

describe('itoAvailability', () => {
  const onSale = { packData: [packs('KLV', 1)] };

  it('is public for an offering with packs and no whitelist', () => {
    expect(itoAvailability({ ...onSale, maxAmount: 10 }, NOW)).toBe('public');
  });

  it('is whitelist while the window is open', () => {
    expect(itoAvailability({ ...onSale, whitelistEndTime: NOW + 1 }, NOW)).toBe(
      'whitelist',
    );
  });

  it('is not on sale without packs, also when the list is empty', () => {
    expect(itoAvailability({ maxAmount: 10 }, NOW)).toBe('notOnSale');
    expect(itoAvailability({ packData: [] }, NOW)).toBe('notOnSale');
    expect(itoAvailability({ packData: [packs('KLV')] }, NOW)).toBe(
      'notOnSale',
    );
  });

  it('puts sold out before everything else', () => {
    expect(
      itoAvailability(
        {
          ...onSale,
          maxAmount: 5,
          mintedAmount: 5,
          whitelistEndTime: NOW + 1,
        },
        NOW,
      ),
    ).toBe('soldOut');
    expect(itoAvailability({ maxAmount: 5, mintedAmount: 5 }, NOW)).toBe(
      'soldOut',
    );
  });
});

describe('prices', () => {
  it('takes the lowest pack price per currency', () => {
    expect(pricesByCurrency([packs('KLV', 9, 3, 12), packs('KFI', 2)])).toEqual(
      [
        { amount: 3, currency: 'KLV' },
        { amount: 2, currency: 'KFI' },
      ],
    );
  });

  it('skips a currency without packs and a price that is not a number', () => {
    expect(
      pricesByCurrency([packs('KLV'), packs('KFI', NaN, Infinity, -1, 4)]),
    ).toEqual([{ amount: 4, currency: 'KFI' }]);
  });

  it('survives missing pack data', () => {
    expect(pricesByCurrency(undefined)).toEqual([]);
    expect(priceFrom(undefined)).toBeNull();
    expect(priceFrom([])).toBeNull();
  });

  it('skips a currency entry without a pack list, or an empty entry', () => {
    expect(
      pricesByCurrency([
        { key: 'KLV' } as never,
        null as never,
        packs('KFI', 4),
      ]),
    ).toEqual([{ amount: 4, currency: 'KFI' }]);
  });

  it('keeps a free pack as a price of zero', () => {
    expect(priceFrom([packs('KLV', 0)])).toEqual({
      amount: 0,
      currency: 'KLV',
      more: 0,
    });
  });

  it('leads with KLV when the offering sells in it', () => {
    expect(priceFrom([packs('KFI', 1), packs('KLV', 50)])).toEqual({
      amount: 50,
      currency: 'KLV',
      more: 1,
    });
  });

  // The old column understood KLV only and showed nothing for the rest.
  it('shows the first currency when KLV is not among them', () => {
    expect(priceFrom([packs('USDX-9ZZZ', 0.5), packs('KFI', 1)])).toEqual({
      amount: 0.5,
      currency: 'USDX-9ZZZ',
      more: 1,
    });
  });

  it('shortens an asset id to its ticker', () => {
    expect(currencyTicker('USDX-9ZZZ')).toBe('USDX');
    expect(currencyTicker('KLV')).toBe('KLV');
  });
});

describe('soldShare', () => {
  it('is the minted part of the maximum, capped at one', () => {
    expect(soldShare({ maxAmount: 200, mintedAmount: 50 })).toBe(0.25);
    expect(soldShare({ maxAmount: 200, mintedAmount: 900 })).toBe(1);
  });

  it('is null without a maximum, whatever was minted', () => {
    expect(soldShare({ mintedAmount: 50 })).toBeNull();
    expect(soldShare({ maxAmount: 0, mintedAmount: 50 })).toBeNull();
    expect(soldShare({ maxAmount: NaN, mintedAmount: 50 })).toBeNull();
  });

  it('is zero for nothing, a negative or a non-number minted', () => {
    expect(soldShare({ maxAmount: 200 })).toBe(0);
    expect(soldShare({ maxAmount: 200, mintedAmount: -5 })).toBe(0);
    expect(soldShare({ maxAmount: 200, mintedAmount: NaN })).toBe(0);
    expect(soldShare({ maxAmount: 200, mintedAmount: Infinity })).toBe(0);
  });
});

describe('summarizeItos', () => {
  it('counts every offering once and lists the currencies, KLV first', () => {
    const summary = summarizeItos(
      [
        { packData: [packs('USDX-9ZZZ', 1), packs('KLV', 1)] },
        { packData: [packs('KFI', 1)], whitelistEndTime: NOW + 5 },
        { packData: [packs('KLV', 1)], maxAmount: 1, mintedAmount: 1 },
        {},
      ],
      NOW,
    );
    expect(summary.counts).toEqual({
      public: 1,
      whitelist: 1,
      soldOut: 1,
      notOnSale: 1,
      ended: 0,
    });
    expect(summary.currencies).toEqual(['KLV', 'KFI', 'USDX-9ZZZ']);
  });

  it('is all zeroes for an empty list', () => {
    expect(summarizeItos([], NOW)).toEqual({
      counts: { public: 0, whitelist: 0, soldOut: 0, notOnSale: 0, ended: 0 },
      currencies: [],
    });
  });
});

describe('exactSmallPrice', () => {
  // The compact formatter showed 0.001 KLV as "0 KLV".
  it('shows a price that rounds to zero as below the smallest shown', () => {
    expect(exactSmallPrice(0.0000004)).toBe('<0.000001');
    expect(exactSmallPrice(1e-8)).toBe('<0.000001');
    expect(exactSmallPrice(0)).toBe('0');
    expect(exactSmallPrice(0.000001)).toBe('0.000001');
    expect(exactSmallPrice(0.0000006)).toBe('0.000001');
  });

  it('keeps the decimals of a price below one', () => {
    expect(exactSmallPrice(0.001)).toBe('0.001');
    expect(exactSmallPrice(0.000001)).toBe('0.000001');
    expect(exactSmallPrice(0.243)).toBe('0.243');
  });

  it('writes whole and fractional prices below 1,000 as they are', () => {
    expect(exactSmallPrice(0)).toBe('0');
    expect(exactSmallPrice(80)).toBe('80');
    expect(exactSmallPrice(999.5)).toBe('999.5');
  });

  it('leaves 1,000 and up, and anything that is not a price, to the caller', () => {
    expect(exactSmallPrice(1000)).toBeNull();
    expect(exactSmallPrice(16800)).toBeNull();
    expect(exactSmallPrice(-1)).toBeNull();
    expect(exactSmallPrice(NaN)).toBeNull();
    expect(exactSmallPrice(Infinity)).toBeNull();
  });
});

describe('isEnded', () => {
  it('is ended once closed by its owner or past its end time', () => {
    expect(isEnded({ isActive: false }, NOW)).toBe(true);
    expect(isEnded({ isActive: true, endTime: NOW - 1 }, NOW)).toBe(true);
    expect(isEnded({ isActive: true, endTime: NOW }, NOW)).toBe(true);
  });

  it('is running before its end time and without one', () => {
    expect(isEnded({ isActive: true, endTime: NOW + 1 }, NOW)).toBe(false);
    expect(isEnded({ isActive: true }, NOW)).toBe(false);
    expect(isEnded({ isActive: true, endTime: 0 }, NOW)).toBe(false);
    expect(isEnded({}, NOW)).toBe(false);
  });

  it('puts ended before sold out and before an open whitelist', () => {
    const offering = { packData: [packs('KLV', 1)], maxAmount: 5 };
    expect(
      itoAvailability({ ...offering, mintedAmount: 5, endTime: NOW - 1 }, NOW),
    ).toBe('ended');
    expect(
      itoAvailability(
        { ...offering, isActive: false, whitelistEndTime: NOW + 9 },
        NOW,
      ),
    ).toBe('ended');
    expect(itoAvailability({ ...offering, endTime: NOW + 1 }, NOW)).toBe(
      'public',
    );
  });
});
