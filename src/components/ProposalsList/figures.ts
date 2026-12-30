import { NUMBER_LOCALE } from '@/components/DataList/format';
import { proposalsMap } from '@/components/Tabs/NetworkParams/proposalsMap';
import { NetworkParamsIndexer } from '@/types/proposals';

const PRECISION = 6;
const DESCRIPTION_CAP = 200;

type Votable = {
  votes?: Record<string, unknown> | null;
  totalStaked?: unknown;
};

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export const yesVotes = (proposal: Votable | null | undefined): number => {
  const yes = proposal?.votes?.['0'];
  return isAmount(yes) ? yes : 0;
};

export const approvalShare = (
  proposal: Votable | null | undefined,
): number | null => {
  const staked = proposal?.totalStaked;
  if (typeof staked !== 'number' || !Number.isFinite(staked) || staked <= 0) {
    return null;
  }
  return (yesVotes(proposal) / staked) * 100;
};

export const totalStakedLabel = (
  proposal: Votable | null | undefined,
): string | null => {
  const staked = proposal?.totalStaked;
  if (!isAmount(staked) || staked <= 0) return null;
  return Math.round(staked / 10 ** PRECISION).toLocaleString(NUMBER_LOCALE);
};

export const yesVotesLabel = (proposal: Votable | null | undefined): string => {
  const kfi = yesVotes(proposal) / 10 ** PRECISION;
  if (kfi < 0.000001) return (0).toLocaleString(NUMBER_LOCALE);
  return (kfi > 1 ? Math.round(kfi) : kfi).toLocaleString(NUMBER_LOCALE);
};

export type ProposalStatusKey = 'active' | 'approved' | 'denied' | 'unknown';
type ProposalStatusVariant = 'accent' | 'success' | 'danger' | 'neutral';

export const proposalStatus = (
  status: unknown,
): { key: ProposalStatusKey; variant: ProposalStatusVariant } => {
  switch (status) {
    case 'ActiveProposal':
      return { key: 'active', variant: 'accent' };
    case 'ApprovedProposal':
      return { key: 'approved', variant: 'success' };
    case 'DeniedProposal':
      return { key: 'denied', variant: 'danger' };
    default:
      return { key: 'unknown', variant: 'neutral' };
  }
};

export const descriptionLine = (description: unknown): string => {
  if (typeof description !== 'string') return '';
  const first = description
    .split(/\r\n|\r|\n/)
    .find(line => line.trim() !== '');
  if (first === undefined) return '';
  return first.replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_CAP);
};

// Computed from proposalsMap directly: getProposalNetworkParams warns per
// unknown index, which would spam the console on every list render.
export const parameterNames = (
  proposal: { parameters?: Record<string, unknown> | null } | null | undefined,
): string[] =>
  Object.keys(proposal?.parameters ?? {}).map(index => {
    const key =
      NetworkParamsIndexer[index as keyof typeof NetworkParamsIndexer];
    const message = (
      proposalsMap as unknown as Record<string, { message?: string }>
    )[key as unknown as string]?.message;
    return message || `Parameter ${index}`;
  });

export const endEpoch = (
  proposal: { epochEnd?: unknown } | null | undefined,
): number | null => {
  const end = proposal?.epochEnd;
  return typeof end === 'number' && Number.isFinite(end) && end >= 1
    ? end - 1
    : null;
};

export const approvalFillWidth = (share: number): number =>
  Number.isFinite(share) ? Math.min(100, Math.max(0, share)) : 0;
