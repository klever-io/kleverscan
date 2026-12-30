import { PropsWithChildren } from 'react';
import { useAssetPrecision } from '@/components/Contract/utils';
import { withdrawTypes } from '@/utils/contracts';
import React from 'react';
import { useFormContext } from 'react-hook-form';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import { KDASelect } from '../KDASelect';
import { FormBody, FormSection } from '../styles';

type FormData = {
  withdrawType: number;
  kda: string;
  amount?: number;
  currencyID: string;
  currencyId?: string;
};

// The form below asks this to show the pool inputs and submit asks it again,
// so the amount and currency of a withdraw that shows no input are not sent.
const showsPoolFields = (withdrawType: unknown): boolean => withdrawType === 1;

const dropHiddenFields = (data: FormData): void => {
  if (!showsPoolFields(data.withdrawType)) {
    delete data.amount;
    delete data.currencyId;
  }
};

const Withdraw: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch } = useFormContext<FormData>();
  const withdrawType: number = watch('withdrawType');
  const currencyPrecision = useAssetPrecision(watch('currencyId'));

  const onSubmit = async (data: FormData) => {
    dropHiddenFields(data);
    await handleFormSubmit(data);
  };

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <FormSection>
        <FormInput
          name="withdrawType"
          title="Withdraw Type"
          type="dropdown"
          options={withdrawTypes}
          zIndex={3}
          required
        />
      </FormSection>
      {(withdrawType === 0 || withdrawType === 1) && (
        <>
          <KDASelect withdrawType={withdrawType} required />
          {showsPoolFields(withdrawType) && (
            <FormSection>
              <FormInput
                name="amount"
                title="Amount"
                type="number"
                precision={currencyPrecision}
                required
                tooltip="Amount to be withdrawn from the pool"
              />
              <FormInput
                name="currencyId" // although the doc says it is currencyID, using currencyId still works, changing it now will break many things
                title="Currency ID"
                required
                tooltip="Asset to be withdrawn from the pool"
              />
            </FormSection>
          )}
        </>
      )}
    </FormBody>
  );
};

export default Withdraw;
