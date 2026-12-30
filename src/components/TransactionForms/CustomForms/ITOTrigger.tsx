import { PropsWithChildren } from 'react';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { useExtension } from '@/contexts/extension';
import { ICollectionList } from '@/types';
import { ITOTriggerTypes } from '@/utils/contracts';
import React, { useEffect } from 'react';
import { useFormContext } from 'react-hook-form';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import { KDASelect } from '../KDASelect';
import { FormBody, FormSection } from '../styles';
import {
  ConfigITOData,
  PackInfoSection,
  parseConfigITO,
  statusOptions,
  WhitelistSection,
} from './ConfigITO';
import { heldAsset } from './utils';
import { ITOTooltips as tooltip } from './utils/tooltips';
import { toast } from 'react-toastify';

interface ITOTriggerData extends ConfigITOData {
  triggerType: number;
}

const ITOTrigger: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch, reset, getValues } =
    useFormContext<ITOTriggerData>();
  const { walletAddress } = useExtension();

  const { queue } = useMulticontract();

  const collection = queue.find(item => item.elementId === formKey)?.collection;

  const triggerType = watch('triggerType');

  const onSubmit = async (data: ITOTriggerData) => {
    const dataCopy = JSON.parse(JSON.stringify(data));
    try {
      parseConfigITO(dataCopy, collection?.isNFT);
      await handleFormSubmit(dataCopy);
    } catch (e: any) {
      toast.error(e.message);
      console.error(e);
      return;
    }
  };

  useEffect(() => {
    reset({
      triggerType,
      ...heldAsset(getValues()),
    });
  }, [triggerType]);

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <FormSection>
        <FormInput
          name="triggerType"
          title="ITO Trigger Type"
          type="dropdown"
          zIndex={4}
          options={ITOTriggerTypes}
          required
        />
      </FormSection>
      {triggerType !== undefined && <KDASelect />}
      {triggerType !== undefined &&
        collection &&
        getITOTriggerForm(triggerType, walletAddress, collection)}
    </FormBody>
  );
};

const getITOTriggerForm = (
  triggerType: number,
  walletAddress: string,
  collection: ICollectionList,
) => {
  switch (triggerType) {
    case 0:
      return <PackInfoSection collection={collection} />;
    case 1:
      return (
        <FormSection>
          <FormInput
            name="status"
            title="Status"
            type="dropdown"
            options={statusOptions}
            tooltip={tooltip.status}
            required
          />
        </FormSection>
      );
    case 2:
      return (
        <FormSection>
          <FormInput
            name="receiverAddress"
            title="Receiver Address"
            span={2}
            dynamicInitialValue={walletAddress}
            tooltip={tooltip.receiverAddress}
            required
          />
        </FormSection>
      );
    case 3:
      return (
        <FormSection>
          <FormInput
            name="maxAmount"
            title="Max Amount"
            type="number"
            precision={collection?.isNFT ? 0 : collection?.precision}
            tooltip={tooltip.maxAmount}
            required
          />
        </FormSection>
      );
    case 4:
      return (
        <FormSection>
          <FormInput
            name="defaultLimitPerAddress"
            title="Default Limit Per Address"
            type="number"
            precision={collection?.isNFT ? 0 : collection?.precision}
            tooltip={tooltip.defaultLimitPerAddress}
            required
          />
        </FormSection>
      );
    case 5:
      return (
        <FormSection>
          <FormInput
            name="startTime"
            title="Start Time"
            type="datetime-local"
            tooltip={tooltip.startTime}
            required
          />
          <FormInput
            name="endTime"
            title="End Time"
            type="datetime-local"
            tooltip={tooltip.endTime}
            required
          />
        </FormSection>
      );
    case 6:
      return (
        <FormSection>
          <FormInput
            name="whitelistStatus"
            title="Whitelist Status"
            type="dropdown"
            options={statusOptions}
            tooltip={tooltip.whitelistStatus}
            required
          />
        </FormSection>
      );
    case 7:
    case 8:
      return (
        <WhitelistSection
          precision={collection?.isNFT ? 0 : collection?.precision}
        />
      );
    case 9:
      return (
        <FormSection>
          <FormInput
            name="whitelistStartTime"
            title="Whitelist Start Time"
            type="datetime-local"
            tooltip={tooltip.whitelistStartTime}
            required
          />
          <FormInput
            name="whitelistEndTime"
            title="Whitelist End Time"
            type="datetime-local"
            tooltip={tooltip.whitelistEndTime}
            required
          />
        </FormSection>
      );
    default:
      return null;
  }
};

export default ITOTrigger;
