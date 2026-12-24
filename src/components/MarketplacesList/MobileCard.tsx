import { MobileListCard, MobileMetaItem } from '@/components/DataList/styles';
import { IMarketplace } from '@/types/marketplaces';
import React from 'react';
import {
  ActiveListingsValue,
  AddressCopy,
  AddressLine,
  hasAddress,
  marketplaceHref,
  MarketplaceIdCopy,
  OwnerBadge,
  useColumnLabel,
} from './cells';
import { displayName, EMPTY_MARKER, referralFee } from './format';
import {
  CardIdGroup,
  CardLine,
  CardTopRow,
  CardValue,
  MobileNameLink,
} from './styles';

export interface IMarketplacesMobileCardProps {
  item: IMarketplace;
  index: number;
}

const MarketplacesMobileCard: React.FC<IMarketplacesMobileCardProps> = ({
  item,
  index,
}) => {
  const label = useColumnLabel();
  const { id, name, ownerAddress, referralAddress, referralPercentage } = item;
  const shown = displayName(name, id);

  return (
    <MobileListCard data-testid={`table-row-${index}`}>
      <CardTopRow>
        <MobileNameLink
          href={marketplaceHref(id)}
          data-testid="marketplace-link"
          title={shown === id ? id : `${shown} · ${id}`}
        >
          {shown}
        </MobileNameLink>
        <CardIdGroup>
          {id}
          <MarketplaceIdCopy id={id} />
        </CardIdGroup>
      </CardTopRow>

      <CardLine>
        <MobileMetaItem>{label('owner')}</MobileMetaItem>
        <CardValue>
          <AddressLine address={ownerAddress} />
          <AddressCopy address={ownerAddress} role="owner" />
        </CardValue>
      </CardLine>

      <CardLine>
        <MobileMetaItem>{label('referral')}</MobileMetaItem>
        <CardValue>
          {hasAddress(referralAddress) ? (
            <>
              <AddressLine address={referralAddress} />
              {referralAddress === ownerAddress && <OwnerBadge />}
              <AddressCopy address={referralAddress} role="referral" />
            </>
          ) : (
            EMPTY_MARKER
          )}
        </CardValue>
      </CardLine>

      <CardLine>
        <MobileMetaItem>{label('referralFee')}</MobileMetaItem>
        <CardValue>{referralFee(referralPercentage)}</CardValue>
      </CardLine>

      <CardLine>
        <MobileMetaItem>{label('activeListings')}</MobileMetaItem>
        <CardValue>
          <ActiveListingsValue marketplaceId={id} />
        </CardValue>
      </CardLine>
    </MobileListCard>
  );
};

export default MarketplacesMobileCard;
