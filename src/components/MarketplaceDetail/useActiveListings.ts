import {
  activeListingsCountCall,
  activeListingsQueryKey,
  IOpenListings,
  OPEN_LISTINGS_QUERY_KEY,
} from '@/services/requests/marketplace';
import { useQuery, useQueryClient } from '@tanstack/react-query';

export const ACTIVE_LISTINGS_STALE_TIME = 5 * 60_000;
const ACTIVE_LISTINGS_RETRY_INTERVAL = 30_000;

export const useActiveListings = (
  marketplaceId: string,
): { count: number | undefined; pending: boolean } => {
  const client = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey: activeListingsQueryKey(marketplaceId),
    // React Query rejects an undefined result, so "no answer" travels as null.
    queryFn: async () => {
      const tally = client.getQueryData<IOpenListings>(OPEN_LISTINGS_QUERY_KEY);
      if (tally?.complete) {
        return Object.prototype.hasOwnProperty.call(
          tally.byMarketplace,
          marketplaceId,
        )
          ? tally.byMarketplace[marketplaceId]
          : 0;
      }
      return (await activeListingsCountCall(marketplaceId)) ?? null;
    },
    enabled: Boolean(marketplaceId),
    // A null answer is a failure filed as a success: never fresh, asked again.
    staleTime: query =>
      query.state.data == null ? 0 : ACTIVE_LISTINGS_STALE_TIME,
    refetchInterval: query =>
      query.state.data == null ? ACTIVE_LISTINGS_RETRY_INTERVAL : false,
    retry: false,
    retryOnMount: false,
  });

  return {
    count: data ?? undefined,
    pending: Boolean(marketplaceId) && isPending,
  };
};
