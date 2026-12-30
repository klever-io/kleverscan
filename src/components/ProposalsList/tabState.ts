export type ProposalsTab = 'proposals' | 'parameters';

const LEGACY = new Map<string, ProposalsTab>([
  ['proposals', 'proposals'],
  ['parameters', 'parameters'],
  ['network parameters', 'parameters'],
]);

export const tabFromQuery = (value: unknown): ProposalsTab =>
  (typeof value === 'string' && LEGACY.get(value.trim().toLowerCase())) ||
  'proposals';

export const queryForTab = (
  query: Record<string, string | string[] | undefined>,
  tab: ProposalsTab,
): Record<string, string | string[] | undefined> => {
  const { page, limit, status, ...rest } = query;
  return { ...rest, tab };
};
