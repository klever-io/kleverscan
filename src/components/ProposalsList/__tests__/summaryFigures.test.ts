import { proposalFiguresComplete, proposalSummary } from '../summaryFigures';

describe('proposalSummary', () => {
  it('derives shares and segments from consistent counts', () => {
    const out = proposalSummary({
      total: 100,
      active: 10,
      approved: 60,
      denied: 30,
    });
    expect(out.tiles).toEqual({
      total: 100,
      active: 10,
      approved: 60,
      denied: 30,
    });
    expect(out.shares).toEqual({
      active: '10%',
      approved: '60%',
      denied: '30%',
    });
    expect(out.segments).toEqual([
      { key: 'active', count: 10 },
      { key: 'approved', count: 60 },
      { key: 'denied', count: 30 },
    ]);
  });

  it('adds an other segment when the statuses fall short of the total', () => {
    const out = proposalSummary({
      total: 100,
      active: 10,
      approved: 20,
      denied: 0,
    });
    expect(out.segments.at(-1)).toEqual({ key: 'other', count: 70 });
  });

  it('does not call the rest "other" while a count is still missing', () => {
    const out = proposalSummary({ total: 40, active: 1, denied: 5 });
    expect(out.tiles.approved).toBeUndefined();
    expect(out.segments.map(s => s.key)).toEqual(['active', 'denied']);
  });

  it('never draws a negative other and clamps shares at the sum', () => {
    const out = proposalSummary({
      total: 5,
      active: 10,
      approved: 10,
      denied: 0,
    });
    expect(out.segments.find(s => s.key === 'other')).toBeUndefined();
    expect(out.shares.active).toBe('50%');
    expect(out.segments.every(s => s.count > 0)).toBe(true);
  });

  it.each([undefined, null, NaN, Infinity, -Infinity, -3, '7'])(
    'leaves a count of %p out instead of guessing',
    bad => {
      const out = proposalSummary({
        total: 10,
        active: bad as never,
        approved: 4,
        denied: 2,
      });
      expect(out.tiles.active).toBeUndefined();
      expect(out.shares.active).toBe('--');
      expect(out.shares.approved).toBe('40%');
      expect(out.segments.map(s => s.key)).toEqual(['approved', 'denied']);
    },
  );

  it.each([undefined, null, NaN, Infinity, -1, 0])(
    'has no segments or shares for a total of %p',
    bad => {
      const out = proposalSummary({
        total: bad as never,
        active: 1,
        approved: 1,
        denied: 1,
      });
      expect(out.tiles.total).toBe(bad === 0 ? 0 : undefined);
      if (bad === 0) {
        expect(out.shares.active).toBe('33.3%');
      } else {
        expect(out.shares.active).toBe('--');
        expect(out.segments).toEqual([]);
      }
    },
  );

  it('handles huge counts', () => {
    const out = proposalSummary({ total: 1e30, active: 1e30 });
    expect(out.shares.active).toBe('100%');
  });
});

describe('proposalFiguresComplete', () => {
  it('is true only when all four counts are numbers', () => {
    const full = { total: 3, active: 1, approved: 1, denied: 1 };
    expect(proposalFiguresComplete(full)).toBe(true);
    expect(proposalFiguresComplete({ ...full, total: 0 })).toBe(true);
    (['total', 'active', 'approved', 'denied'] as const).forEach(key => {
      expect(proposalFiguresComplete({ ...full, [key]: undefined })).toBe(
        false,
      );
    });
    expect(proposalFiguresComplete(undefined)).toBe(false);
  });
});
