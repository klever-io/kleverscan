import { orderState } from '../orderStatus';

const NOW = 1_700_000_000;

describe('orderState', () => {
  it('is open for a created order that ends in the future', () => {
    expect(orderState({ status: 'created', endTime: NOW + 1 }, NOW)).toBe(
      'open',
    );
  });

  it('is expired for a created order that ended in the past', () => {
    expect(orderState({ status: 'created', endTime: NOW - 1 }, NOW)).toBe(
      'expired',
    );
  });

  it('is not open when endTime equals now (the boundary is expired)', () => {
    expect(orderState({ status: 'created', endTime: NOW }, NOW)).toBe(
      'expired',
    );
  });

  describe('ended auctions', () => {
    const past = { status: 'created', endTime: NOW - 1 };
    const auction = { ...past, marketType: 'Auction' };

    it('is ended for an auction past its end with a bid above 0', () => {
      expect(orderState({ ...auction, currentBid: 1 } as never, NOW)).toBe(
        'ended',
      );
    });

    it.each([
      ['an auction with bid 0', { ...auction, currentBid: 0 }],
      ['an auction with bid NaN', { ...auction, currentBid: NaN }],
      ['an auction with a negative bid', { ...auction, currentBid: -1 }],
      [
        'a buy-it-now with a stray bid',
        { ...past, marketType: 'BuyItNow', currentBid: 5 },
      ],
      [
        'an unknown status with a bid',
        { ...auction, status: 'weird', currentBid: 5 },
      ],
    ])('stays expired for %s', (_name, order) => {
      expect(orderState(order as never, NOW)).toBe('expired');
    });

    it('is open for an auction with a bid and a future end', () => {
      const order = { ...auction, endTime: NOW + 10, currentBid: 5 };
      expect(orderState(order as never, NOW)).toBe('open');
    });

    it.each([
      ['fulfilled', 'sold'],
      ['canceled', 'canceled'],
    ])('keeps %s as %s for an auction with a bid', (status, expected) => {
      const order = { ...auction, status, currentBid: 5 };
      expect(orderState(order as never, NOW)).toBe(expected);
    });
  });

  it('is sold for fulfilled, even with a future endTime', () => {
    expect(orderState({ status: 'fulfilled', endTime: NOW + 100 }, NOW)).toBe(
      'sold',
    );
  });

  it('is canceled for canceled, even with a future endTime', () => {
    expect(orderState({ status: 'canceled', endTime: NOW + 100 }, NOW)).toBe(
      'canceled',
    );
  });

  it('maps an unknown status to expired when endTime is in the past', () => {
    const order = { status: 'weird', endTime: NOW - 1 } as never;
    expect(orderState(order, NOW)).toBe('expired');
  });

  it('never maps an unknown status to open, even with a future endTime', () => {
    const order = { status: 'weird', endTime: NOW + 100 } as never;
    expect(orderState(order, NOW)).not.toBe('open');
  });

  it.each([NaN, Infinity, undefined, null, '1900000000'])(
    'is never open for a non-finite endTime (%s)',
    endTime => {
      const order = { status: 'created', endTime } as never;
      expect(orderState(order, NOW)).not.toBe('open');
    },
  );
});
