import { NUMBER_LOCALE } from '@/components/DataList/format';
import {
  Tile,
  TileLabel,
  TileSub,
  TileValue,
} from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import { useTranslation } from 'next-i18next';
import React, { PropsWithChildren } from 'react';
import { detailStatus, voteFigures } from './figures';
import {
  BarBody,
  BarSegment,
  BarTrack,
  ShareValue,
  ThresholdLabel,
  ThresholdMarker,
  VoteTiles,
} from './styles';

interface IVotesProps {
  loading: boolean;
  status: unknown;
  proposal?: Record<string, any>;
}

const NO_VALUE = '--';

const percentLabel = (share: number): string =>
  share.toLocaleString(NUMBER_LOCALE, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const isZero = (amount: string): boolean => /^0([.,]0+)?$/.test(amount);

const Votes: React.FC<PropsWithChildren<IVotesProps>> = ({
  loading,
  status,
  proposal,
  children,
}) => {
  const { t } = useTranslation(['proposals']);
  const waiting = loading || !proposal;
  const figures = voteFigures(waiting ? undefined : proposal);
  const value = (text: string) =>
    waiting ? <Skeleton width="6rem" height="1.5rem" /> : text;
  const sub = (text: string) =>
    waiting ? <Skeleton width="8rem" height="1rem" /> : text;

  const { yesShare, noShare } = figures;
  const hasShares = yesShare !== null && noShare !== null;
  // What is still needed only means something while voting is open.
  const needed =
    detailStatus(status).key === 'active' ? figures.neededToPass : null;
  const barLabel = hasShares
    ? t('proposals:Detail.BarAria', {
        yes: percentLabel(yesShare),
        no: percentLabel(noShare),
        threshold: figures.threshold,
      })
    : t('proposals:Detail.BarAriaNoData', { threshold: figures.threshold });

  return (
    <>
      <VoteTiles>
        <Tile>
          <TileLabel>{t('proposals:Detail.TotalVoted')}</TileLabel>
          <TileValue>{value(`${figures.total} KFI`)}</TileValue>
          <TileSub>
            {sub(
              figures.totalShare === null
                ? t('proposals:Detail.TotalVotedNoStake')
                : t('proposals:Detail.TotalVotedSub', {
                    share: percentLabel(figures.totalShare),
                    staked: figures.totalStakedLabel,
                  }),
            )}
          </TileSub>
        </Tile>
        <Tile>
          <TileLabel>{t('proposals:Detail.Yes')}</TileLabel>
          <ShareValue $variant="success">
            {value(
              figures.yesShare === null
                ? NO_VALUE
                : `${percentLabel(figures.yesShare)}%`,
            )}
          </ShareValue>
          <TileSub>{sub(`${figures.yes} KFI`)}</TileSub>
        </Tile>
        <Tile>
          <TileLabel>{t('proposals:Detail.No')}</TileLabel>
          <ShareValue $variant="danger">
            {value(
              figures.noShare === null
                ? NO_VALUE
                : `${percentLabel(figures.noShare)}%`,
            )}
          </ShareValue>
          <TileSub>{sub(`${figures.no} KFI`)}</TileSub>
        </Tile>
        <Tile>
          <TileLabel>{t('proposals:Detail.ToPass')}</TileLabel>
          <TileValue>{value(`${figures.threshold}%`)}</TileValue>
          <TileSub>
            {sub(
              needed === null
                ? NO_VALUE
                : isZero(needed)
                  ? t('proposals:Detail.ThresholdReached')
                  : t('proposals:Detail.NeededSub', { amount: needed }),
            )}
          </TileSub>
        </Tile>
      </VoteTiles>

      <BarBody>
        <ThresholdLabel>{t('proposals:Detail.PassThreshold')}</ThresholdLabel>
        <BarTrack role="img" aria-label={barLabel} data-testid="vote-bar">
          {hasShares && !waiting && (
            <>
              <BarSegment
                $variant="success"
                $width={figures.yesWidth}
                data-testid="vote-bar-yes"
              />
              <BarSegment
                $variant="danger"
                $width={figures.noWidth}
                data-testid="vote-bar-no"
              />
            </>
          )}
        </BarTrack>
        <ThresholdMarker aria-hidden="true" />
      </BarBody>

      {children}
    </>
  );
};

export default Votes;
