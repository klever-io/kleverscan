import { listingsFigureFor, listingsFor } from '../summaryFigures';

const tally = (complete: boolean) => ({
  total: 5,
  byMarketplace: { a: 3, b: 2 },
  complete,
});

describe('listingsFor', () => {
  it('returns undefined without data', () => {
    expect(listingsFor(undefined, 'a')).toBeUndefined();
  });

  it('returns the count of a listed marketplace when complete', () => {
    expect(listingsFor(tally(true), 'a')).toBe(3);
  });

  it('returns 0 for an unlisted marketplace when complete', () => {
    expect(listingsFor(tally(true), 'z')).toBe(0);
  });

  it('returns 0 for an inherited property name, not a function', () => {
    expect(listingsFor(tally(true), 'constructor')).toBe(0);
  });

  it('returns undefined for a listed marketplace when incomplete', () => {
    expect(listingsFor(tally(false), 'a')).toBeUndefined();
  });

  it('returns undefined, not 0, for an unlisted marketplace when incomplete', () => {
    expect(listingsFor(tally(false), 'z')).toBeUndefined();
  });
});

describe('listingsFigureFor', () => {
  const base = { total: 9, byMarketplace: { a: 3 }, retryable: false };

  it('returns an exact count for a complete tally, 0 when absent', () => {
    const t = { ...base, complete: true, lowerBound: false };
    expect(listingsFigureFor(t, 'a')).toEqual({ count: 3, atLeast: false });
    expect(listingsFigureFor(t, 'z')).toEqual({ count: 0, atLeast: false });
  });

  it('returns an at-least count for a lower bound, 0 when absent', () => {
    const t = { ...base, complete: false, lowerBound: true };
    expect(listingsFigureFor(t, 'a')).toEqual({ count: 3, atLeast: true });
    expect(listingsFigureFor(t, 'z')).toEqual({ count: 0, atLeast: true });
    expect(listingsFigureFor(t, 'constructor')).toEqual({
      count: 0,
      atLeast: true,
    });
  });

  it('returns undefined when neither complete nor a lower bound, or no data', () => {
    const t = { ...base, complete: false, lowerBound: false };
    expect(listingsFigureFor(t, 'a')).toBeUndefined();
    expect(listingsFigureFor(undefined, 'a')).toBeUndefined();
  });
});
