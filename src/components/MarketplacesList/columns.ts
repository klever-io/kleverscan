export type MarketplaceColumnKey =
  | 'marketplace'
  | 'id'
  | 'owner'
  | 'referral'
  | 'referralFee'
  | 'activeListings';

export interface IMarketplaceColumn {
  key: MarketplaceColumnKey;
  /** English literal, and the fallback the heading hook translates against. */
  header: string;
  i18nKey: string;
  /** Fixed cell width; the marketplace column takes what is left. */
  width?: number;
  span?: number;
  rightAligned?: boolean;
}

export const MARKETPLACE_COLUMNS: IMarketplaceColumn[] = [
  {
    key: 'marketplace',
    header: 'Marketplace',
    i18nKey: 'marketPlaces:Table.Marketplace',
  },
  {
    key: 'id',
    header: 'ID',
    i18nKey: 'marketPlaces:Table.Id',
    width: 190,
  },
  {
    key: 'owner',
    header: 'Owner',
    i18nKey: 'marketPlaces:Table.Owner',
    width: 160,
  },
  {
    key: 'referral',
    header: 'Referral',
    i18nKey: 'marketPlaces:Table.Referral',
    width: 220,
  },
  {
    key: 'referralFee',
    header: 'Referral fee',
    i18nKey: 'marketPlaces:Table.ReferralFee',
    width: 110,
    rightAligned: true,
  },
  {
    key: 'activeListings',
    header: 'Active listings',
    i18nKey: 'marketPlaces:Table.ActiveListings',
    width: 130,
    rightAligned: true,
  },
];

export const RIGHT_ALIGNED_COLUMNS = MARKETPLACE_COLUMNS.reduce<number[]>(
  (indexes, column, index) =>
    column.rightAligned ? [...indexes, index] : indexes,
  [],
);
