import CopyAction from '@/components/DataList/CopyAction';
import {
  AmountPrimary,
  BadgePill,
  BadgeVariant,
  NumericCell,
  RowActions,
} from '@/components/DataList/styles';
import { AddressLine } from '@/components/MarketplacesList/cells';
import { EMPTY_MARKER } from '@/components/MarketplacesList/format';
import { AddressCellRow } from '@/components/MarketplacesList/styles';
import { CustomFieldWrapper } from '@/components/Table/styles';
import Tooltip from '@/components/Tooltip';
import {
  MarketplaceOrderState,
  orderState,
} from '@/services/requests/marketplace/orderStatus';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import { formatDateWithSeconds } from '@/utils/formatFunctions';
import { useTranslation } from 'next-i18next';
import React from 'react';
import BuyCell from './BuyCell';
import { ORDER_COLUMNS, OrderColumnKey } from './columns';
import {
  AMOUNT_LABEL_KEYS,
  displayAmount,
  endsKey,
  endsLabel,
  nftHref,
  nftId,
  orderTypeLabelKey,
  priceDigits,
  STATE_LABEL_KEYS,
} from './format';
import { NftLink, PriceLabel, PriceStack } from './styles';

export const STATE_VARIANTS: Record<MarketplaceOrderState, BadgeVariant> = {
  open: 'success',
  expired: 'neutral',
  ended: 'accent',
  sold: 'accent',
  canceled: 'neutral',
};

export const useEndsText = (): ((
  endTime: number,
  nowSeconds: number,
  state?: MarketplaceOrderState,
) => string) => {
  const { t } = useTranslation(['marketPlaces']);
  return (endTime, nowSeconds, state) => {
    if (state === 'sold' || state === 'canceled') return EMPTY_MARKER;
    const label = endsLabel(endTime, nowSeconds);
    if (label.kind === 'unknown') return EMPTY_MARKER;
    return t(`marketPlaces:${endsKey(label)}`, { count: label.value });
  };
};

export const useTypeText = (): ((marketType: string) => string) => {
  const { t } = useTranslation(['marketPlaces']);
  return marketType => {
    const key = orderTypeLabelKey(marketType);
    return key ? t(`marketPlaces:${key}`) : marketType;
  };
};

export const useStatusText = (): ((state: MarketplaceOrderState) => string) => {
  const { t } = useTranslation(['marketPlaces']);
  return state => t(`marketPlaces:${STATE_LABEL_KEYS[state]}`);
};

export const priceText = (order: IMarketplaceOrderRow): string => {
  const { amount } = displayAmount(order);
  const digits =
    amount === undefined ? undefined : priceDigits(amount, order.precision);
  return digits === undefined ? EMPTY_MARKER : `${digits} ${order.currencyId}`;
};

export const PriceCell: React.FC<{ order: IMarketplaceOrderRow }> = ({
  order,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const { kind } = displayAmount(order);
  return (
    <AmountPrimary>
      <PriceStack data-testid="order-price">
        {kind !== 'price' && (
          <PriceLabel>
            {t(`marketPlaces:${AMOUNT_LABEL_KEYS[kind]}`)}
          </PriceLabel>
        )}{' '}
        <NumericCell>{priceText(order)}</NumericCell>
      </PriceStack>
    </AmountPrimary>
  );
};

export const NftCell: React.FC<{ collectionId: string; assetId: string }> = ({
  collectionId,
  assetId,
}) => (
  <NftLink
    href={nftHref(collectionId, assetId)}
    title={nftId(collectionId, assetId)}
    data-testid="order-nft-link"
  >
    {nftId(collectionId, assetId)}
  </NftLink>
);

export const SellerCopy: React.FC<{ address: string }> = ({ address }) => {
  const { t } = useTranslation(['marketPlaces']);
  return (
    <CopyAction
      value={address}
      label={t('marketPlaces:Orders.Common.CopySeller')}
      announcement={t('marketPlaces:Orders.Common.SellerCopied')}
    />
  );
};

export const SellerCell: React.FC<{ address: string }> = ({ address }) => (
  <AddressCellRow>
    <AddressLine address={address} />
    <RowActions>
      <SellerCopy address={address} />
    </RowActions>
  </AddressCellRow>
);

export const EndsCell: React.FC<{
  endTime: number;
  nowSeconds: number;
  state?: MarketplaceOrderState;
}> = ({ endTime, nowSeconds, state }) => {
  const text = useEndsText()(endTime, nowSeconds, state);
  if (text === EMPTY_MARKER) {
    return <span data-testid="order-ends">{EMPTY_MARKER}</span>;
  }
  return (
    <Tooltip msg={formatDateWithSeconds(endTime)} focusable>
      <CustomFieldWrapper data-testid="order-ends">{text}</CustomFieldWrapper>
    </Tooltip>
  );
};

export const StatusBadge: React.FC<{ state: MarketplaceOrderState }> = ({
  state,
}) => {
  const text = useStatusText()(state);
  return (
    <BadgePill $variant={STATE_VARIANTS[state]} data-testid="order-status">
      {text}
    </BadgePill>
  );
};

export const TypeText: React.FC<{ marketType: string }> = ({ marketType }) => (
  <>{useTypeText()(marketType)}</>
);

export const orderCells = (
  order: IMarketplaceOrderRow,
  nowSeconds: number,
): Record<OrderColumnKey, () => React.ReactNode> => ({
  nft: () => (
    <NftCell collectionId={order.collectionId} assetId={order.assetId} />
  ),
  type: () => <TypeText marketType={order.marketType} />,
  seller: () => <SellerCell address={order.ownerAddress} />,
  ends: () => (
    <EndsCell
      endTime={order.endTime}
      nowSeconds={nowSeconds}
      state={orderState(order, nowSeconds)}
    />
  ),
  status: () => <StatusBadge state={orderState(order, nowSeconds)} />,
  price: () => <PriceCell order={order} />,
  action: () => <BuyCell order={order} nowSeconds={nowSeconds} />,
});

export const useColumnLabel = (): ((key: OrderColumnKey) => string) => {
  const { t } = useTranslation(['marketPlaces']);
  return key => {
    const column = ORDER_COLUMNS.find(c => c.key === key);
    return column ? t(column.i18nKey, { defaultValue: column.header }) : key;
  };
};
