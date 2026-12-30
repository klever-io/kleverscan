import { NUMBER_LOCALE } from '@/components/DataList/format';
import type { IOpenListings } from '@/services/requests/marketplace';
import { EMPTY_MARKER } from './format';

export const formatFigure = (value?: number | null): string =>
  typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString(NUMBER_LOCALE)
    : EMPTY_MARKER;

export const listingsFor = (
  openListings: IOpenListings | undefined,
  marketplaceId: string,
): number | undefined => {
  if (!openListings?.complete) return undefined;
  return Object.prototype.hasOwnProperty.call(
    openListings.byMarketplace,
    marketplaceId,
  )
    ? openListings.byMarketplace[marketplaceId]
    : 0;
};

export const listingsFigureFor = (
  openListings: IOpenListings | undefined,
  marketplaceId: string,
): { count: number; atLeast: boolean } | undefined => {
  if (!openListings || (!openListings.complete && !openListings.lowerBound)) {
    return undefined;
  }
  const { byMarketplace } = openListings;
  return {
    count: Object.prototype.hasOwnProperty.call(byMarketplace, marketplaceId)
      ? byMarketplace[marketplaceId]
      : 0,
    atLeast: !openListings.complete,
  };
};
