import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import { MobileListCard, MobileMetaItem } from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import React from 'react';
import { useColumnLabel } from './cells';
import { MarketplaceColumnKey } from './columns';
import {
  CardIdGroup,
  CardLine,
  CardNameSlot,
  CardTopRow,
  CardValue,
} from './styles';

const LINES: Array<[MarketplaceColumnKey, string]> = [
  ['owner', '9rem'],
  ['referral', '9rem'],
  ['referralFee', '2rem'],
  ['activeListings', '2rem'],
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

const MarketplacesMobileCardSkeleton: React.FC<{ index: number }> = ({
  index,
}) => {
  const label = useColumnLabel();

  return (
    <MobileListCard
      aria-busy="true"
      data-testid={`table-row-skeleton-${index}`}
    >
      <CardTopRow>
        <CardNameSlot>
          <Bar width="45%" />
        </CardNameSlot>
        <CardIdGroup>
          <Bar width="8.5rem" />
        </CardIdGroup>
      </CardTopRow>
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

export default MarketplacesMobileCardSkeleton;
