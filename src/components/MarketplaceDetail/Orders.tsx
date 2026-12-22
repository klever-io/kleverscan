import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import Table, { ITable } from '@/components/Table';
import { marketplaceOrdersCall } from '@/services/requests/marketplace';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { ORDER_COLUMNS, RIGHT_ALIGNED_COLUMNS } from './columns';
import OrdersMobileCard, { IOrdersMobileCardExtras } from './MobileCard';
import OrdersMobileCardSkeleton from './MobileCardSkeleton';
import { orderRowSections } from './rows';
import { useNowSeconds } from './useNowSeconds';
import {
  ORDERS_ROW_MIN_WIDTH,
  OrdersHeading,
  OrdersIntro,
  OrdersSection,
  OrdersSub,
  OrdersTableWrapper,
} from './styles';

export const ORDERS_CLOCK_INTERVAL_MS = 30_000;

const SKELETON_WIDTHS = ['70%', '60%', '75%', '55%', '45%', '65%', '50%'];

// Module level: the table renders it as a component, and one built per
// render would remount on every refetch.
const OrdersTitle: React.FC = () => {
  const { t } = useTranslation(['marketPlaces']);
  return (
    <OrdersIntro>
      <OrdersHeading>{t('marketPlaces:Orders.Heading')}</OrdersHeading>
      <OrdersSub>{t('marketPlaces:Orders.Sub')}</OrdersSub>
    </OrdersIntro>
  );
};

const MarketplaceOrders: React.FC<{ marketplaceId: string }> = ({
  marketplaceId,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const translated = useColumnHeaders(ORDER_COLUMNS);
  const header = translated.map((heading, index) =>
    ORDER_COLUMNS[index].key === 'action' ? '' : heading,
  );
  const nowSeconds = useNowSeconds(ORDERS_CLOCK_INTERVAL_MS);

  const tableProps: ITable<IOrdersMobileCardExtras> = {
    type: 'marketplaces',
    header,
    rowSections: (order: IMarketplaceOrderRow | string) =>
      orderRowSections(order, { nowSeconds }),
    dataName: 'orders',
    request: (page, limit) => marketplaceOrdersCall(marketplaceId, page, limit),
    Filters: OrdersTitle,
    MobileCard: OrdersMobileCard,
    MobileCardSkeleton: OrdersMobileCardSkeleton,
    mobileCardProps: { nowSeconds },
    singleLineSkeleton: true,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
    skeletonWidths: SKELETON_WIDTHS,
    cardBreakpoint: ORDERS_ROW_MIN_WIDTH,
    emptyMessage: t('marketPlaces:Orders.Empty'),
  };

  return (
    <OrdersSection data-testid="marketplace-orders">
      <OrdersTableWrapper>
        <Table {...tableProps} />
      </OrdersTableWrapper>
    </OrdersSection>
  );
};

export default MarketplaceOrders;
