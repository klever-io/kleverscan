export type VoterColumnKey = 'voter' | 'vote' | 'power' | 'share' | 'date';

interface IVoterColumn {
  key: VoterColumnKey;
  header: string;
  i18nKey: string;
  width?: number;
  span?: number;
  rightAligned?: boolean;
}

export const VOTER_COLUMNS: IVoterColumn[] = [
  {
    key: 'voter',
    header: 'Voter',
    i18nKey: 'proposals:Detail.ColVoter',
    span: 2,
  },
  {
    key: 'vote',
    header: 'Vote',
    i18nKey: 'proposals:Detail.ColVote',
    width: 110,
  },
  {
    key: 'power',
    header: 'Voting power',
    i18nKey: 'proposals:Detail.ColPower',
    width: 210,
    rightAligned: true,
  },
  {
    key: 'share',
    header: 'Share of stake',
    i18nKey: 'proposals:Detail.ColShare',
    width: 150,
    rightAligned: true,
  },
  {
    key: 'date',
    header: 'Vote date',
    i18nKey: 'proposals:Detail.ColDate',
    width: 170,
    rightAligned: true,
  },
];

export const RIGHT_ALIGNED_COLUMNS = VOTER_COLUMNS.reduce<number[]>(
  (indexes, column, index) =>
    column.rightAligned ? [...indexes, index] : indexes,
  [],
);
