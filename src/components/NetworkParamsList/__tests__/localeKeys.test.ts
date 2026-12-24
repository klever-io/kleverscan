import enProposals from '../../../../public/locales/en/proposals.json';
import ptProposals from '../../../../public/locales/pt-BR/proposals.json';
import { bundleFor, lookup, present, readKeys } from '@/utils/localeKeys';
import { PARAM_COLUMNS } from '../columns';

const USED_KEYS = [
  'List.ProposeChange',
  'List.ProposeChangeAria',
  'List.SummaryAria',
  'List.TileProposals',
  'List.SubSinceLaunch',
  'List.SubOpenForVoting',
  'List.SubShareOfAll',
  'List.LegendOther',
  'List.BarAria',
  'ProposalsInfo',
  'NetworkParameters',
];

const headingPaths = PARAM_COLUMNS.filter(c => c.i18nKey).map(
  c => c.i18nKey.split(':')[1],
);

describe('network parameters locale keys', () => {
  it.each(headingPaths)('carries the heading %s', path => {
    expect(typeof lookup(enProposals, path)).toBe('string');
  });

  it.each(USED_KEYS)('carries %s', path => {
    expect(typeof lookup(enProposals, path)).toBe('string');
  });

  it('keeps pt-BR in step', () => {
    const missing = [...headingPaths, ...USED_KEYS].filter(
      path => typeof lookup(ptProposals, path) !== 'string',
    );
    expect(missing).toEqual([]);
  });

  it('reports a key that is missing', () => {
    expect(typeof lookup(enProposals, 'Table.DoesNotExist')).not.toBe('string');
  });

  const sources = [
    'src/components/NetworkParamsList/columns.ts',
    'src/components/NetworkParamsList/ProposeChangeButton.tsx',
    'src/components/ProposalsList/Summary.tsx',
  ] as const;

  it.each(sources)('%s asks for keys that exist in the bundle', file => {
    const { keys } = readKeys(file, 'proposals');
    expect(keys.length).toBeGreaterThan(0);
    const bundle = bundleFor('en', 'proposals');
    expect(keys.filter(key => !present(bundle, key))).toEqual([]);
  });
});
