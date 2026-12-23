export type ItoColumnKey =
  | 'asset'
  | 'type'
  | 'price'
  | 'sold'
  | 'availability'
  | 'action';

export interface IItoColumn {
  key: ItoColumnKey;
  /** English literal, and the fallback the heading hook translates against. */
  header: string;
  i18nKey: string;
  /** Share of the row, in percent; the skin pins the columns to these. */
  share: number;
  rightAligned?: boolean;
}

/** Viewport width from which the list is a table, else cards. Below the shared 1240px: the widest values still fit at 1100 (measured). */
export const ITO_ROW_MIN_WIDTH = 1100;

export const ITO_COLUMNS: IItoColumn[] = [
  { key: 'asset', header: 'Asset', i18nKey: 'itos:Table.Asset', share: 25 },
  { key: 'type', header: 'Type', i18nKey: 'itos:Table.Type', share: 9 },
  {
    key: 'price',
    header: 'Price from',
    i18nKey: 'itos:Table.PriceFrom',
    share: 14,
    rightAligned: true,
  },
  { key: 'sold', header: 'Sold', i18nKey: 'itos:Table.Sold', share: 27 },
  {
    key: 'availability',
    header: 'Availability',
    i18nKey: 'itos:Table.Availability',
    share: 12,
  },
  {
    key: 'action',
    header: '',
    i18nKey: 'itos:Table.Action',
    share: 13,
    rightAligned: true,
  },
];

/** Indexes the skin right-aligns, and the loading bars have to follow. */
export const RIGHT_ALIGNED_COLUMNS = ITO_COLUMNS.reduce<number[]>(
  (indexes, column, index) =>
    column.rightAligned ? [...indexes, index] : indexes,
  [],
);
