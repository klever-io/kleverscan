import { IRoyaltiesForm, royaltiesRefill, rowsChanged } from '../utils';

jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('../../FormInput', () => ({ cleanEmptyValues: jest.fn() }));

const FILLED: IRoyaltiesForm = {
  address: '',
  transferFixed: 1,
  marketPercentage: 2,
  marketFixed: 3,
  itoPercentage: 10,
  itoFixed: 4,
  transferPercentage: [],
  splitRoyalties: [],
};
const NOTHING_TYPED = new Set<string>();

describe('royaltiesRefill', () => {
  it('gives an input the user left alone the reloaded value', () => {
    const next = { ...FILLED, itoPercentage: 20 };

    expect(royaltiesRefill(FILLED, { ...FILLED }, next, NOTHING_TYPED)).toEqual(
      [['royalties.itoPercentage', 20]],
    );
  });

  it('keeps an input that was emptied from 0, also when no typing was noted', () => {
    const filled = { ...FILLED, itoPercentage: 0 };
    const form = { ...filled, itoPercentage: '' };
    const next = { ...filled, itoPercentage: 20 };

    expect(royaltiesRefill(filled, form, next, NOTHING_TYPED)).toEqual([]);
  });

  it.each([undefined, null])(
    'reads an empty field the form holds as %s as left alone',
    held => {
      const form = { ...FILLED, address: held };
      const next = { ...FILLED, address: 'klv1synthetic' };

      expect(royaltiesRefill(FILLED, form, next, NOTHING_TYPED)).toEqual([
        ['royalties.address', 'klv1synthetic'],
      ]);
    },
  );

  it('fills an empty address when the reload brings one', () => {
    const next = { ...FILLED, address: 'klv1synthetic' };

    expect(royaltiesRefill(FILLED, { ...FILLED }, next, NOTHING_TYPED)).toEqual(
      [['royalties.address', 'klv1synthetic']],
    );
  });

  it('gives an untouched transfer row the reloaded percentage', () => {
    const filled = {
      ...FILLED,
      transferPercentage: [{ amount: 100, percentage: 5 }],
    };
    const next = {
      ...FILLED,
      transferPercentage: [{ amount: 100, percentage: 8 }],
    };

    expect(royaltiesRefill(filled, { ...filled }, next, NOTHING_TYPED)).toEqual(
      [['royalties.transferPercentage[0].percentage', 8]],
    );
  });

  // The first row was removed and a new one typed below: the row now at the
  // top is the old second one, and the reload changed the old first.
  it('writes no reloaded value into transfer rows after one was removed or added', () => {
    const filled = {
      ...FILLED,
      transferPercentage: [
        { amount: 100, percentage: 5 },
        { amount: 200, percentage: 5 },
      ],
    };
    const form = {
      ...filled,
      transferPercentage: [
        { amount: 200, percentage: 5 },
        { amount: 300, percentage: 7 },
      ],
    };
    const next = {
      ...FILLED,
      transferPercentage: [
        { amount: 100, percentage: 8 },
        { amount: 200, percentage: 5 },
      ],
    };
    const typed = new Set([
      rowsChanged('transferPercentage'),
      'royalties.transferPercentage[1].amount',
      'royalties.transferPercentage[1].percentage',
    ]);

    expect(royaltiesRefill(filled, form, next, typed)).toEqual([]);
  });

  it('still gives a split row the reloaded cells next to a typed one', () => {
    const row = {
      address: 'klv1synthetic',
      percentTransferPercentage: 10,
      percentTransferFixed: 0,
      percentMarketPercentage: 20,
      percentMarketFixed: 0,
      percentITOPercentage: 0,
      percentITOFixed: 0,
    };
    const filled = { ...FILLED, splitRoyalties: [row] };
    const form = {
      ...filled,
      splitRoyalties: [{ ...row, percentTransferPercentage: 15 }],
    };
    const next = {
      ...FILLED,
      splitRoyalties: [{ ...row, percentMarketPercentage: 25 }],
    };
    const typed = new Set([
      'royalties.splitRoyalties[0].percentTransferPercentage',
    ]);

    expect(royaltiesRefill(filled, form, next, typed)).toEqual([
      ['royalties.splitRoyalties[0].percentMarketPercentage', 25],
    ]);
  });

  it('leaves the rows alone when the form holds no list for the rows it filled', () => {
    const filled = {
      ...FILLED,
      transferPercentage: [{ amount: 1, percentage: 5 }],
    };
    const form = { ...filled, transferPercentage: undefined };
    const next = {
      ...FILLED,
      transferPercentage: [{ amount: 1, percentage: 9 }],
    };

    expect(royaltiesRefill(filled, form, next, NOTHING_TYPED)).toEqual([]);
  });

  it('takes the reloaded rows when there were none and the form holds no list', () => {
    const form = { ...FILLED, transferPercentage: undefined };
    const rows = [{ amount: 1, percentage: 9 }];
    const next = { ...FILLED, transferPercentage: rows };

    expect(royaltiesRefill(FILLED, form, next, NOTHING_TYPED)).toEqual([
      ['royalties.transferPercentage', rows],
      ['transferPercentage', [{}]],
    ]);
  });
});
