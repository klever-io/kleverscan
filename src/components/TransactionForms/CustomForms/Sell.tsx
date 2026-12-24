import { PropsWithChildren } from 'react';
import { useAssetPrecision } from '@/components/Contract/utils';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { calculateMarketBuyFixedFee } from '@/utils/create-transaction/fees-calculation.ts';
import { toLocaleFixed } from '@/utils/formatFunctions';
import { KLV_PRECISION } from '@/utils/globalVariables';
import React, { useEffect } from 'react';
import { useFormContext } from 'react-hook-form';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import { KDASelect } from '../KDASelect';
import { FormBody, FormSection, RoyaltiesContainer } from '../styles';
import { parseDates } from './utils';

type FormData = {
  marketType: number;
  marketplaceId: string;
  currencyId: string;
  price: number;
  reservePrice?: number;
  endTime: string;
  assetId: string;
};

// The form below asks this to show the input and submit asks it again, so
// the reserve price of a sell that shows no input for it is not sent.
const showsReservePrice = (marketType: unknown): boolean => !!marketType;

const dropHiddenFields = (data: FormData): void => {
  if (!showsReservePrice(data.marketType)) delete data.reservePrice;
};

const parseSell = (data: FormData) => {
  data.marketType = data.marketType ? 1 : 0;
  data.currencyId = data.currencyId.toUpperCase();
  parseDates(data);
};

const Sell: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch } = useFormContext<FormData>();
  const marketType = watch('marketType');
  const currencyId = watch('currencyId');
  // parseSell sends the currency in upper case, so that is the one looked up.
  const currencyPrecision = useAssetPrecision(
    typeof currencyId === 'string' ? currencyId.toUpperCase() : '',
  );
  const { setSelectedRoyaltiesFees, queue, selectedId } = useMulticontract();

  const queueItem = queue.find(item => item.elementId === formKey);
  const collection = queueItem?.collection;

  const onSubmit = async (data: FormData) => {
    dropHiddenFields(data);
    parseSell(data);
    await handleFormSubmit(data);
  };

  const getMarketBuyFixedFee = () => {
    if (!collection) {
      return 0;
    }
    const marketBuyFixedFee = calculateMarketBuyFixedFee(collection);
    return marketBuyFixedFee;
  };

  const marketBuyFixedFee = getMarketBuyFixedFee();

  useEffect(() => {
    // Every queue form stays mounted and the setter writes to the selected
    // item: a hidden form would write its royalty into another item.
    if (selectedId !== formKey) return;

    if (marketBuyFixedFee) {
      setSelectedRoyaltiesFees(marketBuyFixedFee);
    } else if (queueItem?.royaltiesFeeAmount) {
      setSelectedRoyaltiesFees(0);
    }
  }, [collection, selectedId]);

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <KDASelect />
      <FormSection>
        <FormInput
          name="marketType"
          title="Market Type"
          type="checkbox"
          toggleOptions={['Instant Sell', 'Auction']}
          tooltip="Instant Sell: Sell the asset for a fixed price. Auction: Sell the asset to the highest bidder."
        />
        <FormInput
          name="marketplaceId"
          title="Marketplace ID"
          tooltip="The ID of the marketplace to sell the asset on."
          required
        />
        <FormInput
          name="currencyId"
          title="Currency ID"
          tooltip="The ID of the currency to sell the asset for."
          required
        />
        <FormInput
          name="price"
          title="Price"
          type="number"
          precision={currencyPrecision}
          tooltip={
            marketType
              ? 'The price which the item can be instantly bought for.'
              : 'The price to sell the asset for.'
          }
          required={marketType ? false : true}
        />
        {showsReservePrice(marketType) && (
          <FormInput
            name="reservePrice"
            title="Reserve Price"
            type="number"
            precision={currencyPrecision}
            tooltip="The minimum auction price for the asset."
          />
        )}
        <FormInput
          name="endTime"
          title="End Time"
          type="datetime-local"
          tooltip="Expiration sell date"
          required
        />
      </FormSection>
      {marketBuyFixedFee > 0 && (
        <RoyaltiesContainer>
          Royalties: {`${toLocaleFixed(marketBuyFixedFee, KLV_PRECISION)} KLV`}
        </RoyaltiesContainer>
      )}
    </FormBody>
  );
};

export default Sell;
