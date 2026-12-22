import { bundleFor, present, readKeys } from '@/utils/localeKeys';

const sources = [
  ['src/components/ChartsPage/ChartCard.tsx', 'charts'],
  ['src/components/ChartsPage/charts.ts', 'charts'],
  ['src/components/ChartsPage/PeriodSelect.tsx', 'charts'],
  ['src/components/ChartsPage/Summary.tsx', 'charts'],
  ['src/pages/charts/index.tsx', 'common'],
] as const;

describe('charts page locale keys', () => {
  it.each(sources)(
    '%s asks for keys that exist in %s.json',
    (file, namespace) => {
      const { keys } = readKeys(file, namespace);
      // Guards the scrape itself: matching nothing would pass every check.
      expect(keys.length).toBeGreaterThan(0);

      const bundle = bundleFor('en', namespace);
      expect(keys.filter(key => !present(bundle, key))).toEqual([]);
    },
  );

  it('carries every month the day labels ask for', () => {
    const { prefixes } = readKeys(
      'src/components/ChartsPage/ChartCard.tsx',
      'common',
    );
    expect(prefixes).toEqual(['Date.Months']);
    const common = bundleFor('en', 'common');
    const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
    expect(months.filter(m => !present(common, `Date.Months.${m}`))).toEqual(
      [],
    );
  });
});
