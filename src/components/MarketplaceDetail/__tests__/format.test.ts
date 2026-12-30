import {
  endsKey,
  displayAmount,
  endsLabel,
  nftHref,
  nftId,
  orderTypeLabelKey,
  priceDigits,
} from '../format';

const NOW = 1_800_000_000;

describe('endsLabel', () => {
  it('reads a future end as days ahead, floored', () => {
    expect(endsLabel(NOW + 8 * 86400 + 3600, NOW)).toEqual({
      kind: 'future',
      value: 8,
      unit: 'day',
    });
  });

  it('reads a past end as days ago, never as ahead', () => {
    expect(endsLabel(NOW - 412 * 86400, NOW)).toEqual({
      kind: 'past',
      value: 412,
      unit: 'day',
    });
  });

  it('treats an end exactly now as past', () => {
    expect(endsLabel(NOW, NOW)).toEqual({
      kind: 'past',
      value: 1,
      unit: 'minute',
    });
  });

  it('shows one minute for anything under a minute, on both sides', () => {
    expect(endsLabel(NOW + 20, NOW)).toEqual({
      kind: 'future',
      value: 1,
      unit: 'minute',
    });
    expect(endsLabel(NOW - 20, NOW)).toEqual({
      kind: 'past',
      value: 1,
      unit: 'minute',
    });
  });

  it('picks hours between an hour and a day, minutes below an hour', () => {
    expect(endsLabel(NOW + 5 * 3600 + 59, NOW)).toEqual({
      kind: 'future',
      value: 5,
      unit: 'hour',
    });
    expect(endsLabel(NOW + 3599, NOW)).toEqual({
      kind: 'future',
      value: 59,
      unit: 'minute',
    });
    expect(endsLabel(NOW + 86399, NOW)).toEqual({
      kind: 'future',
      value: 23,
      unit: 'hour',
    });
  });

  it.each([
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['zero', 0],
    ['negative', -5],
  ])('has no label for an end time of %s', (_name, endTime) => {
    expect(endsLabel(endTime, NOW)).toEqual({ kind: 'unknown' });
  });

  it('has no label when the clock itself is not finite', () => {
    expect(endsLabel(NOW + 100, NaN)).toEqual({ kind: 'unknown' });
  });
});

describe('endsKey', () => {
  it('maps kind and unit to a locale key', () => {
    expect(endsKey({ kind: 'future', value: 2, unit: 'hour' })).toBe(
      'Orders.Ends.FutureHour',
    );
    expect(endsKey({ kind: 'past', value: 2, unit: 'day' })).toBe(
      'Orders.Ends.PastDay',
    );
  });
});

describe('orderTypeLabelKey', () => {
  it('knows the two market types', () => {
    expect(orderTypeLabelKey('BuyItNow')).toBe('Orders.Type.BuyItNow');
    expect(orderTypeLabelKey('Auction')).toBe('Orders.Type.Auction');
  });

  it('has no key for anything else, so the raw value is shown', () => {
    expect(orderTypeLabelKey('Raffle')).toBeUndefined();
    expect(orderTypeLabelKey('constructor')).toBeUndefined();
  });
});

describe('priceDigits', () => {
  it('scales by the precision', () => {
    expect(priceDigits(12500000000, 6)).toBe('12,500');
    expect(priceDigits(1500, 0)).toBe('1,500');
  });

  it('refuses to guess without a precision', () => {
    expect(priceDigits(12500000000, undefined)).toBeUndefined();
    expect(priceDigits(12500000000, NaN)).toBeUndefined();
    expect(priceDigits(12500000000, -1)).toBeUndefined();
  });

  it('refuses a price that is not an amount', () => {
    expect(priceDigits(NaN, 6)).toBeUndefined();
    expect(priceDigits(-1, 6)).toBeUndefined();
  });
});

describe('nft helpers', () => {
  it('joins collection and nonce', () => {
    expect(nftId('TESTCOL-ABCD', '7')).toBe('TESTCOL-ABCD/7');
  });

  it('links to the nonce page with encoded path segments', () => {
    expect(nftHref('TESTCOL-ABCD', '7')).toBe('/asset/TESTCOL-ABCD/7');
    expect(nftHref('A/B', '1?x')).toBe('/asset/A%2FB/1%3Fx');
  });
});

describe('displayAmount', () => {
  const base = { price: 7, currentBid: 0, reservePrice: 0 };

  it.each([
    [
      'a BuyItNow order shows its price',
      { marketType: 'BuyItNow' },
      7,
      'price',
    ],
    [
      'a BuyItNow order ignores a bid and a reserve',
      { marketType: 'BuyItNow', currentBid: 5, reservePrice: 3 },
      7,
      'price',
    ],
    [
      'an auction with a bid shows the bid, not the instant-buy price',
      { marketType: 'Auction', currentBid: 5, reservePrice: 3 },
      5,
      'bid',
    ],
    [
      'an auction with bid 0 shows the reserve',
      { marketType: 'Auction', currentBid: 0, reservePrice: 3 },
      3,
      'reserve',
    ],
    [
      'an auction with bid NaN falls to the reserve',
      { marketType: 'Auction', currentBid: NaN, reservePrice: 3 },
      3,
      'reserve',
    ],
    [
      'an auction with a negative bid falls to the reserve',
      { marketType: 'Auction', currentBid: -5, reservePrice: 3 },
      3,
      'reserve',
    ],
    [
      'an auction with bid Infinity falls to the reserve',
      { marketType: 'Auction', currentBid: Infinity, reservePrice: 3 },
      3,
      'reserve',
    ],
    [
      'an auction with neither has no amount',
      { marketType: 'Auction', currentBid: 0, reservePrice: 0 },
      undefined,
      'reserve',
    ],
    [
      'an auction with a bid and an invalid reserve still shows the bid',
      { marketType: 'Auction', currentBid: 5, reservePrice: NaN },
      5,
      'bid',
    ],
    [
      'an auction with a non-finite reserve has no amount',
      { marketType: 'Auction', currentBid: 0, reservePrice: Infinity },
      undefined,
      'reserve',
    ],
  ] as const)('%s', (_name, overrides, amount, kind) => {
    expect(displayAmount({ ...base, ...overrides })).toEqual({ amount, kind });
  });
});
