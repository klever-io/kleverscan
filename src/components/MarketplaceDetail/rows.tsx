import { IRowSection } from '@/types/index';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import React from 'react';
import { orderCells } from './cells';
import { ORDER_COLUMNS } from './columns';

export const COLUMN_LAYOUT: IRowSection[] = ORDER_COLUMNS.map(column => ({
  element: () => null,
  span: column.span ?? 1,
  width: column.width,
}));

export interface IOrderRowContext {
  nowSeconds: number;
}

export const orderRowSections = (
  order: IMarketplaceOrderRow | string,
  { nowSeconds }: IOrderRowContext = { nowSeconds: 0 },
): IRowSection[] => {
  if (typeof order !== 'object' || order === null) {
    return COLUMN_LAYOUT;
  }

  const cells = orderCells(order, nowSeconds);

  return ORDER_COLUMNS.map(column => ({
    element: cells[column.key] as IRowSection['element'],
    span: column.span ?? 1,
    width: column.width,
  }));
};
