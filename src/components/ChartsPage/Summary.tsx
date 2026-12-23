import {
  formatShare,
  klvAmount,
  NUMBER_LOCALE,
} from '@/components/DataList/format';
import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import {
  Tile,
  TileLabel,
  TileSub,
  TileValue,
  TilesGrid,
} from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import { IChartDay, Period, sumOf } from '@/services/requests/charts/series';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { ChartStatus } from './ChartCard';
import { ChartsSummaryCard } from './styles';

interface ISummaryProps {
  period: Period;
  days: IChartDay[];
  transactions: ChartStatus;
  stats: ChartStatus;
}

interface ITile {
  key: string;
  label: string;
  status: ChartStatus;
  value: string;
  sub: string;
}

/** formatAmount prints every non-positive figure as 0, and a period can burn
 *  more than it mints. */
const signedKlv = (raw: number): string =>
  raw < 0 ? `-${klvAmount(-raw)}` : klvAmount(raw);

// formatShare is a part of a whole and stops at 100%; burn can pass mint.
const shareOfMinted = (burned: number, minted: number): string =>
  minted > 0 && burned > minted
    ? `${Math.round((burned / minted) * 100).toLocaleString(NUMBER_LOCALE)}%`
    : formatShare(burned, minted);

const ChartsSummary: React.FC<ISummaryProps> = ({
  period,
  days,
  transactions,
  stats,
}) => {
  const { t } = useTranslation('charts');
  const label = t('charts:Summary.Aria');
  const span = t('charts:Period.Days', { days: period });

  const count = sumOf(days, 'transactions');
  const minted = sumOf(days, 'totalMinted');
  const burned = sumOf(days, 'totalBurned');
  const perDay = (total: number) => total / Math.max(days.length, 1);

  const tiles: ITile[] = [
    {
      key: 'transactions',
      label: t('charts:Summary.Transactions', { period: span }),
      status: transactions,
      value: count.toLocaleString(NUMBER_LOCALE),
      sub: t('charts:Summary.PerDay', {
        average: Math.round(perDay(count)).toLocaleString(NUMBER_LOCALE),
      }),
    },
    {
      key: 'minted',
      label: t('charts:Summary.Minted', { period: span }),
      status: stats,
      value: klvAmount(minted),
      sub: t('charts:Summary.PerDay', { average: klvAmount(perDay(minted)) }),
    },
    {
      key: 'burned',
      label: t('charts:Summary.Burned', { period: span }),
      status: stats,
      value: klvAmount(burned),
      sub: t('charts:Summary.ShareOfMinted', {
        share: shareOfMinted(burned, minted),
      }),
    },
    {
      key: 'net',
      label: t('charts:Summary.Net', { period: span }),
      status: stats,
      value: signedKlv(minted - burned),
      sub: t('charts:Summary.NetSub'),
    },
  ];

  const busy = transactions === 'loading' || stats === 'loading';

  return (
    <ChartsSummaryCard
      aria-label={label}
      aria-busy={busy}
      data-testid="charts-summary"
    >
      <TilesGrid>
        {tiles.map(tile => {
          const loading = tile.status === 'loading';
          const shown = tile.status === 'ready' && days.length > 0;
          return (
            <Tile key={tile.key} data-testid={`charts-tile-${tile.key}`}>
              <TileLabel>{tile.label}</TileLabel>
              <TileValue>
                {shown ? tile.value : HOLD_LINE}
                {loading && (
                  <Skeleton
                    width="4.5em"
                    height="0.75em"
                    containerCustomStyles={SKELETON_INLINE}
                  />
                )}
                {!shown && !loading && '--'}
              </TileValue>
              <TileSub>
                {shown ? tile.sub : HOLD_LINE}
                {loading && (
                  <Skeleton
                    width="6em"
                    height="0.75em"
                    containerCustomStyles={SKELETON_INLINE}
                  />
                )}
              </TileSub>
            </Tile>
          );
        })}
      </TilesGrid>
    </ChartsSummaryCard>
  );
};

export default ChartsSummary;
