import { NUMBER_LOCALE, exactAmount } from '@/components/DataList/format';
import { proposalsMap } from '@/components/Tabs/NetworkParams/proposalsMap';
import { NetworkParamsIndexer } from '@/types/proposals';
import { format, fromUnixTime } from 'date-fns';

const PRECISION = 6;
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const THOUSAND = BigInt(1000);
const UNIT = BigInt(1000000);
const SCALE = BigInt(100000000);
const PERCENT_X2000 = BigInt(200000);
const THRESHOLD = 50;
const NO_VALUE = '--';

type Rec = Record<string, unknown>;
const asRec = (value: unknown): Rec =>
  value !== null && typeof value === 'object' ? (value as Rec) : {};

const toBig = (raw: unknown): bigint => {
  if (typeof raw === 'string') return /^\d+$/.test(raw) ? BigInt(raw) : ZERO;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return BigInt(Math.trunc(raw));
  }
  return ZERO;
};

// null when the value is absent or unusable, so 0 stays distinguishable.
const toBigOrNull = (raw: unknown): bigint | null => {
  const value = toBig(raw);
  return value > ZERO ? value : null;
};

const grouped = (value: bigint): string =>
  exactAmount(value.toString(), PRECISION, { trimFraction: false });

const percent = (part: bigint, total: bigint | null): number | null =>
  total === null ? null : Number((part * SCALE) / total) / 10 ** 6;

const clamp = (value: number | null): number =>
  value === null ? 0 : Math.min(Math.max(value, 0), 100);

interface IVoteFigures {
  yes: string;
  no: string;
  total: string;
  yesShare: number | null;
  noShare: number | null;
  totalShare: number | null;
  totalStakedLabel: string;
  threshold: number;
  neededToPass: string | null;
  yesWidth: number;
  noWidth: number;
}

export const voteFigures = (proposal: unknown): IVoteFigures => {
  const source = asRec(proposal);
  const votes = asRec(source.votes);
  const yes = toBig(votes['0']);
  const no = toBig(votes['1']);
  const staked = toBigOrNull(source.totalStakedString ?? source.totalStaked);
  const yesShare = percent(yes, staked);
  const noShare = percent(no, staked);
  let neededToPass: string | null = null;
  if (staked !== null) {
    const target = (staked + ONE) / TWO;
    neededToPass = grouped(target > yes ? target - yes : ZERO);
  }
  return {
    yes: grouped(yes),
    no: grouped(no),
    total: grouped(yes + no),
    yesShare,
    noShare,
    totalShare: percent(yes + no, staked),
    totalStakedLabel:
      staked === null ? NO_VALUE : exactAmount((staked / UNIT).toString(), 0),
    threshold: THRESHOLD,
    neededToPass,
    yesWidth: clamp(yesShare),
    noWidth: clamp(noShare),
  };
};

export interface IParameterChange {
  index: string;
  name: string;
  proposed: string | null;
  current: string | null;
}

const formatParameter = (raw: unknown, index: string): string | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  const key = /^\d+$/.test(index)
    ? NetworkParamsIndexer[Number(index) as number]
    : undefined;
  const entry = key
    ? (
        proposalsMap as unknown as Record<
          string,
          (typeof proposalsMap)[keyof typeof proposalsMap]
        >
      )[key]
    : undefined;
  const number = Number(raw);
  if (!entry || !Number.isFinite(number)) return String(raw);
  const value = number / 10 ** entry.precision;
  const text = value.toLocaleString(NUMBER_LOCALE, {
    maximumFractionDigits: entry.precision,
  });
  return `${text} ${entry.unit}`;
};

const parameterName = (index: string): string => {
  const key = /^\d+$/.test(index)
    ? NetworkParamsIndexer[Number(index) as number]
    : undefined;
  const message = key
    ? (proposalsMap as unknown as Record<string, { message?: string }>)[key]
        ?.message
    : undefined;
  return message || `Parameter ${index}`;
};

// A closed proposal shows the values recorded with it: after an approval the
// live value equals the proposed one, so the row would read as no change.
export const showsRecordedValues = (proposal: unknown): boolean => {
  const source = asRec(proposal);
  return (
    detailStatus(source.proposalStatus).key !== 'active' &&
    Object.keys(asRec(source.oldParameters)).length > 0
  );
};

export const parameterChanges = (
  proposal: unknown,
  currentParams?: unknown,
): IParameterChange[] => {
  const source = asRec(proposal);
  const proposed = asRec(source.parameters);
  const old = asRec(source.oldParameters);
  const live = asRec(currentParams);
  const recordedOnly = showsRecordedValues(proposal);
  return Object.keys(proposed).map(index => {
    const key = /^\d+$/.test(index)
      ? NetworkParamsIndexer[Number(index) as number]
      : undefined;
    const liveValue = key ? asRec(live[key]).value : undefined;
    const recorded = Object.prototype.hasOwnProperty.call(old, index)
      ? old[index]
      : undefined;
    const currentRaw = recordedOnly ? recorded : (liveValue ?? recorded);
    return {
      index,
      name: parameterName(index),
      proposed: formatParameter(proposed[index], index),
      current: formatParameter(currentRaw, index),
    };
  });
};

export interface IEpochs {
  created: number | null;
  ending: number | null;
  current: number | null;
  endsThisEpoch: boolean;
}

const epochNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;

export const epochs = (proposal: unknown, overview: unknown): IEpochs => {
  const source = asRec(proposal);
  const end = epochNumber(source.epochEnd);
  const created = epochNumber(source.epochStart);
  const current = epochNumber(asRec(overview).epochNumber);
  const ending = end !== null && end >= 1 ? end - 1 : null;
  return {
    created,
    ending,
    current,
    endsThisEpoch:
      detailStatus(source.proposalStatus).key === 'active' &&
      ending !== null &&
      ending === current,
  };
};

type DetailStatusKey = 'active' | 'approved' | 'denied' | 'unknown';
type DetailStatusVariant = 'accent' | 'success' | 'danger' | 'neutral';

export const detailStatus = (
  status: unknown,
): { key: DetailStatusKey; variant: DetailStatusVariant } => {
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

export interface IVoterRow {
  address: string;
  vote: 'yes' | 'no';
  amount: string;
  share: string;
  date: string;
}

const voteDate = (timestamp: unknown): string => {
  if (
    typeof timestamp !== 'number' ||
    !Number.isFinite(timestamp) ||
    timestamp <= 0
  ) {
    return NO_VALUE;
  }
  try {
    return format(fromUnixTime(timestamp / 1000), 'MM/dd/yyyy HH:mm');
  } catch {
    return NO_VALUE;
  }
};

export const voterRow = (voter: unknown, totalStaked: unknown): IVoterRow => {
  const source = asRec(voter);
  const amount = toBig(source.amount);
  const staked = toBigOrNull(totalStaked);
  let share = NO_VALUE;
  if (staked !== null) {
    const thousandths = (amount * PERCENT_X2000 + staked) / (TWO * staked);
    const fraction = (thousandths % THOUSAND).toString().padStart(3, '0');
    share = `${thousandths / THOUSAND}.${fraction}%`;
  }
  return {
    address: typeof source.address === 'string' ? source.address : '',
    vote: source.type === 0 ? 'yes' : 'no',
    amount: grouped(amount),
    share,
    date: voteDate(source.timestamp),
  };
};

// Ids are not assumed to start at 1: 0 parses, the API then answers "missing".
export const parseProposalNumber = (raw: unknown): number | null => {
  if (typeof raw !== 'string' || !/^(0|[1-9]\d*)$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
};
