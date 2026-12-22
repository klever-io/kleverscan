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

  const days = useMemo(
    () => buildDays(stats.data, transactions.data, period, Date.now()),
    // Read the clock again whenever an answer lands, not on every render.
    [stats.data, transactions.data, period],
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
