import {
  activeListingsCountCall,
  activeListingsQueryKey,
} from '@/services/requests/marketplace';
import { useQuery } from '@tanstack/react-query';

export const ACTIVE_LISTINGS_STALE_TIME = 5 * 60_000;
const ACTIVE_LISTINGS_RETRY_INTERVAL = 30_000;

export const useActiveListings = (
  marketplaceId: string,
): { count: number | undefined; pending: boolean } => {
  const { data, isPending } = useQuery({
    queryKey: activeListingsQueryKey(marketplaceId),
    // React Query rejects an undefined result, so "no answer" travels as null.
    queryFn: async () => (await activeListingsCountCall(marketplaceId)) ?? null,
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
