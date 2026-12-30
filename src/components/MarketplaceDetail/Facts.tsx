import {
  FactLabel,
  FactRow,
  FactsCard,
  FactsTab,
  FactsTabs,
  FactValue,
  FactValueRow,
} from '@/components/BlockDetail/styles';
import CopyAction from '@/components/DataList/CopyAction';
import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import { OwnerBadge } from '@/components/MarketplacesList/cells';
import {
  EMPTY_MARKER,
  referralFee,
} from '@/components/MarketplacesList/format';
import { formatFigure } from '@/components/MarketplacesList/summaryFigures';
import { useActiveListings } from './useActiveListings';
import Skeleton from '@/components/Skeleton';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { AddressValueRow, FactAddress, FactId, FactLink } from './styles';

export interface IMarketplaceFacts {
  id: string;
  name?: string | null;
  ownerAddress: string;
  referralAddress?: string | null;
  referralPercentage?: number | null;
}

const AddressFact: React.FC<{
  label: string;
  address?: string;
  copyLabel: string;
  announcement: string;
  badge?: React.ReactNode;
}> = ({ label, address, copyLabel, announcement, badge }) => (
  <FactRow>
    <FactLabel>{label}</FactLabel>
    <AddressValueRow>
      {address ? (
        <>
          <FactAddress title={address}>
            <FactLink href={`/account/${address}`}>{address}</FactLink>
          </FactAddress>
          <CopyAction
            value={address}
            label={copyLabel}
            announcement={announcement}
          />
          {badge}
        </>
      ) : (
        <FactValue>{EMPTY_MARKER}</FactValue>
      )}
    </AddressValueRow>
  </FactRow>
);

const ActiveListingsFact: React.FC<{ id: string }> = ({ id }) => {
  const { count, pending } = useActiveListings(id);
  return pending ? (
    <>
      <Skeleton
        width="2rem"
        height="1em"
        containerCustomStyles={SKELETON_INLINE}
      />
      {HOLD_LINE}
    </>
  ) : (
    <>{formatFigure(count)}</>
  );
};

const MarketplaceFacts: React.FC<IMarketplaceFacts> = ({
  id,
  name,
  ownerAddress,
  referralAddress,
  referralPercentage,
}) => {
  const { t } = useTranslation(['marketPlaces']);
  const hasReferral =
    typeof referralAddress === 'string' && referralAddress !== '';

  return (
    <FactsCard
      aria-label={t('marketPlaces:Detail.Aria')}
      data-testid="marketplace-overview"
    >
      <FactsTabs>
        <FactsTab as="h2" $selected>
          {t('marketPlaces:Detail.Overview')}
        </FactsTab>
      </FactsTabs>

      <FactRow>
        <FactLabel>{t('marketPlaces:Detail.Name')}</FactLabel>
        <FactValue>
          {(typeof name === 'string' && name.trim()) || EMPTY_MARKER}
        </FactValue>
      </FactRow>

      <FactRow>
        <FactLabel>{t('marketPlaces:Detail.Id')}</FactLabel>
        <FactValueRow>
          <FactId title={id}>{id}</FactId>
          <CopyAction
            value={id}
            label={t('marketPlaces:Common.CopyId')}
            announcement={t('marketPlaces:Common.IdCopied')}
          />
        </FactValueRow>
      </FactRow>

      <AddressFact
        label={t('marketPlaces:Detail.Owner')}
        address={ownerAddress}
        copyLabel={t('marketPlaces:Common.CopyOwner')}
        announcement={t('marketPlaces:Common.OwnerCopied')}
      />

      <AddressFact
        label={t('marketPlaces:Detail.Referral')}
        address={hasReferral ? referralAddress : undefined}
        copyLabel={t('marketPlaces:Common.CopyReferral')}
        announcement={t('marketPlaces:Common.ReferralCopied')}
        badge={referralAddress === ownerAddress ? <OwnerBadge /> : undefined}
      />

      <FactRow>
        <FactLabel>{t('marketPlaces:Detail.ReferralFee')}</FactLabel>
        <FactValue>{referralFee(referralPercentage ?? undefined)}</FactValue>
      </FactRow>

      <FactRow>
        <FactLabel>{t('marketPlaces:Detail.ActiveListings')}</FactLabel>
        <FactValue>
          <ActiveListingsFact id={id} />
        </FactValue>
      </FactRow>
    </FactsCard>
  );
};

export default MarketplaceFacts;
