import { useMulticontract } from '@/contexts/contract/multicontract';
import { useNetworkParams } from '@/contexts/contract/networkParams';
import { useExtension } from '@/contexts/extension';
import { ICollectionList } from '@/types';
import { assetTriggerTypes } from '@/utils/contracts';
import { deepCopyObject } from '@/utils/objectFunctions';
import React, { PropsWithChildren, useEffect } from 'react';

type IAssetTrigger = Record<string, any>;
import { useFormContext } from 'react-hook-form';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import {
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../FormInput/styles';
import { KDASelect } from '../KDASelect';
import { FormBody, FormSection, SectionTitle } from '../styles';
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
  parseKDAFeePool,
  parseSplitRoyalties,
  parseStaking,
  parseURIs,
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

// Without an asset no input of a trigger type is shown at all.
const dropHiddenFields = (
  data: IAssetTrigger,
  collection?: ICollectionList,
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
      // The conditions of RoyaltiesSection and SplitRoyaltiesSection.
      const royalties = data.royalties;
      const splits: any[] = Array.isArray(royalties?.splitRoyalties)
        ? royalties.splitRoyalties
        : [];
      if (!collection || !showsTransferPercentage(collection)) {
        delete data.transferPercentage;
        delete royalties?.transferPercentage;
        splits.forEach(split => delete split?.percentTransferPercentage);
      }
      if (!collection || !showsMarketRoyalties(collection)) {
        delete royalties?.marketPercentage;
        delete royalties?.marketFixed;
        splits.forEach(split => {
          delete split?.percentTransferFixed;
          delete split?.percentMarketPercentage;
          delete split?.percentMarketFixed;
        });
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
  const { handleSubmit, watch, reset, getValues } =
    useFormContext<IAssetTrigger>();
  const { walletAddress } = useExtension();
  const triggerType = watch('triggerType');
  const triggerKind = triggerTypeOf(triggerType);

  const { metadata, setMetadata: setItemMetadata, queue } = useMulticontract();
  // Every queue form stays mounted: a hidden one writes to its own item.
  const setMetadata = (value: string) => setItemMetadata(value, formKey);

  const collection = queue.find(item => item.elementId === formKey)?.collection;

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
    parseURIs(data);
    // A mode switch empties the item under a form that still shows its text.
    if (dataDeepCopy.triggerType === 8) {
      setMetadata(
        metadataData(collection, data.name || '', data.metadata || ''),
      );
    }
    dropHiddenFields(dataDeepCopy, collection);
    parseAssetTrigger(dataDeepCopy);
    await handleFormSubmit(dataDeepCopy);
  };

  useEffect(() => {
    reset({
      triggerType,
    });
  }, [triggerType]);

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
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

      {triggerKind !== undefined &&
        collection &&
        getAssetTriggerForm(
          triggerKind,
          collection,
          walletAddress,
          metadataProps,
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
