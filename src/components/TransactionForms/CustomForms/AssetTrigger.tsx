import { useMulticontract } from '@/contexts/contract/multicontract';
import { useNetworkParams } from '@/contexts/contract/networkParams';
import { useExtension } from '@/contexts/extension';
import { ICollectionList } from '@/types';
import { assetTriggerTypes } from '@/utils/contracts';
import { deepCopyObject } from '@/utils/objectFunctions';
import { useIsFetching } from '@tanstack/react-query';
import React, { PropsWithChildren, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';

type IAssetTrigger = Record<string, any>;
import { FieldErrors, useFormContext } from 'react-hook-form';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import {
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../FormInput/styles';
import { KDASelect, OWNED_ASSETS_NOT_LOADED } from '../KDASelect';
import { FormBody, FormSection, SectionText, SectionTitle } from '../styles';
import {
  showsApr,
  showsMarketRoyalties,
  showsRoleTransfer,
  showsTransferPercentage,
} from './CreateAsset/hiddenFields';
import { RoyaltiesSection } from './CreateAsset/RoyaltiesSection';
import { StakingSection } from './CreateAsset/StakingSection';
import { URIsSection } from './CreateAsset/URIsSection';
import {
  heldAsset,
  IRoyaltiesForm,
  ISplitRoyaltyForm,
  parseKDAFeePool,
  parseSplitRoyalties,
  parseStaking,
  parseURIs,
  royaltiesFill,
  royaltiesFormValues,
  royaltiesRefill,
  RoyaltyList,
  rowsChanged,
} from './utils';
import { getKDAFeePoolHelperText } from './utils/kdaFeePool';
import { assetTriggerTooltips as tooltip } from './utils/tooltips';

export interface IMetadataOptions {
  metadata: string;
  setMetadata: (metadata: string) => void;
}

// The dropdown can hand over "8" for 8. Anything else is no trigger type.
const triggerTypeOf = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return undefined;
};

// The data of an Update Metadata: typing and submit build it the same way.
// A form without an asset shows no text.
const metadataData = (
  collection: ICollectionList | undefined,
  name: string,
  text: string,
): string => {
  if (!collection) return '';
  if (collection.isNFT) return text;
  return (
    Buffer.from(name).toString('hex') + '@' + Buffer.from(text).toString('hex')
  );
};

// Update Metadata: the node reads the text from the transaction data only.
const parseMetadata = (data: any) => {
  if (data.triggerType !== 8) return;
  delete data.metadata;
  delete data.name;
};

// What a form below shows only for some assets. Submit asks the same
// questions, so the value of an input that is not shown is not sent.
const showsMintValue = (
  collection: ICollectionList | undefined,
  collectionAssetId: unknown,
): boolean =>
  !!collection &&
  !collection.isNFT &&
  !collection.isFungible &&
  !(collection.value?.split('/').length > 1) &&
  !collectionAssetId;

const showsHolder = (collection?: ICollectionList): boolean =>
  !!collection?.isNFT;

const isFPRAsset = (collection?: ICollectionList): boolean =>
  (collection as any)?.staking?.interestType === 'FPRI';

// No trigger type is a trigger type the form resets for as well.
const NOT_RESET = Symbol('not reset');

export const ROYALTIES_NOT_LOADED =
  'The current royalties of this asset could not be loaded';

export const ROYALTIES_LOADING =
  'The royalties of this asset are still loading. Try again in a moment.';

export const ROYALTIES_ROWS_CHANGED =
  'The royalty rows of this asset changed while you edited them. They were loaded again: check them before you send.';

// Update Royalties replaces every royalty of the asset: the form starts from
// what the asset has, and is not sent without knowing it.
const currentRoyalties = (
  triggerType: number | undefined,
  collection?: ICollectionList,
): IRoyaltiesForm | undefined =>
  triggerType === 14
    ? royaltiesFormValues(collection?.royalties, collection?.precision)
    : undefined;

// A value without an input goes out as the asset has it on chain. A receiver
// the asset does not have yet has none.
const keepOnChain = (
  split: Record<string, unknown> | undefined,
  current: IRoyaltiesForm,
  keys: (keyof Omit<ISplitRoyaltyForm, 'address'>)[],
): void => {
  if (!split) return;
  const onChain = current.splitRoyalties.find(
    item => item.address === split.address,
  );
  keys.forEach(key => {
    if (onChain) split[key] = onChain[key];
    else delete split[key];
  });
};

// Without an asset no input of a trigger type is shown at all.
const dropHiddenFields = (
  data: IAssetTrigger,
  collection?: ICollectionList,
  current?: IRoyaltiesForm,
): void => {
  switch (data.triggerType) {
    case 0:
      if (!showsMintValue(collection, data.collectionAssetId)) {
        delete data.value;
      }
      break;
    case 6:
      if (!collection || !showsRoleTransfer()) {
        delete data.role?.hasRoleTransfer;
      }
      break;
    case 8:
      if (!showsHolder(collection)) delete data.receiver;
      break;
    case 13:
      // StakingSection shows the APR for neither an FPR asset nor an FPR form.
      if (
        !collection ||
        !showsApr(data.staking?.interestType, isFPRAsset(collection))
      ) {
        delete data.staking?.apr;
      }
      break;
    case 14: {
      // The conditions of RoyaltiesSection and SplitRoyaltiesSection. Dropped,
      // a value would be reset on chain: submit refuses without `current`.
      const royalties = data.royalties;
      if (!royalties || !collection || !current) break;
      const splits: any[] = Array.isArray(royalties.splitRoyalties)
        ? royalties.splitRoyalties
        : [];
      if (!showsTransferPercentage(collection)) {
        delete data.transferPercentage;
        if (current.transferPercentage.length > 0) {
          royalties.transferPercentage = current.transferPercentage;
        } else {
          delete royalties.transferPercentage;
        }
        splits.forEach(split =>
          keepOnChain(split, current, ['percentTransferPercentage']),
        );
      }
      if (!showsMarketRoyalties(collection)) {
        royalties.marketPercentage = current.marketPercentage;
        royalties.marketFixed = current.marketFixed;
        splits.forEach(split =>
          keepOnChain(split, current, [
            'percentTransferFixed',
            'percentMarketPercentage',
            'percentMarketFixed',
          ]),
        );
      }
      break;
    }
  }
};

const parseAssetTrigger = (data: IAssetTrigger) => {
  parseSplitRoyalties(data);
  parseURIs(data);
  parseStaking(data);
  parseKDAFeePool(data);
  parseMetadata(data);
};

const AssetTrigger: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch, reset, getValues, setValue } =
    useFormContext<IAssetTrigger>();
  const { walletAddress } = useExtension();
  const triggerType = watch('triggerType');
  const triggerKind = triggerTypeOf(triggerType);

  const { metadata, setMetadata: setItemMetadata, queue } = useMulticontract();
  // Every queue form stays mounted: a hidden one writes to its own item.
  const setMetadata = (value: string) => setItemMetadata(value, formKey);

  const collection = queue.find(item => item.elementId === formKey)?.collection;
  const royaltiesNow = currentRoyalties(triggerKind, collection);
  const royaltiesKnown = !!royaltiesNow;
  const royaltiesKey = JSON.stringify(royaltiesNow);
  // The list KDASelect takes the royalties of the picked asset from.
  const ownedAssetsLoading = useIsFetching({ queryKey: ['kAssetsList'] }) > 0;

  // The royalties the inputs were last filled with, and the asset they are of.
  const filled = useRef<{ asset?: string; royalties?: IRoyaltiesForm }>({});
  // The royalties inputs the user changed by hand since they were filled.
  const typed = useRef(new Set<string>());
  // Row lists kept as typed while the asset got other rows: not sent as is.
  const staleRows = useRef(new Set<RoyaltyList>());
  // The number of transfer rows after a fill: see the effects further down.
  const filledRows = useRef(0);
  // The rows the asset has in a list, on screen and as what the form is on:
  // the marks of that list name cells by place and go with its old rows.
  const showRows = (list: RoyaltyList, rows: IRoyaltiesForm) => {
    Array.from(typed.current)
      .filter(name => name.startsWith(`royalties.${list}[`))
      .forEach(name => typed.current.delete(name));
    setValue(`royalties.${list}`, rows[list]);
    if (list === 'transferPercentage') {
      filledRows.current = rows.transferPercentage.length;
      setValue('transferPercentage', royaltiesFill(rows).transferPercentage);
    }
  };

  const metadataProps = {
    metadata,
    setMetadata,
  };

  useEffect(() => {
    setMetadata('');

    return () => {
      setMetadata('');
    };
  }, [triggerType]);

  const onSubmit = async (data: IAssetTrigger) => {
    const dataDeepCopy = deepCopyObject(data);
    // Everything below compares, and the node reads, the number.
    dataDeepCopy.triggerType = triggerTypeOf(data.triggerType);
    const current = currentRoyalties(dataDeepCopy.triggerType, collection);
    if (dataDeepCopy.triggerType === 14 && !current) {
      toast.error(ROYALTIES_NOT_LOADED);
      return;
    }
    // Until the list arrives the form holds the royalties of the cached one.
    if (dataDeepCopy.triggerType === 14 && ownedAssetsLoading) {
      toast.error(ROYALTIES_LOADING);
      return;
    }
    // Rows kept as typed while the asset got other ones are not sent: the
    // rows of the asset are shown again, for the owner to look at first.
    if (dataDeepCopy.triggerType === 14 && current && staleRows.current.size) {
      staleRows.current.forEach(list => showRows(list, current));
      staleRows.current.clear();
      filled.current = { asset: collection?.value, royalties: current };
      toast.error(ROYALTIES_ROWS_CHANGED);
      return;
    }
    // With every row of a list removed the form may hold no list at all
    // after a reset by its host: it is sent empty, as it is without one.
    const sentRoyalties = dataDeepCopy.royalties;
    if (dataDeepCopy.triggerType === 14 && current && sentRoyalties) {
      (['splitRoyalties', 'transferPercentage'] as const).forEach(list => {
        if (sentRoyalties[list] === undefined && current[list].length > 0) {
          sentRoyalties[list] = [];
        }
      });
    }
    parseURIs(data);
    // A mode switch empties the item under a form that still shows its text.
    if (dataDeepCopy.triggerType === 8) {
      setMetadata(
        metadataData(collection, data.name || '', data.metadata || ''),
      );
    }
    dropHiddenFields(dataDeepCopy, collection, current);
    parseAssetTrigger(dataDeepCopy);
    await handleFormSubmit(dataDeepCopy);
  };

  // The asset field refuses under the picker: in a queue this form may not
  // be the one on screen, so that refusal is said aloud as well.
  const sayRefusal = (errors: FieldErrors<IAssetTrigger>) => {
    const message = errors.collection?.message;
    // One id: every such form of a queue would show the same message.
    if (message && message === OWNED_ASSETS_NOT_LOADED) {
      toast.error(message, { toastId: OWNED_ASSETS_NOT_LOADED });
    }
  };

  const resetFor = useRef<unknown>(NOT_RESET);
  const noteTyped = (event: React.FormEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    if (name?.startsWith('royalties.')) typed.current.add(name);
  };
  useEffect(() => {
    const current = currentRoyalties(triggerKind, collection);
    const before = filled.current;
    filled.current = { asset: collection?.value, royalties: current };

    if (resetFor.current !== triggerType) {
      resetFor.current = triggerType;
      typed.current.clear();
      staleRows.current.clear();
      reset({
        triggerType,
        ...heldAsset(getValues()),
        // StakingSection sets this before the reset, and shows no input for it.
        ...(triggerKind === 13 && collection
          ? { staking: { interestType: Number(isFPRAsset(collection)) } }
          : {}),
        ...(current ? royaltiesFill(current) : {}),
      });
      return;
    }

    if (!current) return;
    // The same asset, reloaded with other royalties: what was typed stays.
    if (before.royalties && before.asset === collection?.value) {
      const { writes, kept, settled } = royaltiesRefill(
        before.royalties,
        getValues('royalties'),
        current,
        typed.current,
      );
      writes.forEach(([name, value]) => setValue(name, value));
      // A settled list is shown as the asset has it: an empty cell of it
      // would read as typed against the 0 of the asset at the next reload.
      settled.forEach(list => showRows(list, current));
      // A list left to the user stays on the rows it was filled with, so the
      // next reload is read against what is on screen.
      const basis = { ...current };
      if (kept.includes('transferPercentage')) {
        basis.transferPercentage = before.royalties.transferPercentage;
      }
      if (kept.includes('splitRoyalties')) {
        basis.splitRoyalties = before.royalties.splitRoyalties;
      }
      filled.current = { asset: collection?.value, royalties: basis };
      staleRows.current = new Set(kept);
      return;
    }

    // Another asset under an open Update Royalties, or one that just loaded.
    typed.current.clear();
    staleRows.current.clear();
    const { transferPercentage, splitRoyalties, ...fields } = current;
    Object.entries(fields).forEach(([name, value]) =>
      setValue(`royalties.${name}`, value),
    );
    setValue('royalties.transferPercentage', transferPercentage);
    setValue('transferPercentage', royaltiesFill(current).transferPercentage);
    setValue('royalties.splitRoyalties', splitRoyalties);
  }, [triggerType, collection?.value, royaltiesKey]);

  // Transfer rows have no address to know them by. Their number after a fill
  // is kept, so a row added or removed by hand is seen and noted as typed.
  const transferRows = watch('transferPercentage')?.length ?? 0;
  useEffect(() => {
    filledRows.current = getValues('transferPercentage')?.length ?? 0;
  }, [triggerType, collection?.value, royaltiesKey]);
  useEffect(() => {
    // A reset by the host form leaves no list at all: that is not the user.
    const rows = getValues('transferPercentage');
    if (Array.isArray(rows) && rows.length !== filledRows.current) {
      typed.current.add(rowsChanged('transferPercentage'));
    }
  }, [transferRows]);

  return (
    <FormBody
      onSubmit={handleSubmit(onSubmit, sayRefusal)}
      onInput={noteTyped}
      key={formKey}
    >
      <FormSection>
        <FormInput
          name="triggerType"
          title="Asset Trigger Type"
          type="dropdown"
          zIndex={4}
          options={assetTriggerTypes}
          required
          propsValidate={() =>
            triggerTypeOf(getValues('triggerType')) !== undefined ||
            'This field is required'
          }
        />
      </FormSection>
      <KDASelect required key={triggerType} assetTriggerType={triggerKind} />

      {triggerKind === 14 && collection && !royaltiesKnown ? (
        <FormSection>
          <SectionText role="alert">{ROYALTIES_NOT_LOADED}</SectionText>
        </FormSection>
      ) : (
        triggerKind !== undefined &&
        collection &&
        getAssetTriggerForm(
          triggerKind,
          collection,
          walletAddress,
          metadataProps,
        )
      )}
    </FormBody>
  );
};

const MintForm: React.FC<{
  collection: ICollectionList;
  walletAddress: string;
}> = ({ collection, walletAddress }) => {
  const { watch } = useFormContext<any>();
  const watchCollectionAssetId = watch('collectionAssetId');
  const { paramsList } = useNetworkParams();
  const maxNFTMintPerTx = Number(
    paramsList?.find(param => param.parameterLabel === 'MaxNFTMintBatch')
      ?.currentValue,
  );

  return (
    <FormSection>
      <FormInput
        name="receiver"
        title="Receiver"
        required
        dynamicInitialValue={walletAddress}
        tooltip={tooltip.receiver}
      />
      <FormInput
        name="amount"
        title="Amount"
        type="number"
        max={!collection.isFungible ? maxNFTMintPerTx : undefined}
        precision={collection.precision}
        required
      />
      {showsMintValue(collection, watchCollectionAssetId) ? (
        <FormInput
          name="value"
          title="Max Amount for new ID"
          type="number"
          precision={collection.precision}
        />
      ) : null}
    </FormSection>
  );
};

const UpdateMetadataForm: React.FC<{
  collection: ICollectionList;
  walletAddress: string;
  setMetadata: (metadata: string) => void;
}> = ({ collection, walletAddress, setMetadata }) => {
  const { getValues, setValue } = useFormContext<any>();
  const metadataState = React.useRef({ name: '', metadata: '' });

  const writeMetadata = () => {
    setMetadata(
      metadataData(
        collection,
        metadataState.current.name,
        metadataState.current.metadata,
      ),
    );
  };

  const handleNameChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    // onChange below replaces the form's own handler: without this the form
    // learns the text on blur only, and submit sends what it knew then.
    setValue('name', e.target.value);
    metadataState.current.name = e.target.value;
    writeMetadata();
  };

  const handleMetadataChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setValue('metadata', e.target.value);
    metadataState.current.metadata = e.target.value;
    writeMetadata();
  };

  React.useEffect(() => {
    const formValues = getValues() as any;
    const currentMetadata = formValues.metadata || '';
    const currentName = formValues.name || '';

    metadataState.current.metadata = currentMetadata;
    metadataState.current.name = currentName;

    if (currentMetadata) {
      writeMetadata();
    }
  }, [collection.isNFT, collection.value]);

  return (
    <FormSection>
      <FormInput
        name="mime"
        title="Mime"
        tooltip={tooltip.updateMetadata.mime}
      />
      {showsHolder(collection) && (
        <FormInput
          name="receiver"
          title="NFT Holder Address"
          required
          dynamicInitialValue={walletAddress}
          tooltip={tooltip.receiver}
        />
      )}
      {!showsHolder(collection) && (
        <FormInput
          name="name"
          title="Sub-Collection Name"
          onChange={handleNameChange}
          tooltip={tooltip.receiver}
        />
      )}
      <FormInput
        name="metadata"
        title="Metadata"
        required
        onChange={handleMetadataChange}
        span={2}
        tooltip={tooltip.updateMetadata.data}
      />
    </FormSection>
  );
};

const getAssetTriggerForm = (
  triggerType: number,
  collection: ICollectionList,
  walletAddress: string,
  { metadata, setMetadata }: IMetadataOptions,
) => {
  switch (triggerType) {
    case 0:
      return <MintForm collection={collection} walletAddress={walletAddress} />;
    case 1:
      return (
        <FormSection>
          <FormInput
            name="amount"
            title="Amount"
            type="number"
            precision={collection.precision}
            required
          />
        </FormSection>
      );
    case 2:
      return (
        <FormSection>
          <FormInput
            name="receiver"
            title="Receiver"
            required
            dynamicInitialValue={walletAddress}
            tooltip={tooltip.receiver}
          />
          <FormInput
            name="amount"
            title="Amount"
            type="number"
            precision={collection.precision}
            required
          />
        </FormSection>
      );
    case 3:
      return null;
    case 4:
      return null;
    case 5:
      return (
        <FormSection>
          <FormInput
            name="receiver"
            title="Receiver"
            required
            dynamicInitialValue={walletAddress}
            tooltip={tooltip.receiver}
          />
        </FormSection>
      );
    case 6:
      return <AddRoleSection />;
    case 7:
      return (
        <FormSection>
          <FormInput
            name="receiver"
            title="Receiver"
            required
            dynamicInitialValue={walletAddress}
            tooltip={tooltip.receiver}
          />
        </FormSection>
      );
    case 8:
      return (
        <UpdateMetadataForm
          collection={collection}
          walletAddress={walletAddress}
          setMetadata={setMetadata}
        />
      );
    case 9:
      return null;
    case 10:
      return (
        <FormSection>
          <FormInput
            name="logo"
            title="Logo"
            tooltip={tooltip.updateLogo.logo}
          />
        </FormSection>
      );
    case 11:
      return <URIsSection />;
    case 12:
      return (
        <FormSection>
          <FormInput
            name="receiver"
            title="Receiver"
            required
            dynamicInitialValue={walletAddress}
            tooltip={tooltip.receiver}
          />
        </FormSection>
      );
    case 13:
      return <StakingSection assetTrigger isFPR={isFPRAsset(collection)} />;
    case 14:
      return (
        <RoyaltiesSection
          isNFT={collection.isNFT}
          precision={collection.precision}
          isFungible={collection.isFungible}
          fromAsset
        />
      );
    case 15:
      return (
        <KDAFeePoolForm collection={collection} walletAddress={walletAddress} />
      );
    case 16:
      return null;
    case 17:
      return null;
    default:
      return null;
  }
};

const KDAFeePoolForm: React.FC<{
  collection: ICollectionList;
  walletAddress: string;
}> = ({ collection, walletAddress }) => {
  const { watch } = useFormContext<any>();
  const quotient = watch('kdaPool.quotient');

  const assetName = collection.label || collection.value || 'KDA';

  const helperText = getKDAFeePoolHelperText(quotient, assetName);

  return (
    <FormSection>
      <FormInput
        name="kdaPool.adminAddress"
        title="Admin Address"
        dynamicInitialValue={walletAddress}
        required
      />
      <FormInput
        name="kdaPool.quotient"
        title="KDA per KLV Rate"
        type="number"
        precision={collection.precision}
        required
        tooltip={tooltip.updateKdaPool.quotient}
        helperText={helperText}
      />
      <FormInput
        name="kdaPool.active"
        title="Active"
        type="checkbox"
        toggleOptions={['No', 'Yes']}
        dynamicInitialValue={true}
        bool
        tooltip={tooltip.updateKdaPool.active}
      />
    </FormSection>
  );
};

export const AddRoleSection: React.FC<PropsWithChildren> = () => {
  return (
    <FormSection>
      <SectionTitle>
        <span>Role</span>
        <TooltipContainer>
          <InfoIcon size={13} />
          <TooltipContent>
            <span>{tooltip.role.title}</span>
          </TooltipContent>
        </TooltipContainer>
      </SectionTitle>
      <FormInput
        name={`role.address`}
        title={`Address`}
        span={2}
        tooltip={tooltip.role.address}
      />
      <FormInput
        name={`role.hasRoleMint`}
        title={`Has Role Mint`}
        type="checkbox"
        toggleOptions={['No', 'Yes']}
        tooltip={tooltip.role.hasRoleMint}
      />
      <FormInput
        name={`role.hasRoleSetITOPrices`}
        title={`Has Role Set ITO Prices`}
        type="checkbox"
        toggleOptions={['No', 'Yes']}
        tooltip={tooltip.role.hasRoleSetITOPrices}
      />
      <FormInput
        name={`role.hasRoleDeposit`}
        title={`Has Role Deposit`}
        type="checkbox"
        toggleOptions={['No', 'Yes']}
        tooltip={tooltip.role.hasRoleDeposit}
      />
      {showsRoleTransfer() && (
        <FormInput
          name={`role.hasRoleTransfer`}
          title={`Has Role Transfer`}
          type="checkbox"
          toggleOptions={['No', 'Yes']}
          tooltip={tooltip.role.hasRoleTransfer}
        />
      )}
    </FormSection>
  );
};

export default AssetTrigger;
