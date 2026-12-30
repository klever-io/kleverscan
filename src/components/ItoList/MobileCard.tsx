import { MobileCapCaption, MobileCapRow } from '@/components/AssetsList/styles';
import { formatShare } from '@/components/DataList/format';
import {
  AssetName,
  IdentityLink,
  MobileListCard,
  MobileMetaItem,
  MobileMetaRow,
  MobileTopRow,
  MobileTotalRow,
  RowActions,
  ShareFill,
  ShareSegment,
  ShareTrack,
  TickerBadge,
} from '@/components/DataList/styles';
import AssetLogo from '@/components/Logo/AssetLogo';
import { IParsedITO } from '@/types';
import { formatAmount } from '@/utils/formatFunctions';
import { useTranslation } from 'next-i18next';
import React from 'react';
import {
  assetHref,
  AvailabilityBadge,
  formatPrice,
  ItoAction,
  nowInSeconds,
  useAssetTypeLabel,
} from './cells';
import { itoAvailability, priceFrom, soldShare } from './model';
import { soldCaption } from './rows';

export interface IItoMobileCardExtras {
  onParticipate: (ito: IParsedITO) => void;
}

export interface IItoMobileCardProps extends IItoMobileCardExtras {
  item: IParsedITO;
  index: number;
}

const ItoMobileCard: React.FC<IItoMobileCardProps> = ({
  item: ito,
  index,
  onParticipate,
}) => {
  const { t } = useTranslation(['itos']);
  const typeLabel = useAssetTypeLabel();
  const { assetId, name, ticker, logo, verified, assetType, packData } = ito;
  const price = priceFrom(packData);
  const share = soldShare(ito);
  const minted = ito.mintedAmount ?? 0;

  return (
    <MobileListCard data-testid={`table-row-${index}`}>
      <MobileTopRow>
        <IdentityLink
          href={assetHref(assetId)}
          data-testid="ito-asset-link"
          title={name}
        >
          <AssetLogo
            logo={logo}
            ticker={ticker}
            name={name}
            verified={verified}
            size={32}
          />
          <AssetName>{name}</AssetName>
          <TickerBadge $variant="contract">{assetId}</TickerBadge>
        </IdentityLink>
        <RowActions>
          <AvailabilityBadge
            availability={itoAvailability(ito, nowInSeconds())}
          />
        </RowActions>
      </MobileTopRow>
      <MobileTotalRow>
        <MobileMetaItem>
          {t('itos:Table.Sold', { defaultValue: 'Sold' })}
        </MobileMetaItem>
        <MobileCapRow>
          {share === null ? (
            <>
              {/* Invisible: it only holds the line at the height of a row that
                  has a bar, so every card is the same size. */}
              <ShareTrack aria-hidden="true" style={{ visibility: 'hidden' }} />
              <MobileCapCaption>
                {t('itos:List.NoMaximum', { defaultValue: 'no maximum' })}
              </MobileCapCaption>
            </>
          ) : (
            <>
              <ShareTrack aria-hidden="true">
                <ShareFill $delay={Math.min(index, 15) * 20}>
                  {share > 0 && (
                    <ShareSegment
                      $kind="liquid"
                      style={{ width: `${share * 100}%` }}
                    />
                  )}
                </ShareFill>
              </ShareTrack>
              <MobileCapCaption>{soldCaption(ito)}</MobileCapCaption>
            </>
          )}
        </MobileCapRow>
        <strong data-testid="ito-sold">
          {share === null
            ? `${formatAmount(minted)} ${ticker}`
            : formatShare(minted, ito.maxAmount)}
        </strong>
      </MobileTotalRow>
      <MobileMetaRow>
        <MobileMetaItem data-testid="ito-price">
          {typeLabel(assetType)}
          {' · '}
          {price
            ? t('itos:List.FromPrice', {
                defaultValue: 'from {{price}}',
                price: `${formatPrice(price)}${price.more > 0 ? ` +${price.more}` : ''}`,
              })
            : t('itos:List.NoPriceSet', { defaultValue: 'no price set' })}
        </MobileMetaItem>
        <ItoAction ito={ito} onParticipate={onParticipate} />
      </MobileMetaRow>
    </MobileListCard>
  );
};

export default ItoMobileCard;
