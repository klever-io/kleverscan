import { AmountPrimary, NumericCell } from '@/components/DataList/styles';
import { IRowSection } from '@/types/index';
import React from 'react';
import { PARAM_COLUMNS, ParamColumnKey } from './columns';
import { INetworkParamRow } from './paramRows';
import ProposeChangeButton from './ProposeChangeButton';
import { ParameterNameText } from './styles';

export const COLUMN_LAYOUT: IRowSection[] = PARAM_COLUMNS.map(column => ({
  element: () => null,
  span: column.span ?? 1,
  width: column.width,
}));

export const paramRowSections = (
  row: INetworkParamRow | string,
): IRowSection[] => {
  // The shared table also calls this with the header string to read widths.
  if (typeof row !== 'object' || row === null) return COLUMN_LAYOUT;

  const cells: Record<ParamColumnKey, IRowSection['element']> = {
    number: () => <NumericCell>#{row.number}</NumericCell>,
    parameter: () => <ParameterNameText>{row.parameter}</ParameterNameText>,
    currentValue: () => (
      <AmountPrimary>
        <NumericCell>{row.currentValue}</NumericCell>
      </AmountPrimary>
    ),
    action: () => (
      <ProposeChangeButton number={row.number} name={row.parameter} />
    ),
  };

  return PARAM_COLUMNS.map(column => ({
    element: cells[column.key],
    span: column.span ?? 1,
    width: column.width,
  }));
};
