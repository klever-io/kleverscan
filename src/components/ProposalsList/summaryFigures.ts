import { formatShare } from '@/components/DataList/format';

export interface IProposalCounts {
  total?: number | null;
  active?: number | null;
  approved?: number | null;
  denied?: number | null;
}

export type ProposalSegmentKey = 'active' | 'approved' | 'denied' | 'other';

interface IProposalSegment {
  key: ProposalSegmentKey;
  count: number;
}

interface IProposalSummary {
  tiles: {
    total?: number;
    active?: number;
    approved?: number;
    denied?: number;
  };
  shares: { active: string; approved: string; denied: string };
  segments: IProposalSegment[];
}

export const PROPOSAL_RETRY_MS = 30_000;

/** All four counts in: the one definition staleTime and the retry share. */
export const proposalFiguresComplete = (
  data: IProposalCounts | undefined,
): boolean =>
  data !== undefined &&
  [data.total, data.active, data.approved, data.denied].every(
    value => typeof value === 'number',
  );

const clean = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;

export const proposalSummary = (counts: IProposalCounts): IProposalSummary => {
  const total = clean(counts.total);
  const active = clean(counts.active);
  const approved = clean(counts.approved);
  const denied = clean(counts.denied);
  const parts = { active, approved, denied };
  const sum = (active ?? 0) + (approved ?? 0) + (denied ?? 0);

  // The four figures come from separate calls; a lagging total must not draw
  // a bar wider than itself or shares above 100%.
  const base = total === undefined ? undefined : Math.max(total, sum);
  const share = (part: number | undefined) =>
    part === undefined || base === undefined ? '--' : formatShare(part, base);

  const segments: IProposalSegment[] = [];
  if (base !== undefined) {
    (['active', 'approved', 'denied'] as const).forEach(key => {
      const count = parts[key];
      if (count) segments.push({ key, count });
    });
    // Without all three counts the rest is unknown, not "other".
    const known = [active, approved, denied].every(n => n !== undefined);
    if (known && base - sum > 0)
      segments.push({ key: 'other', count: base - sum });
  }

  return {
    tiles: { total, active, approved, denied },
    shares: {
      active: share(active),
      approved: share(approved),
      denied: share(denied),
    },
    segments,
  };
};
