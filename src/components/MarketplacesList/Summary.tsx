import {
  Tile,
  TileLabel,
  TileSub,
  TileValue,
  TilesGrid,
} from '@/components/DataList/styles';
import { marketplacesCountCall } from '@/services/requests/marketplace';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useSummaryLabels } from './summaryLabels';
import MarketplacesSummaryLoadingCard from './LoadingCard';
import { MarketplacesSummaryCard } from './styles';
import { formatFigure } from './summaryFigures';
import { useOpenListings } from './useOpenListings';

const FIGURE_STALE_TIME = 15 * 60_000;
const FIGURE_RETRY_INTERVAL = 30_000;

// A failed figure resolves to null instead of throwing, so the card never
// leaves its loading shape for an error shape.
const figure = (call: () => Promise<number | undefined>) => async () => {
  try {
    return (await call()) ?? null;
  } catch {
    return null;
  }
};

const MarketplacesSummary: React.FC = () => {
  const labels = useSummaryLabels();

  const total = useQuery({
    queryKey: ['marketplacesSummary', 'total'],
    queryFn: figure(marketplacesCountCall),
    gcTime: FIGURE_STALE_TIME,
    staleTime: query => (query.state.data == null ? 0 : FIGURE_STALE_TIME),
    refetchInterval: query =>
      query.state.data == null ? FIGURE_RETRY_INTERVAL : false,
  });
  const listings = useOpenListings({ poll: true });

  if (total.isLoading || listings.pending) {
    return <MarketplacesSummaryLoadingCard />;
  }

  return (
    <MarketplacesSummaryCard
      aria-label={labels.aria}
      data-testid="marketplaces-summary"
    >
      <TilesGrid>
        <Tile>
          <TileLabel>{labels.marketplaces}</TileLabel>
          <TileValue>{formatFigure(total.data)}</TileValue>
          <TileSub>{labels.marketplacesSub}</TileSub>
        </Tile>
        <Tile>
          <TileLabel>{labels.activeListings}</TileLabel>
          <TileValue>{formatFigure(listings.data?.total)}</TileValue>
          <TileSub>{labels.activeListingsSub}</TileSub>
        </Tile>
      </TilesGrid>
    </MarketplacesSummaryCard>
  );
};

export default MarketplacesSummary;
