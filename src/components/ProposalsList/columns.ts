export type ProposalColumnKey =
  | 'proposal'
  | 'status'
  | 'proposer'
  | 'startEpoch'
  | 'endEpoch'
  | 'yesVotes'
  | 'approval'
  | 'parameters';

interface IProposalColumn {
  key: ProposalColumnKey;
  header: string;
  i18nKey: string;
  width?: number;
  span?: number;
  rightAligned?: boolean;
}

/**
 * Fixed widths sum to 934px. At 1240 the table is 1208px wide, so the proposal
 * column keeps 274px: about 200px of description beside a 36px number.
 */
export const PROPOSAL_COLUMNS: IProposalColumn[] = [
  {
    key: 'proposal',
    header: 'Proposal',
    i18nKey: 'proposals:Table.Proposal',
    span: 2,
  },
  {
    key: 'status',
    header: 'Status',
    i18nKey: 'proposals:Table.Status',
    width: 100,
  },
  {
    key: 'proposer',
    header: 'Proposer',
    i18nKey: 'proposals:Table.Proposer',
    width: 172,
  },
  {
    key: 'startEpoch',
    header: 'Start epoch',
    i18nKey: 'proposals:Table.StartEpoch',
    width: 118,
    rightAligned: true,
  },
  {
    key: 'endEpoch',
    header: 'End epoch',
    i18nKey: 'proposals:Table.EndEpoch',
    width: 112,
    rightAligned: true,
  },
  {
    key: 'yesVotes',
    header: 'Yes votes',
    i18nKey: 'proposals:Table.YesVotes',
    width: 120,
    rightAligned: true,
  },
  {
    key: 'approval',
    header: 'Approval',
    i18nKey: 'proposals:Table.Approval',
    width: 140,
  },
  {
    key: 'parameters',
    header: 'Parameters',
    i18nKey: 'proposals:Table.Parameters',
    width: 176,
  },
];

export const RIGHT_ALIGNED_COLUMNS = PROPOSAL_COLUMNS.reduce<number[]>(
  (indexes, column, index) =>
    column.rightAligned ? [...indexes, index] : indexes,
  [],
);
