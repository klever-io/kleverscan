import ExplainedBadge from '@/components/DataList/ExplainedBadge';
import { BadgeVariant } from '@/components/DataList/styles';
import { useExtension } from '@/contexts/extension';
import { IParsedITO } from '@/types';
import { formatAmount } from '@/utils/formatFunctions';
import { useTranslation } from 'next-i18next';
import React from 'react';
import {
  currencyTicker,
  exactSmallPrice,
  IItoPrice,
  ItoAvailability,
  itoAvailability,
} from './model';
import { ActionPillButton, ActionPillLink, AvailabilityLabel } from './styles';

export const assetHref = (assetId: string): string =>
  `/asset/${assetId}?reference=ito`;

export const formatPrice = (price: IItoPrice): string =>
  `${exactSmallPrice(price.amount, price.precision) ?? formatAmount(price.amount)} ${currencyTicker(price.currency)}`;

export const nowInSeconds = (): number => Math.floor(Date.now() / 1000);

const TYPE_KEYS: Record<string, { key: string; fallback: string }> = {
  Fungible: { key: 'itos:List.Fungible', fallback: 'Fungible' },
  NonFungible: { key: 'itos:List.Nft', fallback: 'NFT' },
  SemiFungible: { key: 'itos:List.Sft', fallback: 'SFT' },
};

export const useAssetTypeLabel = (): ((assetType: string) => string) => {
  const { t } = useTranslation(['itos']);
  return assetType => {
    const entry = TYPE_KEYS[assetType];
    return entry ? t(entry.key, { defaultValue: entry.fallback }) : assetType;
  };
};

const AVAILABILITY: Record<
  ItoAvailability,
  { variant: BadgeVariant; label: string; fallback: string; hint: string }
> = {
  public: {
    variant: 'success',
    label: 'itos:List.Public',
    fallback: 'Public',
    hint: 'Anyone can buy from this offering.',
  },
  whitelist: {
    variant: 'warning',
    label: 'itos:List.WhitelistOnly',
    fallback: 'Whitelist only',
    hint: 'Only wallets on the whitelist can buy right now.',
  },
  upcoming: {
    variant: 'neutral',
    label: 'itos:List.Upcoming',
    fallback: 'Not open yet',
    hint: 'This offering has not started yet.',
  },
  soldOut: {
    variant: 'neutral',
    label: 'itos:List.SoldOut',
    fallback: 'Sold out',
    hint: 'The full offered amount has been sold.',
  },
  notOnSale: {
    variant: 'neutral',
    label: 'itos:List.NotOnSale',
    fallback: 'Not on sale',
    hint: 'This offering has no packs to buy.',
  },
  ended: {
    variant: 'neutral',
    label: 'itos:List.Ended',
    fallback: 'Ended',
    hint: 'This offering has closed.',
  },
};

export const AvailabilityBadge: React.FC<{
  availability: ItoAvailability;
}> = ({ availability }) => {
  const { t } = useTranslation(['itos']);
  const { variant, label, fallback, hint } = AVAILABILITY[availability];
  return (
    <ExplainedBadge
      variant={variant}
      msg={t(`${label}Hint`, { defaultValue: hint })}
    >
      <AvailabilityLabel
        data-testid="ito-availability"
        data-availability={availability}
      >
        {t(label, { defaultValue: fallback })}
      </AvailabilityLabel>
    </ExplainedBadge>
  );
};

export interface IItoActionProps {
  ito: IParsedITO;
  onParticipate: (ito: IParsedITO) => void;
}

/**
 * A component rather than logic in the row builder: it reads the wallet
 * context, and the table calls `element` as a plain function.
 */
export const ItoAction: React.FC<IItoActionProps> = ({
  ito,
  onParticipate,
}) => {
  const { t } = useTranslation(['itos']);
  const { walletAddress } = useExtension();
  const availability = itoAvailability(ito, nowInSeconds());
  const buyable = availability === 'public' || availability === 'whitelist';
  // The chain checks the list only while the whitelist is in force.
  const admitted =
    availability !== 'whitelist' ||
    (!!walletAddress &&
      !!ito.whitelistInfo?.some(info => info.address === walletAddress));

  if (buyable && admitted) {
    return (
      <ActionPillButton
        type="button"
        data-testid="ito-participate"
        onClick={() => onParticipate(ito)}
      >
        {t('itos:List.Participate', { defaultValue: 'Participate' })}
      </ActionPillButton>
    );
  }
  return (
    <ActionPillLink
      href={assetHref(ito.assetId)}
      data-testid="ito-view-asset"
      $secondary
    >
      {t('itos:List.ViewAsset', { defaultValue: 'View Asset' })}
    </ActionPillLink>
  );
};
