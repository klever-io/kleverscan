import api from '@/services/api';
import {
  DAY_MS,
  IChartStatsDay,
  IDayCount,
  STAT_FIELDS,
} from '@/services/requests/charts/series';

// Both calls throw on an error or an unreadable body, so the card can say so.

const failure = (error: unknown): Error =>
  error instanceof Error
    ? error
    : new Error(typeof error === 'string' && error ? error : 'request failed');

const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

// Both routes key a bucket by its UTC midnight; any other key joins to nothing.
const utcDay = (value: unknown): value is number =>
  amount(value) && value % DAY_MS === 0;

/** `period` completed days plus the one in progress, newest first. */
export const blockStatsByDayCall = async (
  period: number,
): Promise<IChartStatsDay[]> => {
  const response = await api.get({
    route: `block/statistics-by-day/${period}`,
  });
  if (response?.error) throw failure(response.error);

  const days = response?.data?.block_stats_by_day;
  // A malformed bucket is refused, not plotted as 0: that would draw a quiet
  // day the chain never had.
  // An empty list is refused too: the day in progress always has a bucket.
  const readable =
    Array.isArray(days) &&
    days.length > 0 &&
    days.every(
      day =>
        utcDay(day?.date) && STAT_FIELDS.every(field => amount(day[field])),
    );
  if (!readable) throw new Error('unreadable block statistics');
  return days;
};

/** One bucket per UTC day that had transactions; quiet days are omitted. */
export const transactionsByDayCall = async (
  period: number,
): Promise<IDayCount[]> => {
  const response = await api.get({
    route: `transaction/list/count/${period + 1}`,
  });
  if (response?.error) throw failure(response.error);

  const days = response?.data?.number_by_day;
  const readable =
    Array.isArray(days) &&
    days.every(day => utcDay(day?.key) && amount(day?.doc_count));
  if (!readable) throw new Error('unreadable transaction counts');
  return days;
};
