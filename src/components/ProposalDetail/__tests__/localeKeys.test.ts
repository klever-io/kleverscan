import enProposals from '../../../../public/locales/en/proposals.json';
import ptProposals from '../../../../public/locales/pt-BR/proposals.json';
import {
  bundleFor,
  flattenBundle,
  lookup,
  present,
  readKeys,
} from '@/utils/localeKeys';
import { VOTER_COLUMNS } from '../Voters/columns';

const sources = [
  'src/components/ProposalDetail/Overview.tsx',
  'src/components/ProposalDetail/Votes.tsx',
  'src/components/ProposalDetail/CardFailure.tsx',
  'src/components/ProposalDetail/VotePanel.tsx',
  'src/components/ProposalDetail/Voters/index.tsx',
  'src/components/ProposalDetail/Voters/Filter.tsx',
  'src/components/ProposalDetail/Voters/VoteBadge.tsx',
  'src/components/ProposalDetail/Voters/MobileCard.tsx',
  'src/components/ProposalDetail/Voters/columns.ts',
  'src/pages/proposal/[number].tsx',
] as const;

const STATUS_KEYS = [
  'Detail.StatusActive',
  'Detail.StatusApproved',
  'Detail.StatusDenied',
  'Detail.StatusUnknown',
];

const VOTE_KEYS = [
  'Detail.VoteFor',
  'Detail.VoteAgainst',
  'Detail.NeedMoreKfi',
  'Detail.ConnectWalletToVote',
  'Detail.StakeLoadError',
];

describe('proposals Detail locale keys', () => {
  it.each(VOTER_COLUMNS)('carries the heading for the $key column', column => {
    const path = column.i18nKey.split(':')[1];
    expect(typeof lookup(enProposals, path)).toBe('string');
    expect(typeof lookup(ptProposals, path)).toBe('string');
  });

  it.each(STATUS_KEYS)('carries the status label %s', path => {
    expect(typeof lookup(enProposals, path)).toBe('string');
    expect(typeof lookup(ptProposals, path)).toBe('string');
  });

  it.each(VOTE_KEYS)('carries the vote text %s', path => {
    expect(typeof lookup(enProposals, path)).toBe('string');
    expect(typeof lookup(ptProposals, path)).toBe('string');
  });

  it('has the vote panel ask for every vote text', () => {
    const { keys } = readKeys(
      'src/components/ProposalDetail/VotePanel.tsx',
      'proposals',
    );
    expect(keys).toEqual(expect.arrayContaining(VOTE_KEYS));
  });

  it.each(sources)('%s asks for keys that exist in en and pt-BR', file => {
    const { keys } = readKeys(file, 'proposals');
    const detailKeys = keys.filter(key => key.startsWith('Detail.'));
    expect(detailKeys.length).toBeGreaterThan(0);

    expect(
      detailKeys.filter(key => !present(bundleFor('en', 'proposals'), key)),
    ).toEqual([]);
    expect(
      detailKeys.filter(key => !present(bundleFor('pt-BR', 'proposals'), key)),
    ).toEqual([]);
  });

  it('keeps the Detail key sets of en and pt-BR identical', () => {
    const detail = (bundle: unknown) =>
      flattenBundle(lookup(bundle, 'Detail'), 'Detail.').sort();
    expect(detail(ptProposals)).toEqual(detail(enProposals));
    expect(detail(enProposals).length).toBeGreaterThan(0);
  });
});
