import { PropsWithChildren } from 'react';
import Contract, { IContract } from '@/components/Contract';
import { getType } from '@/components/Contract/utils';
import { getParsedAssetPool } from '@/services/requests/pool';
import { IAsset, IAssetPool, ICollectionList } from '@/types';
import { ContractsIndex } from '@/types/contracts';
import { setQueryAndRouter } from '@/utils';
import { parseContractDetails } from '@/utils/contractDetails';
import { pickFormKeys } from '@/utils/contractDetails/formKeys';
import { capitalizeError } from '@/utils/errorMessage';
import { BASE_TX_SIZE, KLV_PRECISION } from '@/utils/globalVariables';
import { useRouter } from 'next/router';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useMobile } from '../mobile';
import { useFees } from './fees';

export interface IQueue {
  elementId: number;
  contractName: string;
  ref: React.ReactElement;
  metadata: string;
  contractType: string;
  collection?: ICollectionList;
  royaltiesFeeAmount?: number;
  ITOAssetId?: IAsset;
  collectionAssetId?: number;
}

export interface IFeesMsgs {
  totalFeesMsg: string;
  totalKappFeesMsg: string;
  totalBandwidthFeesMsg: string;
}

export interface IEstimatedFees {
  totalFees: number;
  totalKappFees: number;
  totalBandwidthFees: number;
  kda: string;
  precision: number;
}

interface IMulticontract {
  queue: IQueue[];
  selectedId: number;
  isMultiContract: boolean;
  selectedContractType: string;
  metadata: string;
  totalKappFees: number;
  totalBandwidthFees: number;
  totalFees: number;
  showMultiContracts: boolean;
  parsedIndex: number;
  kdaFeeAsset: ICollectionList | null;
  isModal: boolean;
  kdaFeePoolIsFetching: boolean;
  addToQueue: () => void;
  setSelectedContractType: (contractType: string) => void;
  removeContractQueue: (contractIndex: number, e: any) => void;
  editContract: (index: number) => void;
  resetForms: (defaultValues?: any, contractType?: string) => void;
  setQueue: React.Dispatch<React.SetStateAction<IQueue[]>>;
  setSelectedId: React.Dispatch<React.SetStateAction<number>>;
  setIsMultiContract: React.Dispatch<React.SetStateAction<boolean>>;
  setShowMultiContracts: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedContractAndQuery: (contractType: string) => void;
  setMetadata: (metadata: string, elementId?: number) => void;
  setCollection: (collection?: ICollectionList, elementId?: number) => void;
  setSelectedRoyaltiesFees: (amount: number) => void;
  setCollectionAssetId: (id: number, elementId?: number) => void;
  setKdaFeeAsset: React.Dispatch<React.SetStateAction<ICollectionList | null>>;
  processFeesMsgs: () => IFeesMsgs;
  getEstimatedFees: () => IEstimatedFees;
  setIsModal: React.Dispatch<React.SetStateAction<boolean>>;
  clearQuery: () => void;
}

export const MultiContractContext = createContext({} as IMulticontract);

export const MulticontractProvider: React.FC<PropsWithChildren> = ({
  children,
}) => {
  const [isMultiContract, setIsMultiContract] = useState<boolean>(false);
  const [queue, setQueue] = useState<IQueue[]>([]);
  const [selectedId, setSelectedId] = useState<number>(0);
  const [showMultiContracts, setShowMultiContracts] = useState<boolean>(false);
  const [kdaFeeAsset, setKdaFeeAsset] = useState<ICollectionList | null>(null);
  const [isModal, setIsModal] = useState<boolean>(false);

  const indexRef = useRef<number>(0);
  // The newest queue, ahead of the render: a setter can run from an older
  // render (the unmount cleanup of a form) or several times in one tick.
  const liveQueue = useRef(queue);
  liveQueue.current = queue;

  // React runs the update again on its own state: it has to add up once.
  const updateQueue = (update: (items: IQueue[]) => IQueue[]) => {
    liveQueue.current = update(liveQueue.current);
    setQueue(update);
  };

  const { getKappFee, bandwidthFeeMultiplier } = useFees();
  const { isTablet } = useMobile();

  const { data: kdaFeePool, isFetching: kdaFeePoolIsFetching } = useQuery({
    queryKey: ['kdaFeePool', kdaFeeAsset],
    queryFn: () => getParsedAssetPool(kdaFeeAsset?.assetId || ''),
    enabled: !!kdaFeeAsset && kdaFeeAsset?.assetId !== 'KLV',
  });

  const baseBandwidthFee = BASE_TX_SIZE * bandwidthFeeMultiplier;

  const totalKappFees = queue.reduce((acc, curr) => {
    return acc + getKappFee(curr.contractType);
  }, 0);

  const totalBandwidthFees = queue.reduce((acc, curr) => {
    return (
      acc + curr?.metadata?.length * bandwidthFeeMultiplier + baseBandwidthFee
    );
  }, 0);

  const totalFees = totalKappFees + totalBandwidthFees;

  const getFeesInKDA = (fee: number, kdaFeePool: IAssetPool): number => {
    const KDAPrecision = kdaFeeAsset?.precision || 0;
    const feesWithRatio = (fee * kdaFeePool.fRatioKDA) / kdaFeePool.fRatioKLV;
    const feesWithoutKLVPrecision = feesWithRatio * 10 ** KLV_PRECISION;
    const feesWithKDAPrecision = feesWithoutKLVPrecision / 10 ** KDAPrecision;
    return feesWithKDAPrecision;
  };

  const getEstimatedFees = (): IEstimatedFees => {
    if (kdaFeeAsset && kdaFeePool) {
      return {
        totalFees: getFeesInKDA(totalFees, kdaFeePool),
        totalKappFees: getFeesInKDA(totalKappFees, kdaFeePool),
        totalBandwidthFees: getFeesInKDA(totalBandwidthFees, kdaFeePool),
        kda: kdaFeePool.kda,
        precision: kdaFeeAsset?.precision || 0,
      };
    } else {
      return {
        totalFees,
        totalKappFees,
        totalBandwidthFees,
        kda: 'KLV',
        precision: KLV_PRECISION,
      };
    }
  };

  const processFeesMsgs = (): IFeesMsgs => {
    const estimatedFees = getEstimatedFees();
    const { totalFees, totalKappFees, totalBandwidthFees, kda, precision } =
      estimatedFees;
    return {
      totalFeesMsg: `${totalFees.toFixed(precision)} ${kda}`,
      totalKappFeesMsg: `${totalKappFees.toFixed(precision)}  ${kda}`,
      totalBandwidthFeesMsg: `${totalBandwidthFees.toFixed(precision)} ${kda}`,
    };
  };

  const router = useRouter();

  const parsedIndex = queue.findIndex(item => item.elementId === selectedId);

  const selectedContractType = queue[parsedIndex]?.contractType;

  // A removed item gets nothing. The write is in place: the form around a
  // submit reads its item back before the next render.
  const writeItem = (elementId: number, write: (item: IQueue) => void) =>
    updateQueue(items => {
      const item = items.find(entry => entry.elementId === elementId);
      if (!item) return items;

      write(item);
      return [...items];
    });

  const setSelectedContractType = (contractType: string) => {
    if (contractType === undefined) return;

    const contractName = ContractsIndex[getType(contractType)];
    writeItem(selectedId, item => {
      item.contractType = contractType;
      item.contractName = contractName;
    });
  };
  const setSelectedRoyaltiesFees = (amount: number) => {
    if (amount === undefined) return;

    writeItem(selectedId, item => {
      item.royaltiesFeeAmount = amount;
    });
  };

  const setSelectedContractAndQuery = (contract: string) => {
    if (
      (contract !== '' && router.pathname === '/') ||
      router.pathname === '/create-transaction'
    ) {
      setSelectedContractType(contract);
      const newQuery = {
        contract: contract,
      };

      setQueryAndRouter(newQuery, router);
    }
  };

  const clearQuery = () => {
    delete router.query['contractDetails'];
    if (router.pathname === '/create-transaction') {
      setQueryAndRouter({ contract: selectedContractType }, router);
    } else {
      delete router.query['contract'];
      setQueryAndRouter({ ...router.query }, router);
    }
  };

  const metadata = queue[parsedIndex]?.metadata;

  // A form that builds its own data names its item: every queue form stays
  // mounted. Any other caller gets the item selected when it rendered.
  const setMetadata = (metadata: string, elementId = selectedId) => {
    writeItem(elementId, item => {
      item.metadata = metadata;
    });
  };

  // An asset picker names the item of its own form: every queue form stays
  // mounted. Any other caller gets the selected item.
  const setCollection = (
    collection?: ICollectionList,
    elementId = selectedId,
  ) => {
    writeItem(elementId, item => {
      item.collection = collection;
    });
  };

  const setCollectionAssetId = (id: number, elementId = selectedId) => {
    if (id === undefined) return;

    writeItem(elementId, item => {
      item.collectionAssetId = id;
    });
  };

  const addToQueue = () => {
    try {
      const componentIndex = ++indexRef.current;
      const lastContract = liveQueue.current[liveQueue.current.length - 1];
      const contractPropsWithIndex = {
        elementId: componentIndex,
      };

      const newItem = {
        elementId: componentIndex,
        contractType: lastContract.contractType,
        contractName: lastContract.contractName,
        ref: <Contract {...contractPropsWithIndex} />,
        metadata: '',
      };

      updateQueue(items => [...items, newItem]);
      setSelectedId(componentIndex);
    } catch (e: any) {
      toast.error(capitalizeError(e));
    }
  };

  const editContract = (elementId: any) => {
    setSelectedId(elementId);

    if (isTablet && showMultiContracts) {
      setShowMultiContracts(false);
    }
  };

  const removeContractQueue = (contractIndex: number, e: any) => {
    e.stopPropagation();

    if (liveQueue.current.length <= 1) return;

    // The last item of a queue stays.
    updateQueue(items =>
      items.length > 1
        ? items.filter(item => item.elementId !== contractIndex)
        : items,
    );
    const newItems = liveQueue.current;
    setSelectedId(current =>
      current === contractIndex
        ? newItems[newItems.length - 1].elementId
        : current,
    );
  };

  const resetForms = (defaultValues?: any, contractType?: string) => {
    const selectedContractType =
      (router.query?.contract as string) || contractType || 'TransferContract';

    const contractTypeProps = {
      contractType: isMultiContract
        ? queue[0]?.contractType
        : selectedContractType,
      contractName: isMultiContract
        ? queue[0]?.contractName
        : ContractsIndex[getType(selectedContractType)],
    };

    // A link is outside input and keeps only the keys of its form; an
    // opener's own defaults are code, pass as they are and win over a link.
    const linkDetails = defaultValues
      ? undefined
      : router.query?.contractDetails;
    const formDefaults = linkDetails
      ? pickFormKeys(
          contractTypeProps.contractType,
          parseContractDetails(linkDetails),
        )
      : parseContractDetails(JSON.stringify(defaultValues || {}));

    // Only the page calls without arguments, and it keeps its asset. A popup
    // names its type and must not start with the asset of an earlier one.
    const previous =
      defaultValues === undefined && contractType === undefined
        ? queue[0]
        : undefined;
    const picked = previous?.collection;
    const linked = formDefaults.collection;
    // A link that names another asset wins: nothing of the picked one stays.
    const kept =
      !picked || !linked || linked === picked.value || linked === picked.assetId
        ? previous
        : undefined;

    // The picker shows the kept asset, so the form has to hold it as well,
    // in the shape a pick writes; a form without an asset field gets none.
    const keptAsset = kept?.collection?.value
      ? pickFormKeys(contractTypeProps.contractType, {
          collection: linked || kept.collection.value,
          collectionAssetId:
            formDefaults.collectionAssetId ?? kept.collectionAssetId ?? '',
        })
      : {};

    const contractPropsWithIndex: IContract = {
      elementId: 0,
      defaultValues: { ...formDefaults, ...keptAsset },
    };

    const item = {
      elementId: 0,
      ref: <Contract {...contractPropsWithIndex} />,
      metadata: '',
      collection: kept?.collection,
      royaltiesFeeAmount: kept?.royaltiesFeeAmount,
      collectionAssetId: kept?.collectionAssetId,
      ...contractTypeProps,
    };
    updateQueue(() => [item]);
    setSelectedId(0);
  };

  useEffect(() => {
    if (router.isReady) resetForms();

    if (isMultiContract) {
      setQueryAndRouter({}, router);
    }
  }, [isMultiContract, router.isReady]);

  const values = {
    queue,
    selectedId,
    isMultiContract,
    selectedContractType,
    metadata,
    totalKappFees,
    totalBandwidthFees,
    totalFees,
    showMultiContracts,
    parsedIndex,
    kdaFeeAsset,
    isModal,
    kdaFeePoolIsFetching,
    setSelectedContractType,
    addToQueue,
    editContract,
    removeContractQueue,
    resetForms,
    setQueue,
    setSelectedId,
    setIsMultiContract,
    setSelectedContractAndQuery,
    setMetadata,
    setShowMultiContracts,
    setCollection,
    setSelectedRoyaltiesFees,
    setCollectionAssetId,
    setKdaFeeAsset,
    processFeesMsgs,
    getEstimatedFees,
    setIsModal,
    clearQuery,
  };

  return (
    <MultiContractContext.Provider value={values}>
      {children}
    </MultiContractContext.Provider>
  );
};

export const useMulticontract = (): IMulticontract =>
  useContext(MultiContractContext);
