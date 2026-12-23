import { NUMBER_LOCALE, formatShare } from '@/components/DataList/format';
import { HOLD_LINE, SKELETON_INLINE } from '@/components/DataList/loadingText';
import {
  DistBar,
  DistSegment,
  LegendDot,
  LegendItem,
  LegendRow,
  Tile,
  TileLabel,
  TileSub,
  TileValue,
  TilesGrid,
} from '@/components/DataList/styles';
import { useDeferred } from '@/components/DataList/useDeferred';
import Skeleton from '@/components/Skeleton';
import {
  requestProposalCounts,
  requestProposalTotal,
} from '@/services/requests/proposals';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { DefaultTheme, useTheme } from 'styled-components';
import {
  ProposalSegmentKey,
  proposalFiguresComplete,
  proposalSummary,
  PROPOSAL_RETRY_MS,
  type IProposalCounts,
} from './summaryFigures';
import {
  ProposalsSummaryCard,
  SummaryDivider,
  SummaryExplanation,
} from './styles';

/** Chain-wide totals that move a few times a month. */
const FIGURE_CACHE = { gcTime: 15 * 60_000 };

export const fetchProposalFigures = async (): Promise<IProposalCounts> => {
  const [counts, total] = await Promise.all([
    requestProposalCounts(),
    requestProposalTotal(),
  ]);
  const figures = { total, ...counts };
  // Thrown so the query errors instead of caching an all-empty card.
  if (Object.values(figures).every(value => value === undefined)) {
    throw new Error('No proposal figures arrived');
  }
  return figures;
};

// The palette of the Blocks and Transactions bars: violet for the open share,
// their green and red for the two outcomes, the muted grey for the remainder.
const SEGMENT_COLOR: Record<
  ProposalSegmentKey,
  (theme: DefaultTheme) => string
> = {
  active: theme => theme.violet,
  approved: theme => theme.green,
  denied: theme => (theme.dark ? '#FF4465' : theme.red),
  other: theme => theme.blueGray500,
};

const segmentColor = (theme: DefaultTheme, key: ProposalSegmentKey): string =>
  SEGMENT_COLOR[key](theme);

const TILE_KEYS = ['total', 'active', 'approved', 'denied'] as const;

const TileLabels: React.FC<{ tile: (typeof TILE_KEYS)[number] }> = ({
  tile,
}) => {
  const { t } = useTranslation(['proposals']);
  const labels = {
    total: t('proposals:List.TileProposals', { defaultValue: 'Proposals' }),
    active: t('proposals:List.StatusActive', { defaultValue: 'Active' }),
    approved: t('proposals:List.StatusApproved', { defaultValue: 'Approved' }),
    denied: t('proposals:List.StatusDenied', { defaultValue: 'Denied' }),
  };
  return <TileLabel>{labels[tile]}</TileLabel>;
};

const Explanation: React.FC = () => {
  const { t } = useTranslation(['proposals']);
  return (
    <SummaryDivider>
      <SummaryExplanation>{t('proposals:ProposalsInfo')}</SummaryExplanation>
    </SummaryDivider>
  );
};

const ProposalsSummaryLoading: React.FC<{ label: string }> = ({ label }) => (
  <ProposalsSummaryCard
    aria-busy="true"
    aria-label={label}
    data-testid="proposals-summary-loading"
  >
    <TilesGrid>
      {TILE_KEYS.map(tile => (
        <Tile key={tile} data-testid="summary-tile-placeholder">
          <TileLabels tile={tile} />
          <TileValue>
            {HOLD_LINE}
            <Skeleton
              width="2.5rem"
              height="1.25rem"
              containerCustomStyles={SKELETON_INLINE}
            />
          </TileValue>
          <TileSub>
            {HOLD_LINE}
            <Skeleton
              width="6rem"
              height="0.75rem"
              containerCustomStyles={SKELETON_INLINE}
            />
          </TileSub>
        </Tile>
      ))}
    </TilesGrid>
    <DistBar aria-hidden="true">
      <Skeleton width="100%" height="0.5rem" />
    </DistBar>
    <LegendRow aria-hidden="true">
      {Array.from({ length: 3 }, (unused, index) => (
        <Skeleton
          key={index}
          width="6.5rem"
          height="1lh"
          containerCustomStyles={{ fontSize: '0.75rem' }}
        />
      ))}
    </LegendRow>
    <Explanation />
  </ProposalsSummaryCard>
);

const ProposalsSummary: React.FC = () => {
  const { t } = useTranslation(['proposals']);
  const theme = useTheme();
  const deferred = useDeferred();
  const label = t('proposals:List.SummaryAria', {
    defaultValue: 'Proposal statistics',
  });

  const { data, isPending } = useQuery({
    queryKey: ['proposalsSummary'],
    queryFn: fetchProposalFigures,
    enabled: deferred,
    // A failed count caches as undefined inside a "successful" answer, so an
    // incomplete result is stale at once and retried on a short interval.
    staleTime: query =>
      proposalFiguresComplete(query.state.data) ? 15 * 60_000 : 0,
    refetchInterval: query =>
      proposalFiguresComplete(query.state.data) ? false : PROPOSAL_RETRY_MS,
    // The interval is the retry: the default three on top of it sent 16
    // requests per cycle at an API that was already rate limiting.
    retry: false,
    ...FIGURE_CACHE,
  });

  if (isPending) return <ProposalsSummaryLoading label={label} />;

  const { tiles, shares, segments } = proposalSummary(data ?? {});
  const base = segments.reduce((sum, segment) => sum + segment.count, 0);
  const segmentLabel = (key: ProposalSegmentKey): string =>
    ({
      active: t('proposals:List.StatusActive', { defaultValue: 'Active' }),
      approved: t('proposals:List.StatusApproved', {
        defaultValue: 'Approved',
      }),
      denied: t('proposals:List.StatusDenied', { defaultValue: 'Denied' }),
      other: t('proposals:List.LegendOther', { defaultValue: 'Other' }),
    })[key];
  const barLabel = t('proposals:List.BarAria', {
    defaultValue: 'Proposal outcomes: {{parts}}',
    parts: segments
      .map(
        segment =>
          `${segmentLabel(segment.key)} ${formatShare(segment.count, base)}`,
      )
      .join(', '),
  });

  const value = (figure: number | undefined): string =>
    figure === undefined ? '--' : figure.toLocaleString(NUMBER_LOCALE);
  const shareSub = (share: string): string =>
    share === '--'
      ? HOLD_LINE
      : t('proposals:List.SubShareOfAll', {
          defaultValue: '{{share}} of all proposals',
          share,
        });

  const subs = {
    total:
      tiles.total === undefined
        ? HOLD_LINE
        : t('proposals:List.SubSinceLaunch', {
            defaultValue: 'since network launch',
          }),
    active:
      tiles.active === undefined
        ? HOLD_LINE
        : t('proposals:List.SubOpenForVoting', {
            defaultValue: 'open for voting',
          }),
    approved: shareSub(shares.approved),
    denied: shareSub(shares.denied),
  };

  return (
    <ProposalsSummaryCard aria-label={label} data-testid="proposals-summary">
      <TilesGrid>
        {TILE_KEYS.map(tile => (
          <Tile key={tile} data-testid={`summary-tile-${tile}`}>
            <TileLabels tile={tile} />
            <TileValue>{value(tiles[tile])}</TileValue>
            <TileSub title={subs[tile] === HOLD_LINE ? undefined : subs[tile]}>
              {subs[tile]}
            </TileSub>
          </Tile>
        ))}
      </TilesGrid>

      <DistBar role="img" aria-label={barLabel} data-testid="proposals-bar">
        {segments.map((segment, index) => (
          <DistSegment
            key={segment.key}
            data-segment={segment.key}
            $color={segmentColor(theme, segment.key)}
            $delay={index * 60}
            $dimmed={segment.key === 'other'}
            style={{ width: `${(segment.count / base) * 100}%` }}
            aria-hidden="true"
          />
        ))}
      </DistBar>
      <LegendRow>
        {segments.map(segment => (
          <LegendItem
            key={segment.key}
            $dimmed={segment.key === 'other'}
            data-testid={`legend-${segment.key}`}
          >
            <LegendDot $color={segmentColor(theme, segment.key)} />
            {segmentLabel(segment.key)}
            <strong>{formatShare(segment.count, base)}</strong>
          </LegendItem>
        ))}
      </LegendRow>

      <Explanation />
    </ProposalsSummaryCard>
  );
};

export default ProposalsSummary;
