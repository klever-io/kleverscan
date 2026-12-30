import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import { MobileListCard, MobileMetaItem } from '@/components/DataList/styles';
import {
  CardLine,
  CardNameSlot,
  CardTopRow,
  CardValue,
} from '@/components/MarketplacesList/styles';
import Skeleton from '@/components/Skeleton';
import React from 'react';
import { useColumnLabel } from './cells';
import { OrderColumnKey } from './columns';
import { CardPriceRow } from './styles';

const LINES: Array<[OrderColumnKey, string]> = [
  ['type', '4.5rem'],
  ['seller', '9rem'],
  ['ends', '4.5rem'],
];

const Bar: React.FC<{ width: string }> = ({ width }) => (
  <>
    <Skeleton
      width={width}
      height="1em"
      containerCustomStyles={SKELETON_INLINE}
    />
    {HOLD_LINE}
  </>
);

const OrdersMobileCardSkeleton: React.FC<{ index: number }> = ({ index }) => {
  const label = useColumnLabel();

  return (
    <MobileListCard
      aria-busy="true"
      data-testid={`table-row-skeleton-${index}`}
    >
      <CardTopRow>
        <CardNameSlot>
          <Bar width="9rem" />
        </CardNameSlot>
        <Bar width="3.5rem" />
      </CardTopRow>

      <CardPriceRow>
        <MobileMetaItem>{label('price')}</MobileMetaItem>
        <strong>
          <Bar width="6rem" />
        </strong>
      </CardPriceRow>

      {LINES.map(([key, width]) => (
        <CardLine key={key}>
          <MobileMetaItem>{label(key)}</MobileMetaItem>
          <CardValue>
            <Bar width={width} />
          </CardValue>
        </CardLine>
      ))}
    </MobileListCard>
  );
};

export default OrdersMobileCardSkeleton;
