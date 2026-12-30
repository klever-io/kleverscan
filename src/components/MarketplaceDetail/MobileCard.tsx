import { MobileListCard, MobileMetaItem } from '@/components/DataList/styles';
import { AddressLine } from '@/components/MarketplacesList/cells';
import {
  CardLine,
  CardTopRow,
  CardValue,
} from '@/components/MarketplacesList/styles';
import { orderState } from '@/services/requests/marketplace/orderStatus';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { BuyButton } from './BuyCell';
import { buyDefaults } from './buyDefaults';
import {
  NftCell,
  priceText,
  SellerCopy,
  StatusBadge,
  useColumnLabel,
  useEndsText,
  useTypeText,
} from './cells';
import { AMOUNT_LABEL_KEYS, displayAmount, nftId } from './format';
import { CardPriceRow, MobileBuySlot } from './styles';

export interface IOrdersMobileCardExtras {
  nowSeconds: number;
}

export interface IOrdersMobileCardProps extends IOrdersMobileCardExtras {
  item: IMarketplaceOrderRow;
  index: number;
}

const OrdersMobileCard: React.FC<IOrdersMobileCardProps> = ({
  item,
  index,
  nowSeconds,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const label = useColumnLabel();
  const endsText = useEndsText();
  const typeText = useTypeText();
  const state = orderState(item, nowSeconds);
  const { kind: amountKind } = displayAmount(item);

  return (
    <MobileListCard data-testid={`table-row-${index}`}>
      <CardTopRow>
        <NftCell collectionId={item.collectionId} assetId={item.assetId} />
        <StatusBadge state={state} />
      </CardTopRow>

      <CardPriceRow>
        <MobileMetaItem>
          {amountKind === 'price'
            ? label('price')
            : t(`marketPlaces:${AMOUNT_LABEL_KEYS[amountKind]}`)}
        </MobileMetaItem>
        <strong>{priceText(item)}</strong>
      </CardPriceRow>

      <CardLine>
        <MobileMetaItem>{label('type')}</MobileMetaItem>
        <CardValue>{typeText(item.marketType)}</CardValue>
      </CardLine>

      <CardLine>
        <MobileMetaItem>{label('seller')}</MobileMetaItem>
        <CardValue>
          <AddressLine address={item.ownerAddress} />
          <SellerCopy address={item.ownerAddress} />
        </CardValue>
      </CardLine>

      <CardLine>
        <MobileMetaItem>
          {item.endTime > nowSeconds || state === 'sold' || state === 'canceled'
            ? label('ends')
            : t('marketPlaces:Orders.Card.Ended')}
        </MobileMetaItem>
        <CardValue>{endsText(item.endTime, nowSeconds, state)}</CardValue>
      </CardLine>

      {state === 'open' && item.marketType !== 'Auction' && (
        <MobileBuySlot data-testid="order-buy">
          <BuyButton
            defaults={buyDefaults(item)}
            nft={nftId(item.collectionId, item.assetId)}
          />
        </MobileBuySlot>
      )}
    </MobileListCard>
  );
};

export default OrdersMobileCard;
