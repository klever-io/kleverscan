import {
  IOpenListings,
  OPEN_LISTINGS_QUERY_KEY,
  openListingsCall,
} from '@/services/requests/marketplace';
import { useQuery } from '@tanstack/react-query';

const settled = (data: IOpenListings | undefined): boolean =>
  data !== undefined && !data.retryable;

const OPEN_LISTINGS_STALE_TIME = 15 * 60_000;
const OPEN_LISTINGS_RETRY_INTERVAL = 30_000;

// Only the observer with `poll` set refetches on the interval; the others
// share its query and update when it lands.
// No react-query retry: api.get already retries (3 tries by default). A failed
// request or a tally with a failed page is asked again; one cut off by the
// page cap is not, because asking again cannot complete it.
export const useOpenListings = ({ poll = false }: { poll?: boolean } = {}): {
  data: IOpenListings | undefined;
  pending: boolean;
  failed: boolean;
} => {
  const { data, isPending, isError } = useQuery({
    queryKey: OPEN_LISTINGS_QUERY_KEY,
    queryFn: openListingsCall,
    retry: false,
    gcTime: OPEN_LISTINGS_STALE_TIME,
    staleTime: query =>
      settled(query.state.data) ? OPEN_LISTINGS_STALE_TIME : 0,
    refetchInterval: query =>
      poll && !settled(query.state.data) ? OPEN_LISTINGS_RETRY_INTERVAL : false,
  });
  return { data, pending: isPending, failed: isError };
};
