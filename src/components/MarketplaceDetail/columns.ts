export type OrderColumnKey =
  | 'nft'
  | 'type'
  | 'seller'
  | 'ends'
  | 'status'
  | 'price'
  | 'action';

export interface IOrderColumn {
  key: OrderColumnKey;
  /** English literal, and the fallback the heading hook translates against. */
  header: string;
  i18nKey: string;
  width?: number;
  span?: number;
  rightAligned?: boolean;
}

export const ORDER_COLUMNS: IOrderColumn[] = [
  {
    key: 'nft',
    header: 'NFT',
    i18nKey: 'marketPlaces:Orders.Table.Nft',
  },
  {
    key: 'type',
    header: 'Type',
    i18nKey: 'marketPlaces:Orders.Table.Type',
  },
  {
    key: 'seller',
    header: 'Seller',
    i18nKey: 'marketPlaces:Orders.Table.Seller',
  },
  {
    key: 'ends',
    header: 'Ends',
    i18nKey: 'marketPlaces:Orders.Table.Ends',
  },
  {
    key: 'status',
    header: 'Status',
    i18nKey: 'marketPlaces:Orders.Table.Status',
  },
  {
    key: 'price',
    header: 'Price',
    i18nKey: 'marketPlaces:Orders.Table.Price',
    rightAligned: true,
  },
  {
    key: 'action',
    header: '',
    i18nKey: 'marketPlaces:Orders.Table.Action',
    rightAligned: true,
  },
];

export const RIGHT_ALIGNED_COLUMNS = ORDER_COLUMNS.reduce<number[]>(
  (indexes, column, index) =>
    column.rightAligned ? [...indexes, index] : indexes,
  [],
);
