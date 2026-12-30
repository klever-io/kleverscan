import {
  LegendDot,
  LegendItem,
  VisuallyHidden,
} from '@/components/DataList/styles';
import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import Skeleton from '@/components/Skeleton';
import { useTheme } from '@/contexts/theme';
import { dayLabel, IChartDay, sumOf } from '@/services/requests/charts/series';
import { useTranslation } from 'next-i18next';
import React from 'react';
import {
  compactValue,
  exactValue,
  IChartDef,
  plotValue,
  seriesColor,
} from './charts';
import SeriesChart from './SeriesChart';
import {
  Card,
  CardLegend,
  CardRange,
  CardTitle,
  ChartArea,
  ChartMessage,
  RetryButton,
} from './styles';

export type ChartStatus = 'loading' | 'error' | 'ready';

interface IChartCardProps {
  chart: IChartDef;
  days: IChartDay[];
  status: ChartStatus;
  onRetry: () => void;
}

const ChartCard: React.FC<IChartCardProps> = ({
  chart,
  days,
  status,
  onRetry,
}) => {
  const { t } = useTranslation(['charts', 'common']);
  const { theme } = useTheme();

  const title = t(chart.i18nKey);
  const month = (key: string) => t(`common:Date.Months.${key}`);
  const ready = status === 'ready' && days.length > 0;

  const series = chart.series.map(item => ({
    ...item,
    label: t(item.i18nKey),
    color: seriesColor(item.color, theme),
    total: ready ? compactValue(sumOf(days, item.key), chart.unit) : undefined,
  }));

  const range = ready
    ? t('charts:Range', {
        from: dayLabel(days[0].day, month),
        to: dayLabel(days[days.length - 1].day, month),
      })
    : undefined;

  const rowsFor = (day: number) => {
    const match = days.find(item => item.day === day);
    if (!match) return undefined;
    return {
      date: dayLabel(day, month),
      rows: series.map(item => ({
        key: item.key,
        label: item.label,
        color: item.color,
        value: exactValue(match[item.key], chart.unit),
      })),
    };
  };

  const body = () => {
    if (status === 'loading') {
      return <Skeleton width="100%" height="100%" />;
    }
    if (status === 'error') {
      return (
        <ChartMessage role="alert">
          {t('charts:Error')}
          <RetryButton type="button" onClick={onRetry}>
            {t('charts:Retry')}
            <VisuallyHidden>{` ${title}`}</VisuallyHidden>
          </RetryButton>
        </ChartMessage>
      );
    }
    if (!ready) {
      return <ChartMessage>{t('charts:Empty')}</ChartMessage>;
    }
    return (
      <SeriesChart
        label={title}
        points={days.map(day => ({
          day: day.day,
          label: dayLabel(day.day, month),
          ...Object.fromEntries(
            chart.series.map(item => [
              item.key,
              plotValue(day[item.key], chart.unit),
            ]),
          ),
        }))}
        lines={series.map(item => ({ key: item.key, color: item.color }))}
        area={chart.area}
        wholeNumbers={chart.unit === 'count'}
        rowsFor={rowsFor}
      />
    );
  };

  return (
    <Card
      aria-label={title}
      aria-busy={status === 'loading'}
      data-testid={`chart-${chart.id}`}
    >
      <CardTitle>{title}</CardTitle>
      <CardRange>
        {range ?? HOLD_LINE}
        {status === 'loading' && (
          <Skeleton
            width="12em"
            height="0.75em"
            containerCustomStyles={SKELETON_INLINE}
          />
        )}
      </CardRange>
      <CardLegend>
        {series.map(item => (
          <LegendItem key={item.key}>
            <LegendDot $color={item.color} />
            {item.label}
            {item.total !== undefined && <strong>{item.total}</strong>}
            {status === 'loading' && (
              <Skeleton
                width="5em"
                height="0.75em"
                containerCustomStyles={SKELETON_INLINE}
              />
            )}
          </LegendItem>
        ))}
      </CardLegend>
      <ChartArea>{body()}</ChartArea>
    </Card>
  );
};

export default ChartCard;
