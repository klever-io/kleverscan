import { listingsFor } from '../summaryFigures';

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
