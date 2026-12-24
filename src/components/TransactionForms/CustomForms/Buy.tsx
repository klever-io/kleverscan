import { PropsWithChildren } from 'react';
import { useAssetPrecision } from '@/components/Contract/utils';
import { useContract } from '@/contexts/contract';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { getAsset } from '@/services/requests/asset';
import { calculateITOBuyFixedFee } from '@/utils/create-transaction/fees-calculation.ts';
import { toLocaleFixed } from '@/utils/formatFunctions';
import { KLV_PRECISION } from '@/utils/globalVariables';
import React, { useEffect, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import { FormBody, FormSection, RoyaltiesContainer } from '../styles';
import { getNetwork } from '@/utils/networkFunctions';
import { isKVMAvailable } from '@/utils/kvm';

type FormData = {
  buyType: number;
  id: string;
  currencyId: string;
  currencyAmount?: number;
  amount: number;
};

// parseBuy sends both ids in upper case, so those are the ones looked up.
const sentId = (id: unknown): string =>
  typeof id === 'string' ? id.toUpperCase() : '';

// The form below asks this to show the input and submit asks it again, so
// the currency amount of a buy that shows no input for it is not sent.
const showsCurrencyAmount = (buyType: unknown): boolean =>
  !buyType && isKVMAvailable(getNetwork());

const dropHiddenFields = (data: FormData): void => {
  if (!showsCurrencyAmount(data.buyType)) delete data.currencyAmount;
};

const parseBuy = (data: FormData) => {
  data.buyType = data.buyType ? 1 : 0;
  data.currencyId = data.currencyId.toUpperCase();
  data.id = data.id.toUpperCase();
};

const Buy: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch } = useFormContext<FormData>();
  const buyType = watch('buyType');
  const id = watch('id');
  const currencyId = watch('currencyId');
  // A market buy has an order id there, and its price is in the currency.
  const assetPrecision = useAssetPrecision(buyType ? '' : sentId(id));
  const currencyPrecision = useAssetPrecision(sentId(currencyId));
  const { setSelectedRoyaltiesFees, queue, selectedId } = useMulticontract();
  const [ITOFixedFee, setITOFixedFee] = useState(0);

  const queueItem = queue.find(item => item.elementId === formKey);

  const onSubmit = async (data: FormData) => {
    dropHiddenFields(data);
    parseBuy(data);
    await handleFormSubmit(data);
  };

  const idIsAsset = (input: string | undefined) => {
    if (typeof input !== 'string') {
      return false;
    }
    if (input.length >= 8 && input.length <= 15) {
      return true;
    }
    return false;
  };

  useEffect(() => {
    // The answer for an id that was replaced since must not win.
    let outdated = false;
    (async function () {
      let fee = 0;
      if (idIsAsset(id)) {
        const res = await getAsset(id).catch(() => undefined);
        if (outdated) return;
        const asset = res?.error ? undefined : res?.data?.asset;
        if (asset) fee = calculateITOBuyFixedFee(asset);
      }
      setITOFixedFee(fee);
    })();
    return () => {
      outdated = true;
    };
  }, [id]);

  useEffect(() => {
    // Every queue form stays mounted and the setter writes to the selected
    // item: a hidden form would write its royalty into another item.
    if (selectedId !== formKey) return;

    if (queueItem?.royaltiesFeeAmount !== ITOFixedFee) {
      setSelectedRoyaltiesFees(ITOFixedFee);
    }
  }, [ITOFixedFee, selectedId]);

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <FormSection>
        <FormInput
          name="buyType"
          title="Buy Type"
          type="checkbox"
          toggleOptions={['ITO Buy', 'Market Buy']}
        />
        <FormInput
          name="id"
          title={buyType ? 'Order ID' : 'ITO Asset ID'}
          required
        />
        <FormInput name="currencyId" title="Currency ID" required />
        <FormInput
          name="amount"
          title={buyType ? 'Price' : 'Amount'}
          type="number"
          precision={buyType ? currencyPrecision : assetPrecision}
          required
        />
        {showsCurrencyAmount(buyType) && (
          <FormInput
            name="currencyAmount"
            title={'Currency Amount'}
            type="number"
            precision={currencyPrecision}
            required
          />
        )}
      </FormSection>
      {ITOFixedFee > 0 && (
        <RoyaltiesContainer>
          Royalties: {`${toLocaleFixed(ITOFixedFee, KLV_PRECISION)} KLV`}
        </RoyaltiesContainer>
      )}
    </FormBody>
  );
};

export default Buy;
