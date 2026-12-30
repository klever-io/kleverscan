import enMarketPlaces from '../../../../public/locales/en/marketPlaces.json';
import ptMarketPlaces from '../../../../public/locales/pt-BR/marketPlaces.json';
import { bundleFor, lookup, present, readKeys } from '@/utils/localeKeys';
import { MARKETPLACE_COLUMNS } from '../columns';

const USED_KEYS = [
  'List.SummaryAria',
  'List.Marketplaces',
  'List.MarketplacesSub',
  'List.ActiveListings',
  'List.ActiveListingsSub',
  'List.OwnerBadge',
  'List.OwnerBadgeHint',
  'Common.CopyId',
  'Common.IdCopied',
  'Common.CopyOwner',
  'Common.OwnerCopied',
  'Common.CopyReferral',
  'Common.ReferralCopied',
];

describe('marketPlaces locale bundle', () => {
  it.each(MARKETPLACE_COLUMNS)(
    'carries the heading for the $key column',
    column => {
      const path = column.i18nKey.split(':')[1];
      expect(typeof lookup(enMarketPlaces, path)).toBe('string');
    },
  );

  it.each(USED_KEYS)('carries %s', path => {
    expect(typeof lookup(enMarketPlaces, path)).toBe('string');
  });

  it('keeps pt-BR in step for every key the list uses', () => {
    const missing = [
      ...MARKETPLACE_COLUMNS.map(column => column.i18nKey.split(':')[1]),
      ...USED_KEYS,
    ].filter(path => typeof lookup(ptMarketPlaces, path) !== 'string');
    expect(missing).toEqual([]);
  });

  const sources = [
    'src/components/MarketplacesList/cells.tsx',
    'src/components/MarketplacesList/columns.ts',
    'src/components/MarketplacesList/summaryLabels.ts',
  ] as const;

  it.each(sources)('%s asks for keys that exist in the bundle', file => {
    const { keys } = readKeys(file, 'marketPlaces');
    expect(keys.length).toBeGreaterThan(0);

    const bundle = bundleFor('en', 'marketPlaces');
    expect(keys.filter(key => !present(bundle, key))).toEqual([]);
  });
});
