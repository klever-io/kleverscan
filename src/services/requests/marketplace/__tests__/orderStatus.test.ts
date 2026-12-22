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
