import { LegendDot } from '@/components/DataList/styles';
import React from 'react';
import { TooltipBox, TooltipDate, TooltipRow } from './styles';

export interface ITooltipRow {
  key: string;
  label: string;
  color: string;
  value: string;
}

interface IChartTooltipProps {
  active?: boolean;
  payload?: { payload?: { day?: number } }[];
  /** The rows for the hovered day, read from the raw figures. */
  rowsFor: (day: number) => { date: string; rows: ITooltipRow[] } | undefined;
}

const ChartTooltip: React.FC<IChartTooltipProps> = ({
  active,
  payload,
  rowsFor,
}) => {
  const day = payload?.[0]?.payload?.day;
  if (!active || typeof day !== 'number') return null;

  const content = rowsFor(day);
  if (!content) return null;

  return (
    <TooltipBox>
      <TooltipDate>{content.date}</TooltipDate>
      {content.rows.map(row => (
        <TooltipRow key={row.key}>
          <LegendDot $color={row.color} />
          {row.label}
          <strong>{row.value}</strong>
        </TooltipRow>
      ))}
    </TooltipBox>
  );
};

export default ChartTooltip;
