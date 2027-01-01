import { sumAllRoyaltiesFees } from '@/components/Contract/MultiContract';
import {
  buildTransaction,
  getType,
  precisionParse,
} from '@/components/Contract/utils';
import api from '@/services/api';
import { IContractOption } from '@/types/contracts';
import {
  IAccount,
  IAccountResponse,
  IAssetResponse,
  IAssetsResponse,
  ICollectionList,
  INodeAccountResponse,
  Service,
} from '@/types/index';
import { cleanPayload } from '@/utils/cleanPayload';
import { mapTransactionError } from '@/utils/transactionError';
import { toastIfMultisigPending } from '@/utils/multisign/toast';
import { contractOptions as allContractOptions } from '@/utils/contracts';
import { BASE_TX_SIZE, KLV_PRECISION } from '@/utils/globalVariables';
import { gtagEvent } from '@/utils/gtag';
import { IMultisignExport } from '@/utils/multisign/export';
import { submitMultisignTx } from '@/utils/multisign/submit';
import { Transaction } from '@klever/connect';
import { useRouter } from 'next/router';
import React, {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useExtension } from '../extension';
import { accountBalances, exceedsBalance, sumCosts } from './balanceCheck';
import { broadcastOnce, MAY_HAVE_BEEN_SENT } from './broadcastError';
import { useFees } from './fees';
import { useModal } from './modals';
import { useMulticontract } from './multicontract';

export interface IFormsData {
  data: any;
  contractType: string;
  typeAssetTrigger: number | null;
  collection?: ICollectionList;
  proposalId: number | null;
  binaryOperations: string[];
  depositType: string | null;
  withdrawType: number | null;
  assetID: number;
  itoTriggerType: number | null;
  buyType: boolean;
  isNFT: boolean | undefined;
  metadata: string;
  selectedBucket: string;
}

interface IFormPayload {
  type: number;
  payload: any;
  metadata: string;
}

export interface IContractContext {
  txLoading: boolean;
  txHash: string | null;
  showPayload: React.MutableRefObject<boolean>;
  isMultisig: React.MutableRefObject<boolean>;
  downloadJSON: React.MutableRefObject<boolean>;
  signTxMultiSign: React.MutableRefObject<boolean>;
  payload: any;
  contractOptions: IContractOption[];
  kdaFee: React.MutableRefObject<ICollectionList>;
  permID: number;
  senderAccount: string;
  ignoreCheckAmount: React.MutableRefObject<boolean>;
  broadcasting: React.MutableRefObject<boolean>;
  multisignExport: IMultisignExport | null;
  setMultisignExport: React.Dispatch<
    React.SetStateAction<IMultisignExport | null>
  >;
  setTxLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setTxHash: React.Dispatch<React.SetStateAction<string | null>>;
  setContractOptions: React.Dispatch<React.SetStateAction<IContractOption[]>>;
  setPayload: React.Dispatch<React.SetStateAction<any>>;
  setSenderAccount: React.Dispatch<React.SetStateAction<string>>;
  setPermID: React.Dispatch<React.SetStateAction<number>>;
  getAssets: () => Promise<ICollectionList[]>;
  getKAssets: () => Promise<ICollectionList[] | undefined>;
  formSend: (payload?: IFormPayload[]) => Promise<void>;
  resetFormsData: () => void;
  resetSendOptions: () => void;
  handleSubmit: (
    contractValues: any,
    metadata: string,
    contractType: string,
    elementId?: number,
  ) => Promise<void>;
  submitForms: () => Promise<void>;
}

export const Contract = createContext({} as IContractContext);
export const ContractProvider: React.FC<PropsWithChildren> = ({ children }) => {
  const [txLoading, setTxLoading] = useState<boolean>(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [contractOptions, setContractOptions] =
    useState<IContractOption[]>(allContractOptions);
  const [payload, setPayload] = useState<any>({});
  const [multisignExport, setMultisignExport] =
    useState<IMultisignExport | null>(null);

  const showPayload = useRef(false);
  const isMultisig = useRef(false);
  const downloadJSON = useRef(false);
  const signTxMultiSign = useRef(false);
  const formsData = useRef<IFormPayload[]>([] as IFormPayload[]);
  // One payload per queue item, by elementId: a form that submits again
  // replaces its own.
  const collected = useRef(new Map<number, IFormPayload>());
  const sending = useRef(false);
  // Raised by every resetFormsData: a submit parsed across one stores nothing.
  const resets = useRef(0);
  // Contract type of a send outside the queue (a wizard); null for the queue.
  const outsideQueue = useRef<string | null>(null);
  // True only while submitForms submits every form of the queue.
  const broadcasting = useRef(false);
  const ignoreCheckAmount = useRef(false);
  const kdaFee = useRef<ICollectionList>({} as ICollectionList);
  // Balances of each account getAssets loaded, by address.
  const fetchedBalances = useRef(new Map<string, Map<string, number>>());
  // Last list each account loaded: a failed load answers with it, not with [].
  const loadedLists = useRef(new Map<string, ICollectionList[]>());
  const [permID, setPermID] = useState<number>(0);

  const {
    queue,
    totalFees,
    selectedContractType,
    getEstimatedFees,
    setKdaFeeAsset,
  } = useMulticontract();
  const currentQueue = useRef(queue);
  currentQueue.current = queue;
  const { getKappFee, bandwidthFeeMultiplier } = useFees();

  const { setWarningOpen, setShowPayloadOpen } = useModal();

  const { extensionInstalled, walletAddress, setOpenDrawer, wallet } =
    useExtension();

  const router = useRouter();

  const [senderAccount, setSenderAccount] = useState<string>('');

  useEffect(() => {
    if (walletAddress !== '') {
      setSenderAccount(walletAddress);
    }
  }, [walletAddress]);

  useEffect(() => {
    if (txHash && router.pathname === '/create-transaction') {
      window.scrollTo(0, 0);
    }
  }, [txHash]);

  const getKAssets = async () => {
    if (walletAddress === '') {
      return [] as ICollectionList[];
    }

    const list: ICollectionList[] = [];

    let page = 1;
    while (page !== -1) {
      const response: IAssetsResponse = await api.get({
        route: `assets/list`,
        query: {
          owner: walletAddress,
          limit: 100,
          page,
        },
      });
      if (response.error) return;

      if (response?.data?.assets?.length > 0) {
        response.data.assets.forEach(item => {
          list.push({
            ...item,
            label: item.assetId,
            value: item.assetId,
            isNFT: item.assetType === 'NonFungible',
            isFungible: item.assetType === 'Fungible',
          });
        });
      }

      page =
        (response?.pagination?.self || 0) <
        (response?.pagination?.totalPages || 0)
          ? page + 1
          : -1;
    }

    const kAssetsList = [...list];

    return kAssetsList;
  };

  const getAssets = async () => {
    let account: IAccountResponse;
    if (walletAddress === '') {
      return [] as ICollectionList[];
    }
    if (senderAccount !== '') {
      account = await api.get({
        route: `address/${senderAccount}`,
      });
    } else {
      account = await api.get({
        route: `address/${walletAddress}`,
      });
    }

    const address = senderAccount !== '' ? senderAccount : walletAddress;

    if (
      !account?.data?.account?.assets &&
      account?.data?.account?.balance === (0 || undefined)
    ) {
      return loadedLists.current.get(address) ?? ([] as ICollectionList[]);
    }

    fetchedBalances.current.set(address, accountBalances(account.data.account));

    const accountData: IAccount = account?.data?.account
      ? account.data.account
      : ({
          assets: [],
          frozenBalance: 0,
          balance: 0,
        } as unknown as IAccount);

    const { assets, frozenBalance, balance } = accountData;
    const parsedAssets: string = Array.from(
      new Set(Object.keys(assets).map(assetId => assetId.split('/')[0])),
    ).join(',');

    const list: ICollectionList[] = [];
    const assetInfo: IAssetsResponse = await api.get({
      route: `assets/list`,
      query: {
        asset: parsedAssets,
        limit: 10000,
      },
    });
    const loaded = loadedLists.current.get(address);
    if (assetInfo?.error && loaded) return loaded;

    assetInfo.data?.assets?.forEach(item => {
      const minEpochsToWithdraw = item?.staking?.minEpochsToWithdraw;

      list.push({
        ...item,
        ...assets[item.assetId],
        label: item.assetId,
        value: item.assetId,
        isNFT: assets?.[item.assetId]?.assetType === 1,
        isFungible: assets?.[item.assetId]?.assetType === 0,
        minEpochsToWithdraw: minEpochsToWithdraw ? minEpochsToWithdraw : null,
        royalties: item.royalties || undefined,
      });
    });

    if (!Object.keys(assets).includes('KLV') && balance !== 0) {
      const assetInfo: IAssetResponse = await api.get({
        route: `assets/KLV`,
      });

      const minEpochsToWithdraw =
        assetInfo.data?.asset?.staking?.minEpochsToWithdraw;

      const royalties = assetInfo.data?.asset?.royalties;

      list.push({
        assetId: 'KLV',
        label: 'KLV',
        value: 'KLV',
        assetType: 'Fungible',
        precision: KLV_PRECISION,
        isNFT: false,
        isFungible: true,
        minEpochsToWithdraw: minEpochsToWithdraw ? minEpochsToWithdraw : null,
        balance,
        frozenBalance,
        royalties: royalties || undefined,
      });
    }
    list.sort((a, b) => (a.label > b.label ? 1 : -1));

    const KLV = list.splice(
      list.indexOf(list.find(item => item.label === 'KLV') as ICollectionList),
      1,
    );

    const KFI = list.splice(
      list.indexOf(list.find(item => item.label === 'KFI') as ICollectionList),
      1,
    );

    const assetsList = [...KLV, ...KFI, ...list];
    loadedLists.current.set(address, assetsList);
    return assetsList || ([] as ICollectionList[]);
  };

  const parseKda = (contractValues: any, contractType: string) => {
    const parsedValues = { ...contractValues };
    if (parsedValues.collection) {
      parsedValues['kda'] = parsedValues.collection;
      delete parsedValues.collection;
    }
    if (parsedValues.collectionAssetId) {
      if (!parsedValues.kda) {
        throw new Error('Select a collection before entering an asset ID');
      }
      parsedValues['kda'] += `/${parsedValues.collectionAssetId}`;
    }
    if ('collectionAssetId' in parsedValues) {
      delete parsedValues.collectionAssetId;
    }

    if (
      contractType === 'AssetTriggerContract' ||
      contractType === 'SellContract'
    ) {
      parsedValues['assetId'] = parsedValues['kda'];

      delete parsedValues.kda;
    }
    return parsedValues;
  };

  const checkExtensionInstalled = () => {
    return extensionInstalled;
  };

  const checkExtensionLoggedIn = () => {
    return walletAddress !== '';
  };

  const submitForms = async () => {
    if (!checkExtensionInstalled()) {
      setOpenDrawer(true);
      return;
    }

    if (!checkExtensionLoggedIn()) {
      toast.error(
        'Wallet not connected. Please connect your wallet and refresh the page. The transaction data will not be lost.',
      );
      return;
    }

    if (refusedWhileSending()) return;

    // A form that failed on an earlier attempt left the others' payloads behind.
    formsData.current = [];
    collected.current.clear();
    const allForms = document.querySelectorAll('form');
    broadcasting.current = true;
    try {
      allForms.forEach((form: HTMLFormElement) => {
        form.requestSubmit();
      });
    } finally {
      broadcasting.current = false;
    }
  };

  const { data: assetsList, refetch: refetchAssetsList } = useQuery({
    queryKey: ['assetsList'],
    queryFn: getAssets,
    initialData: [],
    enabled: !!walletAddress,
  });

  useEffect(() => {
    refetchAssetsList();
  }, [senderAccount]);

  const amountAndFeesGreaterThanBalance = async (
    formPayloads: IFormPayload[],
  ): Promise<boolean> => {
    const sender = senderAccount !== '' ? senderAccount : walletAddress;
    // With another fee asset selected the fee does not come out of KLV.
    const feeAsset = kdaFee.current?.value;
    const feeInKlv = !feeAsset || feeAsset === 'KLV';
    const sentType = outsideQueue.current;
    // A wizard pays for its own contract, by the formula of a queue item, and
    // owes nothing for what the queue holds. An unknown fee (NaN) counts as 0.
    const feeKlv =
      sentType === null
        ? totalFees
        : formPayloads.reduce(
            (acc, item) =>
              acc +
              getKappFee(sentType) +
              (item.metadata?.length ?? 0) * bandwidthFeeMultiplier +
              BASE_TX_SIZE * bandwidthFeeMultiplier,
            0,
          );
    // Until the pool of the fee asset is loaded the estimate is still in KLV,
    // and only the queue has one: a wizard's fee in that asset is left out.
    const estimated = feeInKlv || sentType !== null ? null : getEstimatedFees();
    const costs = sumCosts(
      formPayloads,
      feeInKlv ? feeKlv : 0,
      sentType === null ? sumAllRoyaltiesFees(queue) : {},
      estimated && estimated.kda === feeAsset
        ? {
            assetId: feeAsset,
            amount: estimated.totalFees,
            precision: estimated.precision,
          }
        : undefined,
    );
    const exceeds = (
      listed: ICollectionList[] | undefined,
      fetched: Map<string, number> | null,
    ): boolean => {
      if (exceedsBalance(costs, listed, fetched)) return true;
      // A Vote spends frozen KFI, held in buckets. Each one is judged on its
      // own: whether one frozen amount may back several votes is not known.
      const frozen = listed
        ?.find(item => item.assetId === 'KFI')
        ?.buckets?.reduce((acc, current) => acc + current.balance, 0);
      return formPayloads.some(
        item => item.type === 14 && (frozen || 0) < item.payload?.amount,
      );
    };

    const known = fetchedBalances.current.get(sender) ?? null;
    if (!exceeds(assetsList, known)) return true;

    // The balances may be older than the wallet: look once more, then decide.
    setTxLoading(true);
    const refetched = await refetchAssetsList().catch(() => null);
    // The form that asked is gone (its popup closed during the refetch):
    // nothing is sent for it, whatever the balance turned out to be.
    if (formsData.current !== formPayloads) {
      setTxLoading(false);
      return false;
    }

    const fresh = fetchedBalances.current.get(sender);
    const reloaded = !!fresh && fresh !== known;
    // A refetch that did not load the account leaves it to what was fetched
    // before; a list alone may be another account's and proves nothing.
    if (!reloaded && !known) return true;
    if (reloaded && !exceeds(refetched?.data, fresh)) return true;

    // A wizard has no warning dialog on its page: say it, keep nothing armed.
    if (sentType !== null) {
      resetFormsData();
      toast.error(
        'You do not have enough balance for this transaction and its fee.',
      );
      return false;
    }

    setWarningOpen(true);
    setTxLoading(false);
    return false;
  };

  const sendForms = async (payload?: IFormPayload[]) => {
    // An edited payload replaces the collected one, also for "Continue anyway".
    if (payload) formsData.current = payload;
    const formPayloads = formsData.current;

    if (
      !ignoreCheckAmount.current &&
      !(await amountAndFeesGreaterThanBalance(formPayloads))
    ) {
      return;
    }

    if (!wallet) {
      toast.error('Wallet not connected. Please connect your wallet.');
      setTxLoading(false);
      return;
    }

    setTxLoading(true);
    try {
      const parsedDataArray: string[] = [];
      const parsedPayloads = formPayloads.map(formPayload => {
        const { type, payload, metadata } = formPayload;
        const parsedData = Buffer.from(metadata, 'utf-8').toString('base64');
        parsedDataArray.push(parsedData);
        return {
          type,
          payload,
        };
      });
      let nonce;
      if (senderAccount !== walletAddress) {
        const senderData: INodeAccountResponse = await api.get({
          route: `address/${senderAccount}`,
          service: Service.NODE,
        });
        // Without it the build would fall back to the wallet's own nonce.
        if (senderData.error || !senderData.data?.account) {
          throw new Error('Could not load the nonce of the sender account');
        }
        nonce = senderData.data.account.Nonce || 0;
      }

      const unsignedTx = await buildTransaction(
        parsedPayloads,
        parsedDataArray,
        {
          kdaFee: kdaFee.current.value,
          permID: permID,
          nonce,
          sender: senderAccount ?? null,
        },
      );

      // The form that asked is gone (closed while this was prepared): the
      // wallet is asked for nothing.
      if (formsData.current !== formPayloads) return;

      if (isMultisig.current) {
        const senderAddress =
          senderAccount !== walletAddress ? senderAccount : walletAddress;
        const result = await submitMultisignTx({
          wallet,
          unsignedTx,
          address: senderAddress,
          downloadJSON: downloadJSON.current,
          signTx: signTxMultiSign.current,
        });

        if (!result.ok) {
          toast.error(result.message);
          return;
        }

        setTxLoading(false);
        if (result.exportFile) {
          setMultisignExport(result.exportFile);
        } else {
          toast.success(result.message);
        }
      } else {
        const signedTx = await wallet.signTransaction(
          Transaction.fromTransaction(unsignedTx.result as any),
        );
        const txHashes = await broadcastOnce(
          () => wallet.broadcastTransactions([signedTx]),
          unsignedTx.txHash,
        );
        if (!txHashes) {
          toast.error(MAY_HAVE_BEEN_SENT);
          return;
        }
        setTxHash(txHashes[0]);
        toast.success('Transaction broadcast successfully');
        gtagEvent('send_transaction', {
          event_category: 'transaction',
          event_label: 'send_transaction',
          hash: txHashes[0],
          sender: senderAccount,
          transaction_type: selectedContractType,
        });
      }
    } catch (e) {
      if (toastIfMultisigPending(e)) return;
      console.warn(`%c ${e}`, 'color: red');

      toast.error(
        mapTransactionError(
          e,
          kdaFee.current?.precision,
          kdaFee.current?.value,
        ),
      );
    } finally {
      resetFormsData();
    }
  };

  const resetFormsData = () => {
    resets.current += 1;
    ignoreCheckAmount.current = false;
    formsData.current = [];
    collected.current.clear();
    setTxLoading(false);
  };

  // What Advanced options set for one form: the next form does not show it,
  // so a popup, a wizard and the page each start without it.
  const resetSendOptions = () => {
    setSenderAccount(walletAddress);
    setPermID(0);
    kdaFee.current = {} as ICollectionList;
    setKdaFeeAsset(null);
    showPayload.current = false;
    isMultisig.current = false;
    downloadJSON.current = false;
    signTxMultiSign.current = false;
  };

  const onPage = router.pathname === '/create-transaction';
  const wasOnPage = useRef(onPage);
  useEffect(() => {
    if (wasOnPage.current === onPage) return;
    wasOnPage.current = onPage;
    if (onPage) {
      resetSendOptions();
      return;
    }
    // A warning left open on the page would show over the next form, and
    // "Continue anyway" would send what the page had collected.
    setWarningOpen(false);
    setShowPayloadOpen(false);
    resetFormsData();
  }, [onPage]);

  // A send in flight owns what was collected: a new submit changes nothing.
  const refusedWhileSending = () => {
    if (!sending.current) return false;
    toast.error('A transaction is still waiting in your wallet');
    return true;
  };

  // Enter in a field can submit the form again while the wallet still signs.
  const formSend = async (payload?: IFormPayload[]) => {
    if (sending.current) return;
    sending.current = true;
    try {
      await sendForms(payload);
    } finally {
      sending.current = false;
    }
  };

  const handleSubmit = async (
    contractValues: any,
    metadata: string,
    contractType: string,
    elementId?: number,
  ) => {
    if (refusedWhileSending()) return;
    const resetsAtStart = resets.current;
    setTxLoading(true);

    let payload;
    try {
      // Cleaned before the scaling, which turns an empty number into 0, and
      // after it, which turns a key that is not there into NaN.
      payload = cleanPayload(
        JSON.parse(JSON.stringify(parseKda(contractValues, contractType))),
      );

      await precisionParse(payload, contractType);
      payload = cleanPayload(payload);
    } catch (e) {
      toast.error(
        mapTransactionError(
          e,
          kdaFee.current?.precision,
          kdaFee.current?.value,
        ),
      );
      setTxLoading(false);
      return;
    }

    const formPayload: IFormPayload = {
      type: getType(contractType),
      payload,
      metadata,
    };

    // A send that started while this one was parsed keeps the overlay.
    if (refusedWhileSending()) return;
    // Its form closed, or another send of it ended, while this one was parsed.
    if (resets.current !== resetsAtStart) return;

    if (elementId === undefined) {
      // A wizard sends its one contract outside the queue.
      formsData.current = [formPayload];
      outsideQueue.current = contractType;
    } else {
      outsideQueue.current = null;
      collected.current.set(elementId, formPayload);
      const ids = currentQueue.current.map(item => item.elementId);
      // Nothing is shown or sent until every item of the queue has delivered.
      if (!ids.length || !ids.every(id => collected.current.has(id))) {
        setTxLoading(false);
        return;
      }
      formsData.current = ids.map(
        id => collected.current.get(id) as IFormPayload,
      );
    }

    if (showPayload.current) {
      setShowPayloadOpen(true);
      setPayload(formsData.current);
      setTxLoading(false);
    } else {
      formSend();
    }
  };

  const values: IContractContext = {
    txLoading,
    setTxLoading,
    txHash,
    setTxHash,
    getAssets,
    getKAssets,
    showPayload,
    isMultisig,
    downloadJSON,
    signTxMultiSign,
    contractOptions,
    setContractOptions,
    formSend,
    handleSubmit,
    payload,
    setPayload,
    resetFormsData,
    resetSendOptions,
    submitForms,
    kdaFee,
    permID,
    setPermID,
    senderAccount,
    setSenderAccount,
    ignoreCheckAmount,
    broadcasting,
    multisignExport,
    setMultisignExport,
  };
  return <Contract.Provider value={values}>{children}</Contract.Provider>;
};
export const useContract = (): IContractContext => useContext(Contract);
