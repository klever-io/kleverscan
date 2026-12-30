import {
  exactAmount,
  klvAmount,
  NUMBER_LOCALE,
} from '@/components/DataList/format';
import { SeriesKey } from '@/services/requests/charts/series';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { DefaultTheme } from 'styled-components';

export type SeriesColor = 'primary' | 'secondary' | 'burn';
export type ChartSource = 'transactions' | 'stats';
export type ChartUnit = 'count' | 'klv';

export interface IChartSeries {
  key: SeriesKey;
  i18nKey: string;
  color: SeriesColor;
}

export interface IChartDef {
  id: string;
  i18nKey: string;
  source: ChartSource;
  unit: ChartUnit;
  area?: boolean;
  series: IChartSeries[];
}

export const CHARTS: IChartDef[] = [
  {
    id: 'transactions',
    i18nKey: 'charts:Charts.DailyTransactions',
    source: 'transactions',
    unit: 'count',
    area: true,
    series: [
      {
        key: 'transactions',
        i18nKey: 'charts:Series.Transactions',
        color: 'primary',
      },
    ],
  },
  {
    id: 'minted-burned',
    i18nKey: 'charts:Charts.MintedVsBurned',
    source: 'stats',
    unit: 'klv',
    series: [
      {
        key: 'totalMinted',
        i18nKey: 'charts:Series.Minted',
        color: 'secondary',
      },
      { key: 'totalBurned', i18nKey: 'charts:Series.Burned', color: 'burn' },
    ],
  },
  {
    id: 'rewards',
    i18nKey: 'charts:Charts.BlockVsTransactionRewards',
    source: 'stats',
    unit: 'klv',
    series: [
      {
        key: 'totalBlockRewards',
        i18nKey: 'charts:Series.BlockRewards',
        color: 'primary',
      },
      {
        key: 'totalTxRewards',
        i18nKey: 'charts:Series.TransactionRewards',
        color: 'secondary',
      },
    ],
  },
  {
    id: 'pools',
    i18nKey: 'charts:Charts.RewardPools',
    source: 'stats',
    unit: 'klv',
    series: [
      {
        key: 'totalStakingRewards',
        i18nKey: 'charts:Series.KlvPool',
        color: 'primary',
      },
      {
        key: 'totalKappsFees',
        i18nKey: 'charts:Series.KfiPool',
        color: 'secondary',
      },
    ],
  },
];

// Dark gets its own set: the old second line (#585A92) measured 2.9:1 on a
// dark card, under the 3:1 a chart line needs. These are 5.2:1 or better.
const COLORS: Record<SeriesColor, (theme: DefaultTheme) => string> = {
  primary: theme => (theme.dark ? '#C95ED4' : theme.violet),
  secondary: theme => (theme.dark ? '#B28DF6' : theme.purple),
  burn: theme => (theme.dark ? '#FF4465' : theme.red),
};

export const seriesColor = (color: SeriesColor, theme: DefaultTheme): string =>
  COLORS[color](theme);

/** The number a point is plotted at: whole KLV, or the count itself. */
export const plotValue = (raw: number, unit: ChartUnit): number =>
  unit === 'klv' ? raw / 10 ** KLV_PRECISION : raw;

/** Compact, for legends and tiles. */
export const compactValue = (raw: number, unit: ChartUnit): string =>
  unit === 'klv' ? klvAmount(raw) : raw.toLocaleString(NUMBER_LOCALE);

/** In full, for tooltips. */
export const exactValue = (raw: number, unit: ChartUnit): string =>
  unit === 'klv'
    ? `${exactAmount(raw, KLV_PRECISION)} KLV`
    : raw.toLocaleString(NUMBER_LOCALE);
