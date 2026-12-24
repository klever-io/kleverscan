import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import {
  Tile,
  TileLabel,
  TileSub,
  TileValue,
  TilesGrid,
} from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import React from 'react';
import { MarketplacesSummaryCard } from './styles';
import { useSummaryLabels } from './summaryLabels';

const MarketplacesSummaryLoadingCard: React.FC = () => {
  const labels = useSummaryLabels();
  const tiles = [
    [labels.marketplaces, labels.marketplacesSub],
    [labels.activeListings, labels.activeListingsSub],
  ];

  return (
    <MarketplacesSummaryCard aria-busy="true" aria-label={labels.aria}>
      <TilesGrid>
        {tiles.map(([label, sub]) => (
          <Tile key={label}>
            <TileLabel>{label}</TileLabel>
            <TileValue>
              <Skeleton
                width="3rem"
                height="1em"
                containerCustomStyles={SKELETON_INLINE}
              />
              {HOLD_LINE}
            </TileValue>
            <TileSub>{sub}</TileSub>
          </Tile>
        ))}
      </TilesGrid>
    </MarketplacesSummaryCard>
  );
};

export default MarketplacesSummaryLoadingCard;
