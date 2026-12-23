import { useTheme } from '@/contexts/theme';
import { formatAmount } from '@/utils/formatFunctions';
import { tickIndexes } from '@/services/requests/charts/series';
import React, { useEffect, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartTooltip, { ITooltipRow } from './ChartTooltip';

export interface ISeriesChartPoint {
  day: number;
  label: string;
  [series: string]: number | string;
}

export interface ISeriesChartLine {
  key: string;
  color: string;
}

interface ISeriesChartProps {
  /** Names the plot for assistive tech; the figures sit in the legend. */
  label: string;
  points: ISeriesChartPoint[];
  lines: ISeriesChartLine[];
  area?: boolean;
  wholeNumbers?: boolean;
  rowsFor: (day: number) => { date: string; rows: ITooltipRow[] } | undefined;
}

const Y_AXIS_WIDTH = 52;
const RIGHT_MARGIN = 24;
const LABEL_SLOT = 56;

const SeriesChart: React.FC<ISeriesChartProps> = ({
  label,
  points,
  lines,
  area,
  wholeNumbers,
  rowsFor,
}) => {
  const { theme } = useTheme();
  const tick = { fill: theme.darkText, fontSize: '0.75rem' };

  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A date label is about 40px at 0.75rem; a 56px slot keeps them apart.
  const ticks = tickIndexes(
    points.length,
    Math.min(7, (width - Y_AXIS_WIDTH - RIGHT_MARGIN) / LABEL_SLOT),
  ).map(index => points[index].label);

  return (
    <div
      ref={box}
      role="img"
      aria-label={label}
      style={{ width: '100%', height: '100%' }}
    >
      <ResponsiveContainer width="100%" height="100%">
        {/* The right margin is half a date label: the last tick is centred on
          the last point and was cut off at the card's edge without it. */}
        <ComposedChart
          data={points}
          margin={{ top: 8, right: RIGHT_MARGIN, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke={theme.black10} />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={tick}
            tickMargin={8}
            ticks={ticks}
            interval={0}
          />
          <YAxis
            width={Y_AXIS_WIDTH}
            axisLine={false}
            tickLine={false}
            tick={tick}
            tickFormatter={formatAmount}
            allowDecimals={!wholeNumbers}
          />
          <Tooltip
            content={<ChartTooltip rowsFor={rowsFor} />}
            cursor={{ stroke: theme.black20 }}
            wrapperStyle={{ outline: 'none', zIndex: 2 }}
          />
          {lines.map(line =>
            area ? (
              <Area
                key={line.key}
                type="linear"
                dataKey={line.key}
                stroke={line.color}
                strokeWidth={2}
                fill={line.color}
                fillOpacity={0.14}
                isAnimationActive={false}
              />
            ) : (
              <Line
                key={line.key}
                type="linear"
                dataKey={line.key}
                stroke={line.color}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};

export default SeriesChart;
