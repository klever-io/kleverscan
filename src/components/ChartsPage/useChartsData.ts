import {
  blockStatsByDayCall,
  transactionsByDayCall,
} from '@/services/requests/charts';
import {
  buildDays,
  IChartDay,
  Period,
} from '@/services/requests/charts/series';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { ChartStatus } from './ChartCard';

const FIVE_MINUTES = 5 * 60 * 1000;

interface ISource {
  status: ChartStatus;
  retry: () => void;
}

interface IChartsData {
  days: IChartDay[];
  stats: ISource;
  transactions: ISource;
}

// A retry without data goes back to pending, so it reads as loading again.
const statusOf = (query: { data: unknown; isError: boolean }): ChartStatus => {
  if (query.data !== undefined) return 'ready';
  return query.isError ? 'error' : 'loading';
};

export const useChartsData = (period: Period): IChartsData => {
  // api.get already tries three times; a second layer would multiply that.
  const options = { staleTime: FIVE_MINUTES, retry: false } as const;

  const stats = useQuery({
    queryKey: ['chartsBlockStats', period],
    queryFn: () => blockStatsByDayCall(period),
    ...options,
  });
  const transactions = useQuery({
    queryKey: ['chartsTransactions', period],
    queryFn: () => transactionsByDayCall(period),
    ...options,
  });

  // The window ends where the older answer does: an answer from before UTC
  // midnight still holds that day as a partial one.
  const fetched = [stats, transactions]
    .filter(query => query.data !== undefined)
    .map(query => query.dataUpdatedAt);
  const oldest = fetched.length ? Math.min(...fetched) : 0;
  const newest = fetched.length ? Math.max(...fetched) : 0;
  const days = useMemo(
    () =>
      buildDays(
        stats.data,
        transactions.data,
        period,
        oldest || Date.now(),
        newest || Date.now(),
      ),
    [stats.data, transactions.data, period, oldest, newest],
  );

  return {
    days,
    stats: { status: statusOf(stats), retry: () => stats.refetch() },
    transactions: {
      status: statusOf(transactions),
      retry: () => transactions.refetch(),
    },
  };
};
