import { CapContext, ShareValueLine } from '@/components/AssetsList/styles';
import AssetIdentity from '@/components/DataList/AssetIdentity';
import CopyAction from '@/components/DataList/CopyAction';
import ExplorerLink from '@/components/DataList/ExplorerLink';
import { formatShare } from '@/components/DataList/format';
import {
  IdentityCell,
  RowActions,
  ShareCell,
  ShareFill,
  ShareSegment,
  ShareTrack,
  ShareValue,
} from '@/components/DataList/styles';
import { IParsedITO, IRowSection } from '@/types';
import { formatAmount } from '@/utils/formatFunctions';
import { TFunction } from 'next-i18next';
import React from 'react';
import {
  assetHref,
  AvailabilityBadge,
  formatPrice,
  ItoAction,
  nowInSeconds,
} from './cells';
import { ITO_COLUMNS, ItoColumnKey } from './columns';
import {
  itoAvailability,
  priceFrom,
  pricesByCurrency,
  soldShare,
} from './model';
import { ActionCell, Muted, PriceCell, PriceValue, TypeText } from './styles';

/**
 * The shared Table calls `rowSections` with a header string to read the
 * layout; answering from here keeps the real builder off that path.
 */
export const COLUMN_LAYOUT: IRowSection[] = ITO_COLUMNS.map(() => ({
  element: () => null,
  span: 1,
}));

export interface IItoRowContext {
  t: TFunction;
  typeLabel: (assetType: string) => string;
  onParticipate: (ito: IParsedITO) => void;
}

export const soldCaption = (ito: IParsedITO): string =>
  `${formatAmount(ito.mintedAmount ?? 0)} / ${formatAmount(ito.maxAmount)} ${ito.ticker}`;

export const itoRowSections = (
  ito: IParsedITO | string,
  { t, typeLabel, onParticipate }: IItoRowContext,
): IRowSection[] => {
  if (typeof ito !== 'object' || ito === null) return COLUMN_LAYOUT;

  const { assetId, name, ticker, logo, verified, assetType, packData } = ito;
  const price = priceFrom(packData);
  const allPrices = pricesByCurrency(packData).map(formatPrice).join(' · ');
  const share = soldShare(ito);
  const minted = ito.mintedAmount ?? 0;

  const cells: Record<ItoColumnKey, IRowSection['element']> = {
    asset: () => (
      <IdentityCell>
        <AssetIdentity
          href={assetHref(assetId)}
          testId="ito-asset-link"
          name={name}
          assetId={assetId}
          ticker={ticker}
          logo={logo}
          verified={verified}
        />
        <RowActions>
          <CopyAction
            value={assetId}
            label={t('itos:List.CopyAssetId', {
              defaultValue: 'Copy asset ID',
            })}
            announcement={t('itos:List.AssetIdCopied', {
              defaultValue: 'Asset ID copied',
            })}
          />
          <ExplorerLink
            href={assetHref(assetId)}
            label={t('itos:List.OpenAsset', { defaultValue: 'Open asset' })}
            title={t('itos:List.OpenInNewTab', {
              defaultValue: 'Open in a new tab',
            })}
          />
        </RowActions>
      </IdentityCell>
    ),
    type: () => <TypeText>{typeLabel(assetType)}</TypeText>,
    price: () =>
      price ? (
        <PriceCell title={allPrices} data-testid="ito-price">
          <PriceValue>{formatPrice(price)}</PriceValue>
          {price.more > 0 && <Muted>+{price.more}</Muted>}
        </PriceCell>
      ) : (
        <PriceCell data-testid="ito-price">
          <Muted>{t('itos:List.NoPrice', { defaultValue: 'n/a' })}</Muted>
        </PriceCell>
      ),
    sold: () =>
      share === null ? (
        <ShareCell data-testid="ito-sold">
          <ShareValueLine>
            <ShareValue>
              {formatAmount(minted)} {ticker}
            </ShareValue>
            <CapContext>
              {t('itos:List.NoMaximum', { defaultValue: 'no maximum' })}
            </CapContext>
          </ShareValueLine>
        </ShareCell>
      ) : (
        <ShareCell data-testid="ito-sold">
          <ShareValueLine>
            <ShareValue>{formatShare(minted, ito.maxAmount)}</ShareValue>
            <CapContext>{soldCaption(ito)}</CapContext>
          </ShareValueLine>
          <ShareTrack aria-hidden="true">
            <ShareFill $delay={0}>
              {share > 0 && (
                <ShareSegment
                  $kind="liquid"
                  style={{ width: `${share * 100}%` }}
                />
              )}
            </ShareFill>
          </ShareTrack>
        </ShareCell>
      ),
    availability: () => (
      <AvailabilityBadge availability={itoAvailability(ito, nowInSeconds())} />
    ),
    action: () => (
      <ActionCell>
        <ItoAction ito={ito} onParticipate={onParticipate} />
      </ActionCell>
    ),
  };

  return ITO_COLUMNS.map(column => ({
    element: cells[column.key],
    span: 1,
  }));
};
