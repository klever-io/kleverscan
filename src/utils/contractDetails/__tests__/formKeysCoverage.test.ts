import { contractOptions } from '@/utils/contracts';
import { contractFormKeys } from '../formKeys';

// The real options module is wanted here; its render helpers are not, and
// Jest cannot load what they import.
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/transactionListSections', () => ({}));

describe('contractFormKeys', () => {
  it.each(contractOptions.map(option => option.value))(
    'has a list for %s',
    type => {
      expect(Object.keys(contractFormKeys)).toContain(type);
      expect(Array.isArray(contractFormKeys[type])).toBe(true);
    },
  );

  it('has no list for a type that is not offered', () => {
    const offered = contractOptions.map(option => option.value).sort();

    expect(Object.keys(contractFormKeys).sort()).toEqual(offered);
  });
});
