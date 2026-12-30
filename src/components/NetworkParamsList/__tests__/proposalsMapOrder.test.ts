import { proposalsMap } from '@/components/Tabs/NetworkParams/proposalsMap';
import { NetworkParamsIndexer } from '@/types/proposals';

// The tab, the "Propose change" button and the proposal form all number a
// parameter by its position in the map, and that number is what gets signed.
describe('proposalsMap order', () => {
  const keys = Object.keys(proposalsMap);

  it.each(keys.map((key, index) => [index, key]))(
    'puts parameter %i (%s) at the position of its chain index',
    (index, key) => {
      expect(NetworkParamsIndexer[index as number]).toBe(key);
    },
  );

  it('covers every chain index, with none left over', () => {
    const indexed = Object.values(NetworkParamsIndexer).filter(
      value => typeof value === 'number',
    );
    expect(keys).toHaveLength(indexed.length);
  });

  it('numbers the ITO trigger fee 35 and the deposit fee 36', () => {
    expect(keys[35]).toBe('KAppFeeITOTrigger');
    expect(keys[36]).toBe('KAppFeeDeposit');
  });
});
