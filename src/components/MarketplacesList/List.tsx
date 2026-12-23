import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import Table, { ITable } from '@/components/Table';
import { marketplacesListCall } from '@/services/requests/marketplace';
import { IMarketplace } from '@/types/marketplaces';
import React from 'react';
import { MARKETPLACE_COLUMNS, RIGHT_ALIGNED_COLUMNS } from './columns';
import MarketplacesMobileCard from './MobileCard';
import MarketplacesMobileCardSkeleton from './MobileCardSkeleton';
import { marketplaceRowSections } from './rows';
import { MARKETPLACES_ROW_MIN_WIDTH, MarketplacesTableWrapper } from './styles';

const SKELETON_WIDTHS = ['60%', '72%', '75%', '65%', '35%', '25%'];

const MarketplacesList: React.FC = () => {
  const header = useColumnHeaders(MARKETPLACE_COLUMNS);

  const tableProps: ITable = {
    type: 'marketplaces',
    header,
    rowSections: (marketplace: IMarketplace | string) =>
      marketplaceRowSections(marketplace),
    dataName: 'marketplaces',
    request: (page, limit) => marketplacesListCall(page, limit),
    MobileCard: MarketplacesMobileCard,
    MobileCardSkeleton: MarketplacesMobileCardSkeleton,
    singleLineSkeleton: true,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
    skeletonWidths: SKELETON_WIDTHS,
    cardBreakpoint: MARKETPLACES_ROW_MIN_WIDTH,
  };

  return (
    <MarketplacesTableWrapper>
      <Table {...tableProps} />
    </MarketplacesTableWrapper>
  );
};

export default MarketplacesList;
