import { AmountPrimary, NumericCell } from '@/components/DataList/styles';
import { IRowSection } from '@/types/index';
import { IMarketplace } from '@/types/marketplaces';
import React from 'react';
import {
  ActiveListingsCell,
  IdCellContent,
  MarketplaceCell,
  OwnerCell,
  ReferralCell,
} from './cells';
import { MARKETPLACE_COLUMNS, MarketplaceColumnKey } from './columns';
import { referralFee } from './format';

export const COLUMN_LAYOUT: IRowSection[] = MARKETPLACE_COLUMNS.map(column => ({
  element: () => null,
  span: column.span ?? 1,
  width: column.width,
}));

export const marketplaceRowSections = (
  marketplace: IMarketplace | string,
): IRowSection[] => {
  if (typeof marketplace !== 'object' || marketplace === null) {
    return COLUMN_LAYOUT;
  }

  const { id, name, ownerAddress, referralAddress, referralPercentage } =
    marketplace;

  const cells: Record<MarketplaceColumnKey, IRowSection['element']> = {
    marketplace: () => <MarketplaceCell id={id} name={name} />,
    id: () => <IdCellContent id={id} />,
    owner: () => <OwnerCell address={ownerAddress} />,
    referral: () => (
      <ReferralCell referral={referralAddress} owner={ownerAddress} />
    ),
    referralFee: () => (
      <AmountPrimary>
        <NumericCell>{referralFee(referralPercentage)}</NumericCell>
      </AmountPrimary>
    ),
    activeListings: () => <ActiveListingsCell marketplaceId={id} />,
  };

  return MARKETPLACE_COLUMNS.map(column => ({
    element: cells[column.key],
    span: column.span ?? 1,
    width: column.width,
  }));
};
