import enProposals from '../../../../public/locales/en/proposals.json';
import ptProposals from '../../../../public/locales/pt-BR/proposals.json';
import { bundleFor, lookup, present, readKeys } from '@/utils/localeKeys';
import { PROPOSAL_COLUMNS } from '../columns';

const USED_KEYS = [
  'List.NoDescription',
  'List.CopyProposer',
  'List.ProposerCopied',
  'List.StatusActive',
  'List.StatusApproved',
  'List.StatusDenied',
  'List.StatusUnknown',
  'List.StatusActiveInfo',
  'List.StatusApprovedInfo',
  'List.StatusDeniedInfo',
  'List.StatusUnknownInfo',
  'List.ApprovalAria',
  'List.ApprovalNoData',
  'List.Epochs',
  'List.EpochRange',
  'Filters.Status',
  'Filters.All',
  'Filters.Active',
  'Filters.Approved',
  'Filters.Denied',
];

const columnPaths = PROPOSAL_COLUMNS.map(c => c.i18nKey.split(':')[1]);

describe('proposals list locale bundle', () => {
  it.each(PROPOSAL_COLUMNS)('carries the heading for $key', column => {
    expect(typeof lookup(enProposals, column.i18nKey.split(':')[1])).toBe(
      'string',
    );
  });

  it.each(USED_KEYS)('carries %s', path => {
    expect(typeof lookup(enProposals, path)).toBe('string');
  });

  it('keeps pt-BR in step', () => {
    const missing = [...columnPaths, ...USED_KEYS].filter(
      path => typeof lookup(ptProposals, path) !== 'string',
    );
    expect(missing).toEqual([]);
  });

  it('reports a key that is missing', () => {
    expect(typeof lookup(enProposals, 'List.DoesNotExist')).not.toBe('string');
  });

  const sources = [
    'src/components/ProposalsList/cells.tsx',
    'src/components/ProposalsList/MobileCard.tsx',
    'src/components/ProposalsList/Filters.tsx',
    'src/components/ProposalsList/columns.ts',
  ] as const;

  it.each(sources)('%s asks for keys that exist in the bundle', file => {
    const { keys } = readKeys(file, 'proposals');
    expect(keys.length).toBeGreaterThan(0);
    const bundle = bundleFor('en', 'proposals');
    expect(keys.filter(key => !present(bundle, key))).toEqual([]);
  });
});
