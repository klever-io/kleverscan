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
  const on = { isWhitelistActive: true };

  it('holds inside the window, in seconds', () => {
    expect(
      isWhitelistInForce(
        { ...on, whitelistStartTime: NOW - 10, whitelistEndTime: NOW + 10 },
        NOW,
      ),
    ).toBe(true);
  });

  it('holds before the end time, in seconds, when there is no start time', () => {
    expect(isWhitelistInForce({ ...on, whitelistEndTime: NOW + 10 }, NOW)).toBe(
      true,
    );
  });

  it('includes the end second and is over one second later', () => {
    expect(isWhitelistInForce({ ...on, whitelistEndTime: NOW }, NOW)).toBe(
      true,
    );
    expect(isWhitelistInForce({ ...on, whitelistEndTime: NOW - 1 }, NOW)).toBe(
      false,
    );
  });

  it('has not begun before the start time, and begins at it', () => {
    expect(
      isWhitelistInForce(
        { ...on, whitelistStartTime: NOW, whitelistEndTime: NOW + 10 },
        NOW,
      ),
    ).toBe(true);
    expect(
      isWhitelistInForce(
        { ...on, whitelistStartTime: NOW + 1, whitelistEndTime: NOW + 10 },
        NOW,
      ),
    ).toBe(false);
  });

  it('is not in force before a future start with the flag on and no end time', () => {
    expect(isWhitelistInForce({ ...on, whitelistStartTime: NOW }, NOW)).toBe(
      true,
    );
    expect(
      isWhitelistInForce({ ...on, whitelistStartTime: NOW + 1 }, NOW),
    ).toBe(false);
  });

  it('follows the flag when there is no window', () => {
    expect(isWhitelistInForce({ isWhitelistActive: true }, NOW)).toBe(true);
    expect(isWhitelistInForce({ isWhitelistActive: false }, NOW)).toBe(false);
    expect(isWhitelistInForce({}, NOW)).toBe(false);
  });

  it('is off when the owner switched the flag off, whatever the window says', () => {
    const window = { whitelistStartTime: NOW - 10, whitelistEndTime: NOW + 10 };
    expect(isWhitelistInForce({ ...on, ...window }, NOW)).toBe(true);
    expect(
      isWhitelistInForce({ ...window, isWhitelistActive: false }, NOW),
    ).toBe(false);
    expect(isWhitelistInForce(window, NOW)).toBe(false);
  });

  it('lets a passed end time close a list the flag still calls active', () => {
    expect(isWhitelistInForce({ ...on, whitelistEndTime: NOW - 1 }, NOW)).toBe(
      false,
    );
  });
});

describe('itoAvailability', () => {
  const onSale = { packData: [packs('KLV', 1)] };

  it('is public for an offering with packs and no whitelist', () => {
    expect(itoAvailability({ ...onSale, maxAmount: 10 }, NOW)).toBe('public');
  });

  it('is whitelist while the window is open', () => {
    expect(
      itoAvailability(
        { ...onSale, isWhitelistActive: true, whitelistEndTime: NOW + 1 },
        NOW,
      ),
    ).toBe('whitelist');
  });

  it('is public when the whitelist window is open but the flag is off', () => {
    expect(itoAvailability({ ...onSale, whitelistEndTime: NOW + 1 }, NOW)).toBe(
      'public',
    );
  });

  it('is upcoming one second before startTime and public at it', () => {
    expect(itoAvailability({ ...onSale, startTime: NOW + 1 }, NOW)).toBe(
      'upcoming',
    );
    expect(itoAvailability({ ...onSale, startTime: NOW }, NOW)).toBe('public');
    expect(itoAvailability({ ...onSale, startTime: 0 }, NOW)).toBe('public');
  });

  it('is upcoming before a whitelist that has not started either', () => {
    expect(
      itoAvailability(
        {
          ...onSale,
          startTime: NOW + 5,
          isWhitelistActive: true,
          whitelistEndTime: NOW + 9,
        },
        NOW,
      ),
    ).toBe('upcoming');
  });

  it('lets ended, sold out and not on sale win over upcoming', () => {
    const future = { startTime: NOW + 5 };
    expect(
      itoAvailability({ ...onSale, ...future, isActive: false }, NOW),
    ).toBe('ended');
    expect(
      itoAvailability(
        { ...onSale, ...future, maxAmount: 5, mintedAmount: 5 },
        NOW,
      ),
    ).toBe('soldOut');
    expect(itoAvailability({ ...future }, NOW)).toBe('notOnSale');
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

  it('carries the currency precision through pricesByCurrency and priceFrom', () => {
    const data = [{ ...packs('KLV', 4), precision: 8 }];
    expect(pricesByCurrency(data)).toEqual([
      { amount: 4, currency: 'KLV', precision: 8 },
    ]);
    expect(priceFrom(data)).toEqual({
      amount: 4,
      currency: 'KLV',
      precision: 8,
      more: 0,
    });
    expect(pricesByCurrency([packs('KLV', 4)])[0].precision).toBeUndefined();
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
        {
          packData: [packs('KFI', 1)],
          isWhitelistActive: true,
          whitelistEndTime: NOW + 5,
        },
        { packData: [packs('KLV', 1)], maxAmount: 1, mintedAmount: 1 },
        { packData: [packs('KLV', 1)], startTime: NOW + 1 },
        {},
      ],
      NOW,
    );
    expect(summary.counts).toEqual({
      public: 1,
      whitelist: 1,
      upcoming: 1,
      soldOut: 1,
      notOnSale: 1,
      ended: 0,
    });
    expect(summary.currencies).toEqual(['KLV', 'KFI', 'USDX-9ZZZ']);
  });

  it('is all zeroes for an empty list', () => {
    expect(summarizeItos([], NOW)).toEqual({
      counts: {
        public: 0,
        whitelist: 0,
        upcoming: 0,
        soldOut: 0,
        notOnSale: 0,
        ended: 0,
      },
      currencies: [],
    });
  });
});

describe('exactSmallPrice with a currency precision', () => {
  it('writes 150 raw units of an 8-decimal currency as 0.0000015', () => {
    expect(exactSmallPrice(150 / 1e8, 8)).toBe('0.0000015');
    expect(exactSmallPrice(150 / 1e8)).toBe('0.000002');
  });

  it('names the smallest shown price after the precision', () => {
    expect(exactSmallPrice(4e-9, 8)).toBe('<0.00000001');
    expect(exactSmallPrice(4e-7)).toBe('<0.000001');
    expect(exactSmallPrice(4e-7, 8)).toBe('0.0000004');
  });

  it('leaves 0.001, 0 and 1,000 up as they were', () => {
    expect(exactSmallPrice(0.001, 8)).toBe('0.001');
    expect(exactSmallPrice(0, 8)).toBe('0');
    expect(exactSmallPrice(1000, 8)).toBeNull();
  });

  it('uses the precision it is given when it is a whole number from 0 to 20', () => {
    expect(exactSmallPrice(1.23456789, 8)).toBe('1.23456789');
    expect(exactSmallPrice(1.5, 0)).toBe('2');
    expect(exactSmallPrice(1e-20, 20)).toBe('0.00000000000000000001');
  });

  it.each([2.5, -1, NaN, 500, 21, Infinity])(
    'falls back to six digits instead of throwing for precision %s',
    precision => {
      expect(() => exactSmallPrice(1.23456789, precision)).not.toThrow();
      expect(exactSmallPrice(1.23456789, precision)).toBe('1.234568');
      expect(exactSmallPrice(4e-7, precision)).toBe('<0.000001');
    },
  );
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
