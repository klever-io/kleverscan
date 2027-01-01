import Select from '@/components/Contract/Select';
import {
  AssetIDInput,
  BalanceLabel,
  FieldLabel,
  SelectContainer,
  SelectContent,
} from '@/components/Contract/styles';
import { getAssetsList, showAssetIdInput } from '@/components/Contract/utils';
import {
  DropdownCustomLabel,
  ErrorMessage,
  RequiredSpan,
} from '@/components/TransactionForms/FormInput/styles';
import { useContract } from '@/contexts/contract';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { ReloadWrapper } from '@/contexts/contract/styles';
import { useExtension } from '@/contexts/extension';
import { collectionListCall } from '@/services/requests/collection';
import { ICollection, ICollectionList, IDropdownItem } from '@/types';
import { setQueryAndRouter } from '@/utils';
import { parseContractDetails } from '@/utils/contractDetails';
import { collectionFromUrl } from '@/utils/contractDetails/urlCollection';
import { toLocaleFixed } from '@/utils/formatFunctions';
import { useDebounce } from '@/utils/hooks';
import { setQuery } from '@/utils/hooks/contract';
import { useRouter } from 'next/router';
import {
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FieldError, useFormContext } from 'react-hook-form';
import { FormElementIdContext } from './formElement';
import { useCollectionField } from './useCollectionField';
import { IoReloadSharp } from 'react-icons/io5';
import { useQuery } from '@tanstack/react-query';

const collectionContracts = [
  'ConfigITOContract',
  'ITOTriggerContract',
  'WithdrawContract',
];

const assetKinds = ['Fungible', 'NonFungible', 'SemiFungible'];

interface IKDASelect {
  assetTriggerType?: number | null;
  withdrawType?: number | null;
  validateFields?: string[];
  required?: boolean;
}

export const OWNED_ASSETS_NOT_LOADED =
  'The assets of this account could not be loaded again. Reload the list, then send.';

export const KDASelect: React.FC<PropsWithChildren<IKDASelect>> = props => {
  const { required } = props;
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const kAssetContracts = useMemo(() => {
    const baseContracts = [
      'AssetTriggerContract',
      'ConfigITOContract',
      'ITOTriggerContract',
      'DepositContract',
    ];
    if (
      props?.withdrawType === 1 &&
      !baseContracts.includes('WithdrawContract')
    ) {
      return [...baseContracts, 'WithdrawContract'];
    } else if (props?.withdrawType === 0) {
      return baseContracts.filter(contract => contract !== 'WithdrawContract');
    }
    return baseContracts;
  }, [props?.withdrawType]);

  const { getAssets, getKAssets, senderAccount } = useContract();
  const { walletAddress } = useExtension();

  const {
    selectedContractType,
    queue,
    setCollection,
    setCollectionAssetId,
    parsedIndex,
    selectedId,
    isMultiContract,
  } = useMulticontract();

  // Every queue form stays mounted: the picker works on the item of its own
  // form, and only the visible form reads or writes the link.
  const formElementId = useContext(FormElementIdContext);
  const ownItem =
    formElementId === undefined
      ? queue[parsedIndex]
      : queue.find(item => item.elementId === formElementId);
  const isVisibleForm =
    formElementId === undefined || formElementId === selectedId;
  const contractType = ownItem?.contractType ?? selectedContractType;

  const {
    register,
    setValue,
    formState: { errors: formErrors },
    getValues,
    trigger,
    watch,
  } = useFormContext<any>();

  const errors = formErrors as any;

  const watchCollectionAssetId = watch('collectionAssetId');
  const watchCollection = watch('collection');

  const collectionAssetId = ownItem?.collectionAssetId;

  const assetTriggerType =
    props?.assetTriggerType !== undefined ? props?.assetTriggerType : null;
  const withdrawType =
    props?.withdrawType !== undefined ? props?.withdrawType : null;
  const validateFields = props?.validateFields || [];

  const selectedCollection = ownItem?.collection;
  const forRoyalties =
    contractType === 'AssetTriggerContract' && assetTriggerType === 14;

  const {
    data: accountAssetsList,
    refetch: refetchAssetsList,
    isFetching: assetsFetching,
  } = useQuery({
    queryKey: ['assetsList'],
    queryFn: getAssets,
    initialData: [],
    enabled: walletAddress !== '',
  });

  const {
    data: kAssetsList,
    refetch: refetchKAssetsList,
    isFetching: kAssetsFetching,
    isError: kAssetsFailed,
  } = useQuery({
    queryKey: ['kAssetsList'],
    queryFn: getKAssets,
    initialData: [],
    enabled: walletAddress !== '',
  });

  const [options, setOptions] = useState<IDropdownItem[]>([]);

  const usesOwnedAssets =
    kAssetContracts.includes(contractType) && assetTriggerType !== 1;

  const assetsList = useMemo(() => {
    return usesOwnedAssets ? kAssetsList || [] : accountAssetsList || [];
  }, [accountAssetsList, kAssetsList, contractType, assetTriggerType]);

  useEffect(() => {
    setOptions(
      getAssetsList(
        assetsList,
        contractType,
        assetTriggerType,
        withdrawType,
        walletAddress,
      ),
    );
  }, [
    walletAddress,
    accountAssetsList,
    kAssetsList,
    assetTriggerType,
    withdrawType,
  ]);

  useEffect(() => {
    if (!kAssetsFetching && !assetsFetching && loading) {
      setLoading(false);
    } else if (!loading) {
      setLoading(true);
    }
  }, [assetsFetching, kAssetsFetching]);

  const setCollectionValue = (value?: ICollectionList) => {
    setCollection(value?.value ? value : undefined, formElementId);
    setValue('collection', value?.value || '');
    setValue('collectionAssetId', '');

    // Form and link change in one step: a wait in between let a keystroke
    // rebuild the link from a form that did not hold the asset yet.
    if (
      isVisibleForm &&
      !isMultiContract &&
      router.pathname !== '/' &&
      router.isReady
    ) {
      const { collectionAssetId: urlAssetId, ...details } =
        parseContractDetails(router.query.contractDetails);
      if (value?.value) details.collection = value.value;

      if (value?.value || urlAssetId) {
        setQueryAndRouter(
          { ...router.query, contractDetails: JSON.stringify(details) },
          router,
        );
      }
    }

    validateFields.forEach(field => {
      const value = getValues(field);
      if (value) {
        trigger(field);
      }
    });
    trigger('collection');
  };

  // Initialize collection from form's default values, also when the item
  // lost it: a popup reopened by the same button keeps its form, not its item.
  useEffect(() => {
    if (watchCollection && assetsList.length > 0) {
      const matchedAsset = assetsList.find(
        (asset: ICollectionList) =>
          asset.value === watchCollection || asset.assetId === watchCollection,
      );
      if (!matchedAsset) return;
      if (matchedAsset.value !== selectedCollection?.value) {
        setCollection(matchedAsset, formElementId);
        return;
      }
      // A reload with other royalties: the held asset takes those, and
      // nothing else of it changes under the form.
      if (
        JSON.stringify(matchedAsset.royalties) !==
        JSON.stringify(selectedCollection.royalties)
      ) {
        setCollection(
          { ...selectedCollection, royalties: matchedAsset.royalties },
          formElementId,
        );
      }
    }
  }, [assetsList, watchCollection, selectedCollection?.value]);

  const refetch = () => {
    refetchAssetsList();
    refetchKAssetsList();
  };

  // Update Royalties fills its form from the owned list and replaces every
  // royalty of the asset: a pick asks for that list again. Mounting already did.
  const royaltiesAsset = forRoyalties ? selectedCollection?.value : undefined;
  const royaltiesAssetBefore = useRef(royaltiesAsset);
  useEffect(() => {
    if (royaltiesAssetBefore.current === royaltiesAsset) return;
    royaltiesAssetBefore.current = royaltiesAsset;
    if (royaltiesAsset) refetchKAssetsList();
  }, [royaltiesAsset]);

  useEffect(() => {
    collectionAssetId &&
      setCollectionAssetId(watchCollectionAssetId, formElementId);
  }, [watchCollectionAssetId, collectionAssetId]);

  let assetBalance = 0;
  assetBalance = selectedCollection?.balance || 0;
  let collectionError: null | FieldError = null;

  try {
    collectionError = errors?.collection;
  } catch (e) {
    collectionError = null;
  }

  useEffect(() => {
    refetch();
  }, [senderAccount]);

  const showsAssetId = (collection?: ICollectionList): boolean =>
    !!collection &&
    !collection.isFungible &&
    !collectionContracts.includes(contractType) &&
    showAssetIdInput(contractType, assetTriggerType, collection.assetType);

  const showAssetIdInputConditional = showsAssetId(selectedCollection);

  // The type alone rules the input out: there is no asset to wait for.
  const neverShowsAssetId =
    collectionContracts.includes(contractType) ||
    !assetKinds.some(kind =>
      showAssetIdInput(contractType, assetTriggerType, kind),
    );

  // Only an asset id no input has shown is refused. The lists miss assets a
  // sender may use (another owner or sender, past 100): those go without one.
  const assetRefusal = (value: unknown, formValues: any) => {
    // Update Royalties replaces every royalty from what the owned list says:
    // after a load that failed, the list on screen may be an older one.
    if (forRoyalties && kAssetsFailed) return OWNED_ASSETS_NOT_LOADED;
    if (neverShowsAssetId || !value) return undefined;
    if (!formValues?.collectionAssetId && !String(value).includes('/'))
      return undefined;

    const held = ownItem?.collection;
    if (held?.value === value || held?.assetId === value) return undefined;

    return (usesOwnedAssets ? kAssetsFetching : assetsFetching)
      ? 'This asset is not loaded yet'
      : 'This asset is not in the list';
  };

  useCollectionField(register, required, assetRefusal);

  // An asset the item has not resolved has shown no input so far: its id
  // waits and the rule above refuses it. Dropped, the asset went without it.
  const assetPending =
    !neverShowsAssetId &&
    !!watchCollection &&
    selectedCollection?.value !== watchCollection &&
    selectedCollection?.assetId !== watchCollection;

  // Before the link effect: that one writes an id this one has not seen yet.
  useEffect(() => {
    if (showAssetIdInputConditional || assetPending) return;
    if (!getValues('collectionAssetId') && !collectionAssetId) return;

    setValue('collectionAssetId', '');
    setCollectionAssetId(getValues('collectionAssetId'), formElementId);
  }, [
    showAssetIdInputConditional,
    assetPending,
    watchCollectionAssetId,
    collectionAssetId,
  ]);

  useEffect(() => {
    if (isVisibleForm && router.isReady && router.query.contractDetails) {
      const contractDetails = parseContractDetails(
        router.query.contractDetails,
      );
      const fromUrl = collectionFromUrl(
        contractDetails?.collection,
        assetsList,
        getValues('collection'),
      );

      if (!fromUrl.keep) {
        setCollection(fromUrl.collection, formElementId);
        setValue('collection', fromUrl.collection?.assetId || '');
      }

      const linked = fromUrl.keep ? selectedCollection : fromUrl.collection;
      if (contractDetails?.collectionAssetId && showsAssetId(linked)) {
        setCollectionAssetId(
          Number(contractDetails?.collectionAssetId),
          formElementId,
        );
        setValue('collectionAssetId', contractDetails?.collectionAssetId);
      }
    }
  }, [router, assetsList]);

  // After the link effect: a refusal is checked again on what that one left,
  // also when a refetch of the list in use ends on the same list.
  useEffect(() => {
    if (errors?.collection) trigger('collection');
  }, [
    assetsList,
    selectedCollection?.value,
    usesOwnedAssets ? kAssetsFetching : assetsFetching,
    kAssetsFailed,
  ]);

  const onChangeHandler = async (value: ICollectionList) => {
    setCollectionValue(value);
  };

  const handleSelectedValue = () => {
    if (isMultiContract) {
      return undefined;
    }

    if (selectedCollection?.value) {
      return selectedCollection;
    }

    if (queue[0].collection) {
      return {
        label: queue[0].collection?.label || '',
        value: queue[0].collection?.value || '',
      };
    }

    return undefined;
  };

  return (
    <SelectContainer key={selectedCollection?.assetId}>
      <SelectContent configITO={contractType === 'ConfigITOContract'}>
        <FieldLabel>
          <span>
            Select an asset/collection
            {required && <RequiredSpan> (required)</RequiredSpan>}
          </span>
          <ReloadWrapper onClick={refetch} $loading={loading}>
            <IoReloadSharp />
          </ReloadWrapper>
        </FieldLabel>
        <Select
          collection={selectedCollection}
          options={options}
          onChange={onChangeHandler}
          loading={loading}
          selectedValue={handleSelectedValue()}
          zIndex={3}
          aria-label="Select an asset/collection"
          error={Boolean(collectionError)}
        />
        {selectedCollection?.isFungible && selectedCollection?.balance && (
          <BalanceLabel>
            Balance:{' '}
            {toLocaleFixed(
              assetBalance / 10 ** (selectedCollection?.precision || 0),
              selectedCollection?.precision || 0,
            )}
          </BalanceLabel>
        )}
        {collectionError && (
          <ErrorMessage>
            {collectionError?.message || 'This field is required'}
          </ErrorMessage>
        )}
      </SelectContent>
      {showAssetIdInputConditional && selectedCollection && (
        <CollectionIDField
          collection={selectedCollection}
          assetTriggerType={assetTriggerType}
        />
      )}
    </SelectContainer>
  );
};

interface CollectionIDFieldProps {
  collection: ICollectionList;
  assetTriggerType?: number | null;
}

const CollectionIDField: React.FC<
  PropsWithChildren<CollectionIDFieldProps>
> = ({ collection, assetTriggerType }) => {
  const [isCustom, setIsCustom] = useState(false);
  const [collectionInputValue, setCollectionInputValue] = useState('');
  const [collectionIdData, setCollectionIdData] = useState<ICollection[]>([]);
  const debouncedCollectionInput = useDebounce(collectionInputValue, 500);
  const router = useRouter();
  const { walletAddress } = useExtension();
  const { setCollectionAssetId, isMultiContract } = useMulticontract();
  const formElementId = useContext(FormElementIdContext);
  const {
    register,
    setValue,
    formState: { errors: formErrors },
    watch,
  } = useFormContext<any>();

  const errors = formErrors as any;

  const watchCollection: string = watch('collection');
  const watchCollectionAssetId = watch('collectionAssetId');

  const {
    data: collectionListData,
    isLoading: collectionIdListLoading,
    refetch,
    isFetching: collectionIdListFetching,
  } = useQuery({
    queryKey: ['collectionList', watchCollection, debouncedCollectionInput],
    queryFn: () =>
      collectionListCall(
        router,
        walletAddress,
        debouncedCollectionInput,
        !collection.isNFT && !collection.isFungible,
      ),
    initialData: [],
  });

  useEffect(() => {
    if (collectionListData) {
      setCollectionIdData(prevData => {
        const overwrittenValues = new Map(
          [...prevData, ...collectionListData].map(item => [
            item.assetId,
            item,
          ]),
        ).values();
        return Array.from(overwrittenValues);
      });
    }
  }, [collectionListData]);

  const selectedCollection = collectionIdData?.filter(
    e => String(e.nftNonce) === watchCollectionAssetId,
  )[0];

  const collectionOptions: IDropdownItem[] = useMemo(() => {
    const allCollectionIdData = collectionIdData.map(asset => {
      const parseCollectionId = asset.assetId.split('/')[1];
      return { label: parseCollectionId, value: parseCollectionId };
    });

    const isSemiFungible =
      collection?.assetType === 2 || collection?.assetType === 'SemiFungible';
    if (isSemiFungible && assetTriggerType === 0) {
      allCollectionIdData.unshift({ label: 'New Collection', value: '' });
    }

    return allCollectionIdData;
  }, [
    collectionIdData,
    selectedCollection?.assetType,
    collection?.assetType,
    assetTriggerType,
  ]);

  const selectedCollectionId = collectionOptions?.filter(
    e => e.value === watchCollectionAssetId,
  )[0] || { label: watchCollectionAssetId, value: watchCollectionAssetId } || {
      label: '',
      value: '',
    };

  let assetIdError: null | FieldError = null;

  try {
    assetIdError = errors?.collectionAssetId;
  } catch (e) {
    assetIdError = null;
  }

  const collectionIdChangeHandler = async (value: any) => {
    if (!isMultiContract && router.pathname !== '/')
      await setQuery('collectionAssetId', value?.value, router);
    setCollectionAssetId(value?.value, formElementId);
    setValue('collectionAssetId', value?.value, {
      shouldValidate: true,
    });
  };

  const handleInputChange = (newValue: string) => {
    setCollectionInputValue(newValue);
  };

  return (
    <SelectContent>
      <FieldLabel>
        <span>Asset ID</span>
        {!collection?.isNFT && selectedCollection?.balance && (
          <ReloadWrapper
            onClick={e => {
              e.stopPropagation();
              e.preventDefault();

              refetch();
            }}
            $loading={collectionIdListFetching}
          >
            <IoReloadSharp />
          </ReloadWrapper>
        )}
        <DropdownCustomLabel>
          <span>Custom value?</span>
          <input
            type="checkbox"
            checked={isCustom}
            onChange={() => setIsCustom(!isCustom)}
          />
        </DropdownCustomLabel>
      </FieldLabel>
      {isCustom ? (
        <AssetIDInput
          type="number"
          $error={Boolean(assetIdError)}
          aria-label="Asset ID"
          aria-invalid={assetIdError ? true : undefined}
          {...register('collectionAssetId', {
            required: {
              value: true,
              message: 'This field is required',
            },
            onChange: e => {
              collectionIdChangeHandler(e.target);
            },
          })}
        />
      ) : (
        <Select
          options={collectionOptions}
          onChange={collectionIdChangeHandler}
          onInputChange={handleInputChange}
          loading={collectionIdListLoading}
          selectedValue={selectedCollectionId}
          zIndex={4}
          aria-label="Asset ID"
          error={Boolean(assetIdError)}
        />
      )}
      {!collection?.isNFT && selectedCollection?.balance && (
        <BalanceLabel>
          Balance:{' '}
          {toLocaleFixed(
            selectedCollection?.balance /
              10 ** (selectedCollection?.precision || 0),
            selectedCollection?.precision || 0,
          )}
        </BalanceLabel>
      )}
      {assetIdError && (
        <ErrorMessage>
          {assetIdError?.message || 'This field is required'}
        </ErrorMessage>
      )}
    </SelectContent>
  );
};
