import { useContractModal } from '@/contexts/contractModal';
import { orderState } from '@/services/requests/marketplace/orderStatus';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import { useTranslation } from 'next-i18next';
import React, { useMemo } from 'react';
import { VisuallyHidden } from '@/components/DataList/styles';
import { BuyDefaults, buyDefaults } from './buyDefaults';
import { nftId } from './format';
import { BuyActionSlot } from './styles';

export const BuyButton: React.FC<{ defaults: BuyDefaults; nft: string }> = ({
  defaults,
  nft,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const { getInteractionsButtons } = useContractModal();
  const title = t('marketPlaces:Orders.Buy');
  // A string key: the defaults object is new on every render of the row.
  const defaultsKey = JSON.stringify(defaults);

  const Button = useMemo(
    () =>
      getInteractionsButtons([
        {
          title,
          contractType: 'BuyContract',
          defaultValues: JSON.parse(defaultsKey),
        },
      ])[0],
    [getInteractionsButtons, title, defaultsKey],
  );

  return (
    <Button>
      <VisuallyHidden>{nft}</VisuallyHidden>
    </Button>
  );
};

const BuyCell: React.FC<{
  order: IMarketplaceOrderRow;
  nowSeconds: number;
}> = ({ order, nowSeconds }) => {
  if (order.marketType === 'Auction') return null;
  if (orderState(order, nowSeconds) !== 'open') return null;
  return (
    <BuyActionSlot data-testid="order-buy">
      <BuyButton
        defaults={buyDefaults(order)}
        nft={nftId(order.collectionId, order.assetId)}
      />
    </BuyActionSlot>
  );
};

export default BuyCell;
