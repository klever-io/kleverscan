import { PropsWithChildren } from 'react';
import { MultiContractModalInfo } from '@/components/Contract/MultiContract/styles';
import Select from '@/components/Contract/Select';
import { FieldLabel } from '@/components/Contract/styles';
import { getAssetsList } from '@/components/Contract/utils';
import Tooltip from '@/components/Tooltip';
import {
  InfoIcon,
  Slider,
  StyledInput,
  TooltipContainer,
  TooltipContent,
} from '@/components/TransactionForms/FormInput/styles';
import { useContract } from '@/contexts/contract';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { ReloadWrapper } from '@/contexts/contract/styles';
import { useExtension } from '@/contexts/extension';
import getAccount from '@/services/requests/searchBar/account';
import {
  IAccountResponse,
  IDropdownItem,
  IPermissions,
  ICollectionList,
} from '@/types';
import { IAccPermission } from '@/types/contracts';
import {
  filterPoolAssets,
  clearPoolAssetsCache,
} from '@/utils/create-transaction/parseFunctions';
import { parseAddress } from '@/utils/parseValues';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { IoReloadSharp } from 'react-icons/io5';
import { useQuery } from '@tanstack/react-query';
import { MultisignModeToggles } from './MultisignModeToggles';
import {
  AssetHead,
  Chevron,
  CreateTxLink,
  DisclosureBody,
  DisclosureCard,
  DisclosureHeader,
  FullSelect,
  Helper,
  Indent,
  ModalNote,
  Row,
  RowLabel,
  RowList,
  RowSwitch,
  SelectSlot,
} from './styles';

const tooltipPermissionID = `The permission ID is set by the account owner and is used to make other accounts able to sign transactions on behalf of the owner.
You can find more information about permissions in your account page. If they are not set,
you need to send an "Update Account Permission" contract`;

const tooltipAccount = `The sender account address is the account that will be the
sender of the transaction. It needs to be a multi-sign account. Your connected address will be the one used to sign the transaction.
Be sure that your account has the permission to sign transactions on behalf of the sender account, otherwise the transaction will fail.
`;

const showPayloadTooltip = `The payload is the contract data that will be sent to be built and broadcast to the blockchain. If you want to edit it, you can do it here.`;

const PermID: React.FC<PropsWithChildren> = () => {
  const { setPermID, permID, senderAccount } = useContract();
  const { walletAddress } = useExtension();

  const queryFn = () => getAccount(senderAccount);

  const { data: res, isFetching: loading } = useQuery({
    queryKey: ['account', senderAccount],
    queryFn,
    initialData: {} as IAccountResponse,
  });

  const parsedPermissions: IDropdownItem[] = [];
  if (res?.data?.account?.permissions)
    res.data.account.permissions.map((permission: IPermissions) => {
      parsedPermissions.push({
        label: `#${permission.id} - ${permission.permissionName} - Threshold: ${
          permission.Threshold
        } - ${permission.type === 0 ? 'Owner' : 'User'}`,
        value: permission.id,
      });
    });

  return (
    <Row>
      <RowLabel>
        <span>Permission ID ({parseAddress(senderAccount, 12)})</span>
        <TooltipContainer>
          <InfoIcon />
          <TooltipContent>
            <span>{tooltipPermissionID}</span>
          </TooltipContent>
        </TooltipContainer>
      </RowLabel>
      <SelectSlot>
        <Select
          options={parsedPermissions}
          key={JSON.stringify(parsedPermissions)}
          onChange={(value: any) => {
            setPermID(value.value);
          }}
          selectedValue={
            parsedPermissions.length > 0
              ? parsedPermissions.find(
                  (item: IDropdownItem) => item.value === permID,
                )
              : undefined
          }
          loading={loading}
          zIndex={4}
        />
      </SelectSlot>
    </Row>
  );
};

const AccountSelect: React.FC<PropsWithChildren> = () => {
  const { setSenderAccount, setPermID, getAssets } = useContract();
  const { walletAddress } = useExtension();
  const [loggedAccountIsSender, setLoggedAccountIsSender] = useState(true);

  useEffect(() => {
    if (loggedAccountIsSender) {
      setSenderAccount(walletAddress);
      setPermID(0);
    }
  }, [loggedAccountIsSender]);

  return (
    <>
      <Row>
        <RowLabel>
          <span>Send from another account</span>
        </RowLabel>
        <RowSwitch>
          <StyledInput
            type="checkbox"
            aria-label="Send from another account"
            defaultChecked={!loggedAccountIsSender}
            value={String(loggedAccountIsSender)}
            onClick={() => {
              setLoggedAccountIsSender(!loggedAccountIsSender);
            }}
          />
          <Slider active={String(!loggedAccountIsSender)} />
        </RowSwitch>
      </Row>

      {!loggedAccountIsSender && (
        <Row $stack>
          <RowLabel>
            <span>Sender Account Address</span>
            <TooltipContainer>
              <InfoIcon />
              <TooltipContent>
                <span>{tooltipAccount}</span>
              </TooltipContent>
            </TooltipContainer>
          </RowLabel>

          <StyledInput
            placeholder="Sender Account Address"
            aria-label="Sender Account Address"
            defaultValue={''}
            onChange={e => {
              setSenderAccount(e.target.value);
              setPermID(0);
              getAssets();
            }}
          />
        </Row>
      )}
    </>
  );
};

const MultiSigSelect: React.FC<PropsWithChildren> = () => {
  const { isMultisig, signTxMultiSign, downloadJSON } = useContract();

  const [, setMultiSig] = useState<boolean>(isMultisig.current);

  return (
    <>
      <Row>
        <RowLabel>
          <span>This account needs multiple signatures</span>
        </RowLabel>
        <RowSwitch>
          <StyledInput
            type="checkbox"
            aria-label="This account needs multiple signatures"
            defaultChecked={isMultisig.current}
            value={String(isMultisig.current)}
            onClick={() => {
              isMultisig.current = !isMultisig.current;
              setMultiSig(isMultisig.current);
            }}
          />
          <Slider active={String(isMultisig.current)} />
        </RowSwitch>
      </Row>
      {isMultisig.current && (
        <Indent>
          <MultisignModeToggles
            signTxMultiSign={signTxMultiSign}
            downloadJSON={downloadJSON}
          />
        </Indent>
      )}
      <AccountSelect />
      <PermID />
    </>
  );
};

const AdvancedOptionsContent: React.FC<PropsWithChildren> = () => {
  const { showPayload, isMultisig, kdaFee, getAssets } = useContract();
  const { walletAddress } = useExtension();

  const [loading, setLoading] = useState(false);

  const {
    setIsMultiContract,
    isMultiContract,
    kdaFeeAsset,
    setKdaFeeAsset,
    isModal,
    selectedContractType,
  } = useMulticontract();

  const { data: assets, isFetching: assetsFetching } = useQuery({
    queryKey: ['userAssets'],
    queryFn: getAssets,
    initialData: [],
  });

  const [assetsPool, setAssetsPool] = useState<ICollectionList[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMoreAssets, setHasMoreAssets] = useState(true);
  const [assetsPoolFetching, setAssetsPoolFetching] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchTimeout, setSearchTimeout] = useState<NodeJS.Timeout | null>(
    null,
  );

  const getAvailablePoolAssets = async (
    page: number = 1,
    reset: boolean = false,
    limit: number = 10,
  ) => {
    if (assetsPoolFetching) return;
    setAssetsPoolFetching(true);

    try {
      const result = await filterPoolAssets(
        getAssetsList(
          assets || [],
          'FreezeContract',
          null,
          null,
          walletAddress,
        ),
        page,
        limit,
      );

      if (reset) {
        setAssetsPool(result.filteredAssets);
        setCurrentPage(1);
        setIsInitialized(true);
      } else {
        if (result.filteredAssets.length > 0) {
          setAssetsPool(prev => [...prev, ...result.filteredAssets]);
        }
        setCurrentPage(page);
      }

      setHasMoreAssets(result.hasMore);
    } catch (error) {
      console.error('Error fetching pool assets:', error);
    } finally {
      setAssetsPoolFetching(false);
    }
  };

  const searchWithProgressiveLimit = async (query: string) => {
    if (!query.trim()) {
      getAvailablePoolAssets(1, true, 10);
      return;
    }

    setIsSearching(true);

    try {
      const limits = [20, 50, 0];

      for (const limit of limits) {
        const result = await filterPoolAssets(
          getAssetsList(
            assets || [],
            'FreezeContract',
            null,
            null,
            walletAddress,
          ),
          1,
          limit === 0 ? 999999 : limit,
        );

        const queryLower = query.trim().toLowerCase();
        const filteredResults = result.filteredAssets.filter(asset => {
          const aId = (asset.assetId ?? '').toLowerCase();
          const label = (asset.label ?? '').toLowerCase();
          const val =
            typeof asset.value === 'string' ? asset.value.toLowerCase() : '';
          return (
            aId.includes(queryLower) ||
            label.includes(queryLower) ||
            val.includes(queryLower)
          );
        });

        setAssetsPool(filteredResults);
        setCurrentPage(1);
        setIsInitialized(true);
        setHasMoreAssets(false);

        if (filteredResults.length > 0 || limit === 0) {
          break;
        }
      }
    } catch (error) {
      console.error('Error searching pool assets:', error);
      setAssetsPool([]);
      setHasMoreAssets(false);
    } finally {
      setIsSearching(false);
    }
  };

  const handleInputChange = (inputValue: string) => {
    setSearchQuery(inputValue);

    if (searchTimeout) {
      clearTimeout(searchTimeout);
    }

    const newTimeout = setTimeout(() => {
      searchWithProgressiveLimit(inputValue);
    }, 500);

    setSearchTimeout(newTimeout);
  };

  useEffect(() => {
    if (assets?.length) {
      setIsInitialized(false);
      clearPoolAssetsCache();
      getAvailablePoolAssets(1, true, 10);
    }
  }, [assets, walletAddress]);

  useEffect(() => {
    return () => {
      if (searchTimeout) {
        clearTimeout(searchTimeout);
      }
    };
  }, [searchTimeout]);

  const refetch = async () => {
    setLoading(true);
    setSearchQuery('');
    setIsSearching(false);
    if (searchTimeout) {
      clearTimeout(searchTimeout);
      setSearchTimeout(null);
    }
    clearPoolAssetsCache();
    await getAssets();
    await getAvailablePoolAssets(1, true, 10);
    setLoading(false);
  };

  const handleMenuScrollToBottom = () => {
    if (hasMoreAssets && !assetsPoolFetching && !searchQuery.trim()) {
      getAvailablePoolAssets(currentPage + 1, false, 10);
    }
  };

  const assetBalance = kdaFee?.current.balance || null;

  const kdaSelect = () => {
    return (
      <Row $stack>
        <FullSelect>
          <AssetHead key={kdaFeeAsset?.assetId}>
            <FieldLabel>Asset to pay fees with</FieldLabel>
            <ReloadWrapper
              onClick={refetch}
              $loading={assetsPoolFetching || assetsFetching || loading}
            >
              <IoReloadSharp />
            </ReloadWrapper>
          </AssetHead>
          <Select
            key={JSON.stringify(kdaFee.current)}
            collection={kdaFee.current}
            options={isInitialized ? assetsPool : []}
            onChange={(value: any) => {
              kdaFee.current = value;
              setKdaFeeAsset(value || null);
            }}
            onInputChange={handleInputChange}
            zIndex={4}
            loading={
              !isInitialized || assetsPoolFetching || assetsFetching || loading
            }
            isSearching={isSearching}
            onMenuScrollToBottom={handleMenuScrollToBottom}
            noOptionsMessage={() => {
              if (isSearching) return 'Searching...';
              if (!isInitialized) return 'Loading options...';
              if (searchQuery.trim() && assetsPool.length === 0)
                return 'No results found';
              if (hasMoreAssets && !searchQuery.trim())
                return 'Loading more...';
              return 'No options available';
            }}
          />
          {!isNaN(Number(assetBalance)) && assetBalance !== null && (
            <Helper>
              Balance: {assetBalance / 10 ** (kdaFee.current?.precision || 0)}
            </Helper>
          )}
        </FullSelect>
      </Row>
    );
  };

  const [localShowPayload, setLocalShowPayload] = useState<boolean>(
    showPayload.current,
  );

  const router = useRouter();

  return (
    <DisclosureBody>
      <RowList>
        {kdaSelect()}
        <Row>
          <RowLabel>
            <span>Multiple transactions in one</span>
          </RowLabel>
          <RowSwitch>
            <StyledInput
              type="checkbox"
              aria-label="Multiple transactions in one"
              defaultChecked={isMultiContract}
              value={String(isMultiContract)}
              onClick={() => setIsMultiContract(!isMultiContract)}
              disabled={isModal}
            />
            <Slider active={String(isMultiContract)} disabled={isModal} />
          </RowSwitch>
          {isModal && (
            <ModalNote>
              <Tooltip msg="You cannot create a multiple contract using the modal. Go to the `Create Transaction` to create one" />
              <Link
                href={{
                  pathname: '/create-transaction',
                  query: { ...router.query, contract: selectedContractType },
                }}
                legacyBehavior
              >
                <CreateTxLink>Create Transaction</CreateTxLink>
              </Link>
            </ModalNote>
          )}
        </Row>
        <MultiSigSelect />
        <Row>
          <RowLabel>
            <span>Show and edit the payload before sending</span>
            <TooltipContainer>
              <InfoIcon />
              <TooltipContent>
                <span>{showPayloadTooltip}</span>
              </TooltipContent>
            </TooltipContainer>
          </RowLabel>
          <RowSwitch>
            <StyledInput
              type="checkbox"
              aria-label="Show and edit the payload before sending"
              defaultChecked={showPayload.current}
              value={String(showPayload.current)}
              onClick={() => {
                showPayload.current = !showPayload.current;
                setLocalShowPayload(showPayload.current);
              }}
            />
            <Slider active={String(localShowPayload)} />
          </RowSwitch>
        </Row>
      </RowList>
    </DisclosureBody>
  );
};

const AdvancedOptions: React.FC<PropsWithChildren> = () => {
  const [showAdvancedOpts, setShowAdvancedOpts] = useState(false);

  return (
    <DisclosureCard>
      <DisclosureHeader
        type="button"
        aria-expanded={showAdvancedOpts}
        onClick={() => setShowAdvancedOpts(!showAdvancedOpts)}
      >
        <span>Advanced options</span>
        <Chevron $open={showAdvancedOpts} aria-hidden="true" />
      </DisclosureHeader>

      {showAdvancedOpts ? <AdvancedOptionsContent /> : null}
    </DisclosureCard>
  );
};

export default AdvancedOptions;
