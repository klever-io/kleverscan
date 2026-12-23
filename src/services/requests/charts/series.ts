export const PERIODS = [7, 15, 30, 90] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = 30;

export const DAY_MS = 24 * 60 * 60 * 1000;

/** The stat fields the charts plot, all raw KLV units. */
export const STAT_FIELDS = [
  'totalMinted',
  'totalBurned',
  'totalBlockRewards',
  'totalTxRewards',
  'totalStakingRewards',
  'totalKappsFees',
] as const;
export type StatField = (typeof STAT_FIELDS)[number];

export type IChartStatsDay = { date: number } & Record<StatField, number>;

export interface IDayCount {
  key: number;
  doc_count: number;
}

export type SeriesKey = StatField | 'transactions';

/** One completed UTC day; `day` is the midnight that opened it. */
export type IChartDay = { day: number } & Record<SeriesKey, number>;

/** Reads `?period=`; anything but a listed period is the default. */
export const parsePeriod = (raw: unknown): Period => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return DEFAULT_PERIOD;
  const match = PERIODS.find(period => period === Number(value));
  return match ?? DEFAULT_PERIOD;
};

/** The midnight that opened the last UTC day that has fully passed. */
export const lastCompleteDay = (now: number): number =>
  Math.floor(now / DAY_MS) * DAY_MS - DAY_MS;

/** The completed days a period covers, oldest first. */
export const periodDays = (period: number, now: number): number[] => {
  const last = lastCompleteDay(now);
  return Array.from(
    { length: period },
    (_, index) => last - (period - 1 - index) * DAY_MS,
  );
};

const EMPTY_STATS: Record<StatField, number> = {
  totalMinted: 0,
  totalBurned: 0,
  totalBlockRewards: 0,
  totalTxRewards: 0,
  totalStakingRewards: 0,
  totalKappsFees: 0,
};

/**
 * Joins the two routes on the UTC day both key their buckets by. A day the
 * count route omits is a quiet day and plots as 0. Days before the first stat
 * bucket are cut rather than drawn as zeros. `now` is when the older answer
 * was fetched and `newest` when the newer one was.
 */
export const buildDays = (
  stats: IChartStatsDay[] | undefined,
  counts: IDayCount[] | undefined,
  period: number,
  now: number,
  newest = now,
): IChartDay[] => {
  const statsByDay = new Map((stats ?? []).map(day => [day.date, day]));
  const countByDay = new Map(
    (counts ?? []).map(day => [day.key, day.doc_count]),
  );

  // An answer fetched a UTC day later never asked for the oldest day.
  const asked = lastCompleteDay(newest) - period * DAY_MS;
  let days = periodDays(period, now).filter(day => day > asked);
  if (stats) {
    const first = days.findIndex(day => statsByDay.has(day));
    days = first === -1 ? [] : days.slice(first);
  }

  return days.map(day => {
    const stat = statsByDay.get(day);
    return {
      day,
      transactions: countByDay.get(day) ?? 0,
      ...(stat
        ? Object.fromEntries(STAT_FIELDS.map(field => [field, stat[field]]))
        : EMPTY_STATS),
    } as IChartDay;
  });
};

export const sumOf = (days: IChartDay[], key: SeriesKey): number =>
  days.reduce((sum, day) => sum + day[key], 0);

const MONTH_KEYS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "21 Dec", read in UTC like the bucket it names. */
export const dayLabel = (
  day: number,
  translateMonth: (month: string) => string,
): string => {
  const date = new Date(day);
  return `${String(date.getUTCDate()).padStart(2, '0')} ${translateMonth(
    MONTH_KEYS[date.getUTCMonth()],
  )}`;
};

/**
 * The positions that get a date under the axis: evenly spaced and counted back
 * from the newest day, so the last day is always labelled and the gaps between
 * labels are all the same.
 */
export const tickIndexes = (points: number, maxTicks: number): number[] => {
  if (points <= 0) return [];
  const wanted = Math.max(2, Math.floor(maxTicks) || 0);
  const step = Math.max(1, Math.ceil((points - 1) / (wanted - 1)));
  const indexes: number[] = [];
  for (let index = points - 1; index >= 0; index -= step)
    indexes.unshift(index);
  return indexes;
};
