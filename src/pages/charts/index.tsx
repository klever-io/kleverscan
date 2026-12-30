import { Charts as Icon } from '@/assets/title-icons';
import ChartCard from '@/components/ChartsPage/ChartCard';
import { CHARTS } from '@/components/ChartsPage/charts';
import PeriodSelect from '@/components/ChartsPage/PeriodSelect';
import { ChartsGrid } from '@/components/ChartsPage/styles';
import ChartsSummary from '@/components/ChartsPage/Summary';
import { useChartsData } from '@/components/ChartsPage/useChartsData';
import Title from '@/components/Layout/Title';
import {
  DEFAULT_PERIOD,
  parsePeriod,
  Period,
} from '@/services/requests/charts/series';
import { Container, Header } from '@/styles/common';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useRouter } from 'next/router';
import React from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

// The chart tooltip shapes below are read by the home page and the shared
// chart components, which is why they still live here.
export interface ITooltipContent {
  label?: string;
  active?: boolean;
  payload?: any;
}

export interface ITooltipTxsData extends ITooltipContent {
  payload?: {
    payload: {
      date: number;
      value: number;
    };
    value: number;
  }[];
}

export interface IDoubleChart {
  dateNow: string;
  datePast: string;
  valueNow: number;
  valuePast: number;
}

export interface ITooltipDoubleTxsData extends ITooltipContent {
  payload?: {
    payload: IDoubleChart;
  }[];
}

export interface ITooltipPriceData extends ITooltipContent {
  payload?: {
    value: number;
    name: string;
  }[];
}

export interface IChartData {
  date?: number;
  value: number;
}

const Charts: React.FC = () => {
  const { t } = useTranslation(['common', 'charts']);
  const router = useRouter();
  const period = parsePeriod(router.query.period);
  const { days, stats, transactions } = useChartsData(period);

  const selectPeriod = (next: Period) => {
    const { period: _current, ...rest } = router.query;
    router.replace(
      {
        pathname: router.pathname,
        // The default stays out of the URL, so /charts has one address.
        query: next === DEFAULT_PERIOD ? rest : { ...rest, period: next },
      },
      undefined,
      { shallow: true, scroll: false },
    );
  };

  return (
    <Container>
      <Header>
        <Title title={t('common:Titles.Charts')} Icon={Icon} />
        <PeriodSelect period={period} onChange={selectPeriod} />
      </Header>

      <ChartsSummary
        period={period}
        days={days}
        transactions={transactions.status}
        stats={stats.status}
      />

      <ChartsGrid>
        {CHARTS.map(chart => {
          const source = chart.source === 'stats' ? stats : transactions;
          return (
            <ChartCard
              key={chart.id}
              chart={chart}
              days={days}
              status={source.status}
              onRetry={source.retry}
            />
          );
        })}
      </ChartsGrid>
    </Container>
  );
};

export const getServerSideProps: GetServerSideProps = async ({
  locale = 'en',
}) => {
  const props = await serverSideTranslations(
    locale,
    ['charts', 'common'],
    nextI18nextConfig,
    ['en'],
  );

  return { props };
};

export default Charts;
