import CopyAction from '@/components/DataList/CopyAction';
import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import {
  AmountPrimary,
  BadgePill,
  NumericCell,
  RowActions,
  VisuallyHidden,
} from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import { Mono } from '@/styles/common';
import { parseAddress } from '@/utils/parseValues';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { MARKETPLACE_COLUMNS, MarketplaceColumnKey } from './columns';
import { displayName, EMPTY_MARKER } from './format';
import {
  AddressCellRow,
  IdCell,
  MarketplaceLink,
  OwnerAddressLink,
} from './styles';
import { formatFigure, listingsFigureFor } from './summaryFigures';
import { useOpenListings } from './useOpenListings';

export const ADDRESS_LENGTH = 12;

export const marketplaceHref = (id: string): string =>
  `/marketplace/${encodeURIComponent(id)}`;

export const OwnerBadge: React.FC = () => {
  const { t } = useTranslation(['marketPlaces']);
  const hint = t('marketPlaces:List.OwnerBadgeHint', {
    defaultValue: 'This referral address is also the owner',
  });
  return (
    <BadgePill $variant="neutral" data-testid="owner-badge">
      {t('marketPlaces:List.OwnerBadge', { defaultValue: 'Owner' })}
      <VisuallyHidden>{`, ${hint}`}</VisuallyHidden>
    </BadgePill>
  );
};

export const MarketplaceCell: React.FC<{ id: string; name?: string }> = ({
  id,
  name,
}) => {
  const shown = displayName(name, id);
  return (
    <MarketplaceLink
      href={marketplaceHref(id)}
      data-testid="marketplace-link"
      title={shown === id ? id : `${shown} · ${id}`}
    >
      {shown}
    </MarketplaceLink>
  );
};

export const MarketplaceIdCopy: React.FC<{ id: string }> = ({ id }) => {
  const { t } = useTranslation(['marketPlaces']);
  return (
    <CopyAction
      value={id}
      label={t('marketPlaces:Common.CopyId', {
        defaultValue: 'Copy marketplace ID',
      })}
      announcement={t('marketPlaces:Common.IdCopied', {
        defaultValue: 'Marketplace ID copied to clipboard',
      })}
    />
  );
};

export const IdCellContent: React.FC<{ id: string }> = ({ id }) => (
  <IdCell>
    <Mono>{id}</Mono>
    <RowActions>
      <MarketplaceIdCopy id={id} />
    </RowActions>
  </IdCell>
);

export const AddressCopy: React.FC<{
  address: string;
  role: 'owner' | 'referral';
}> = ({ address, role }) => {
  const { t } = useTranslation(['marketPlaces']);
  return role === 'owner' ? (
    <CopyAction
      value={address}
      label={t('marketPlaces:Common.CopyOwner', {
        defaultValue: 'Copy owner address',
      })}
      announcement={t('marketPlaces:Common.OwnerCopied', {
        defaultValue: 'Owner address copied to clipboard',
      })}
    />
  ) : (
    <CopyAction
      value={address}
      label={t('marketPlaces:Common.CopyReferral', {
        defaultValue: 'Copy referral address',
      })}
      announcement={t('marketPlaces:Common.ReferralCopied', {
        defaultValue: 'Referral address copied to clipboard',
      })}
    />
  );
};

export const AddressLine: React.FC<{ address: string }> = ({ address }) => (
  <OwnerAddressLink
    href={`/account/${address}`}
    title={address}
    data-testid="marketplace-address-link"
  >
    {parseAddress(address, ADDRESS_LENGTH)}
  </OwnerAddressLink>
);

export const OwnerCell: React.FC<{ address: string }> = ({ address }) => (
  <AddressCellRow>
    <AddressLine address={address} />
    <RowActions>
      <AddressCopy address={address} role="owner" />
    </RowActions>
  </AddressCellRow>
);

export const hasAddress = (address?: string): address is string =>
  typeof address === 'string' && address !== '';

export const ReferralCell: React.FC<{
  referral?: string;
  owner: string;
}> = ({ referral, owner }) => {
  if (!hasAddress(referral)) return <span>{EMPTY_MARKER}</span>;
  return (
    <AddressCellRow>
      <AddressLine address={referral} />
      {referral === owner && <OwnerBadge />}
      <RowActions>
        <AddressCopy address={referral} role="referral" />
      </RowActions>
    </AddressCellRow>
  );
};

export const ActiveListingsValue: React.FC<{ marketplaceId: string }> = ({
  marketplaceId,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const { data, pending } = useOpenListings();
  if (pending) {
    return (
      <>
        <Skeleton
          width="2rem"
          height="1em"
          containerCustomStyles={SKELETON_INLINE}
        />
        {HOLD_LINE}
      </>
    );
  }
  const figure = listingsFigureFor(data, marketplaceId);
  if (!figure?.atLeast) return <>{formatFigure(figure?.count)}</>;
  return (
    <>
      <span aria-hidden="true">{formatFigure(figure.count)}+</span>
      <VisuallyHidden>
        {t('marketPlaces:List.AtLeast', { count: figure.count })}
      </VisuallyHidden>
    </>
  );
};

export const ActiveListingsCell: React.FC<{ marketplaceId: string }> = ({
  marketplaceId,
}) => (
  <AmountPrimary>
    <NumericCell>
      <ActiveListingsValue marketplaceId={marketplaceId} />
    </NumericCell>
  </AmountPrimary>
);

export const useColumnLabel = (): ((key: MarketplaceColumnKey) => string) => {
  const { t } = useTranslation(['marketPlaces']);
  return key => {
    const column = MARKETPLACE_COLUMNS.find(c => c.key === key);
    return column ? t(column.i18nKey, { defaultValue: column.header }) : key;
  };
};
