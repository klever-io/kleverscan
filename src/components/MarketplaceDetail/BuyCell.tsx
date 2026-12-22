import { useContractModal } from '@/contexts/contractModal';
import { orderState } from '@/services/requests/marketplace/orderStatus';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import { useTranslation } from 'next-i18next';
import React, { useMemo } from 'react';
import { VisuallyHidden } from '@/components/DataList/styles';
import { nftId } from './format';
import { BuyActionSlot } from './styles';

export const BuyButton: React.FC<{ orderId: string; nft: string }> = ({
  orderId,
  nft,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const { getInteractionsButtons } = useContractModal();
  const title = t('marketPlaces:Orders.Buy');

  const Button = useMemo(
    () =>
      getInteractionsButtons([
        {
          title,
          contractType: 'BuyContract',
          defaultValues: { buyType: 1, id: orderId },
        },
      ])[0],
    [getInteractionsButtons, title, orderId],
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
        orderId={order.orderId}
        nft={nftId(order.collectionId, order.assetId)}
      />
    </BuyActionSlot>
  );
};

export default BuyCell;
