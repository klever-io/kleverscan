import api from '@/services/api';
import {
  IAssetsResponse,
  ICollection,
  ICollectionIdListResponse,
} from '@/types';
import { parseContractDetails } from '@/utils/contractDetails';
import { NextRouter } from 'next/router';

export const collectionListCall = async (
  router: NextRouter,
  walletAddress: string,
  partialId?: string,
  isSFT = false,
): Promise<ICollection[] | undefined> => {
  try {
    // Parsed out of the URL, so it is escaped before going into a route
    // segment: unescaped, a `?` or `&` in it rewrote the request's parameters.
    // The wallet address below is escaped only for consistency, it comes from
    // the extension rather than the URL and is not attacker-reachable.
    const { collection } = parseContractDetails(router?.query?.contractDetails);
    // No collection in the link: no request, as before when the parse threw.
    if (collection === undefined) return;

    const parsedCollection = encodeURIComponent(collection as string);

    if (isSFT) {
      const res: IAssetsResponse = await api.get({
        route: `assets/sft/${parsedCollection}`,
      });

      if (!res.error || res.error === '') {
        return res.data.assets as unknown as ICollection[];
      }
    }

    const res: ICollectionIdListResponse = await api.get({
      route: `address/${encodeURIComponent(
        walletAddress,
      )}/collection/${parsedCollection}`,
      query: { page: partialId ? Number(partialId) : 0 },
    });

    if (!res.error || res.error === '') {
      return res.data.collection;
    }
  } catch (error) {
    console.error(error);
  }
};
