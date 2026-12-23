import {
  buildDays,
  DAY_MS,
  dayLabel,
  DEFAULT_PERIOD,
  IChartStatsDay,
  lastCompleteDay,
  parsePeriod,
  periodDays,
  sumOf,
  tickIndexes,
} from '../series';

// 2026-12-22 13:40 UTC; the day in progress opened at TODAY.
const TODAY = Date.UTC(2026, 11, 22);
const NOW = TODAY + 13 * 60 * 60 * 1000 + 40 * 60 * 1000;

const stat = (date: number, minted = 10): IChartStatsDay => ({
  date,
  totalMinted: minted,
  totalBurned: 1,
  totalBlockRewards: 2,
  totalTxRewards: 3,
  totalStakingRewards: 4,
  totalKappsFees: 5,
});

describe('parsePeriod', () => {
  it.each(['7', '15', '30', '90'])('accepts %s', raw => {
    expect(parsePeriod(raw)).toBe(Number(raw));
  });

  it.each([
    undefined,
    '',
    '0',
    '-7',
    '7.5',
    '8',
    '1e1',
    'Infinity',
    'NaN',
    '99999999999999999999',
    ' 7',
    '07x',
    7,
  ])('falls back to the default for %p', raw => {
    expect(parsePeriod(raw)).toBe(DEFAULT_PERIOD);
  });

  it('reads the first of a repeated parameter', () => {
    expect(parsePeriod(['90', '7'])).toBe(90);
    expect(parsePeriod(['bogus', '7'])).toBe(DEFAULT_PERIOD);
  });
});

describe('periodDays', () => {
  it('ends on yesterday and leaves the day in progress out', () => {
    const days = periodDays(7, NOW);
    expect(days).toHaveLength(7);
    expect(days[6]).toBe(TODAY - DAY_MS);
    expect(days[0]).toBe(TODAY - 7 * DAY_MS);
    expect(days).not.toContain(TODAY);
  });

  it('still excludes today in its first millisecond', () => {
    expect(lastCompleteDay(TODAY)).toBe(TODAY - DAY_MS);
    expect(lastCompleteDay(TODAY - 1)).toBe(TODAY - 2 * DAY_MS);
  });
});

describe('buildDays', () => {
  const stats = [0, 1, 2, 3].map(back => stat(TODAY - back * DAY_MS));

  it('joins both sources on the UTC day, oldest first', () => {
    const days = buildDays(
      stats,
      [
        { key: TODAY, doc_count: 99 },
        { key: TODAY - DAY_MS, doc_count: 7 },
        { key: TODAY - 3 * DAY_MS, doc_count: 5 },
      ],
      3,
      NOW,
    );

    expect(days.map(day => day.day)).toEqual([
      TODAY - 3 * DAY_MS,
      TODAY - 2 * DAY_MS,
      TODAY - DAY_MS,
    ]);
    // The middle day is missing from the count route: a quiet day, not a gap.
    expect(days.map(day => day.transactions)).toEqual([5, 0, 7]);
    expect(days[0].totalMinted).toBe(10);
  });

  it('never plots the day in progress', () => {
    const days = buildDays(stats, [{ key: TODAY, doc_count: 99 }], 3, NOW);
    expect(days.some(day => day.day === TODAY)).toBe(false);
    expect(sumOf(days, 'transactions')).toBe(0);
  });

  it('cuts the days before the chain has statistics', () => {
    const young = [stat(TODAY), stat(TODAY - DAY_MS), stat(TODAY - 2 * DAY_MS)];
    const days = buildDays(young, [], 7, NOW);
    expect(days.map(day => day.day)).toEqual([
      TODAY - 2 * DAY_MS,
      TODAY - DAY_MS,
    ]);
  });

  it('zero-fills a statistics gap inside the range', () => {
    const gapped = [stat(TODAY - DAY_MS), stat(TODAY - 3 * DAY_MS)];
    const days = buildDays(gapped, [], 3, NOW);
    expect(days.map(day => day.totalMinted)).toEqual([10, 0, 10]);
  });

  it('is empty when the statistics hold no day of the period', () => {
    expect(buildDays([stat(TODAY)], [], 7, NOW)).toEqual([]);
    expect(buildDays([], [], 7, NOW)).toEqual([]);
  });

  it('keeps the whole period when only the counts arrived', () => {
    const days = buildDays(
      undefined,
      [{ key: TODAY - DAY_MS, doc_count: 4 }],
      7,
      NOW,
    );
    expect(days).toHaveLength(7);
    expect(sumOf(days, 'transactions')).toBe(4);
    expect(sumOf(days, 'totalMinted')).toBe(0);
  });

  it('plots no transactions when only the statistics arrived', () => {
    const days = buildDays(stats, undefined, 3, NOW);
    expect(days).toHaveLength(3);
    expect(sumOf(days, 'transactions')).toBe(0);
    expect(sumOf(days, 'totalMinted')).toBe(30);
  });

  it('drops the oldest day when the newer answer came a UTC day later', () => {
    const counts = [{ key: TODAY - DAY_MS, doc_count: 4 }];
    const days = buildDays(undefined, counts, 3, NOW, NOW + DAY_MS);
    // The newer answer asked for the three days up to TODAY, not for day -3.
    expect(days.map(day => day.day)).toEqual([
      TODAY - 2 * DAY_MS,
      TODAY - DAY_MS,
    ]);
  });

  it('keeps the whole period when both answers came on the same UTC day', () => {
    const later = NOW + 60 * 60 * 1000;
    expect(buildDays(undefined, [], 3, NOW, later)).toHaveLength(3);
  });

  it('leaves its inputs in the order it received them', () => {
    const counts = [
      { key: TODAY - DAY_MS, doc_count: 1 },
      { key: TODAY - 2 * DAY_MS, doc_count: 2 },
    ];
    const statsBefore = stats.map(day => day.date);
    const countsBefore = counts.map(day => day.key);
    buildDays(stats, counts, 3, NOW);
    expect(stats.map(day => day.date)).toEqual(statsBefore);
    expect(counts.map(day => day.key)).toEqual(countsBefore);
  });
});

describe('dayLabel', () => {
  it('prints day and translated month', () => {
    expect(dayLabel(Date.UTC(2026, 0, 5), month => `<${month}>`)).toBe(
      '05 <Jan>',
    );
  });

  // A machine running in UTC cannot tell a local read from a UTC one by its
  // answer, so the local reads are made to throw.
  it('reads the day in UTC, never in the reader timezone', () => {
    const local = (['getDate', 'getMonth'] as const).map(method =>
      jest.spyOn(Date.prototype, method).mockImplementation(() => {
        throw new Error(`local ${method}`);
      }),
    );
    try {
      expect(dayLabel(Date.UTC(2026, 11, 22, 23, 30), month => month)).toBe(
        '22 Dec',
      );
    } finally {
      local.forEach(spy => spy.mockRestore());
    }
  });
});

describe('tickIndexes', () => {
  it('always labels the newest day and keeps the gaps equal', () => {
    expect(tickIndexes(30, 7)).toEqual([4, 9, 14, 19, 24, 29]);
    expect(tickIndexes(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(tickIndexes(90, 4)).toEqual([29, 59, 89]);
  });

  // The chart hands over a measured width, which is 0 before first layout.
  it.each([0, -3, 1, NaN, 2.9])(
    'falls back to the two ends for a tick budget of %p',
    budget => {
      expect(tickIndexes(30, budget)).toEqual([0, 29]);
    },
  );

  it('labels every day when the budget allows it', () => {
    expect(tickIndexes(30, Infinity)).toHaveLength(30);
  });

  it('handles one point and none', () => {
    expect(tickIndexes(1, 7)).toEqual([0]);
    expect(tickIndexes(0, 7)).toEqual([]);
  });
});
