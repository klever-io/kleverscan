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

const writes = (...args: Parameters<typeof royaltiesRefill>) =>
  royaltiesRefill(...args).writes;
const kept = (...args: Parameters<typeof royaltiesRefill>) =>
  royaltiesRefill(...args).kept;
const settled = (...args: Parameters<typeof royaltiesRefill>) =>
  royaltiesRefill(...args).settled;

describe('royaltiesRefill', () => {
  it('gives an input the user left alone the reloaded value', () => {
    const next = { ...FILLED, itoPercentage: 20 };

    expect(writes(FILLED, { ...FILLED }, next, NOTHING_TYPED)).toEqual([
      ['royalties.itoPercentage', 20],
    ]);
  });

  it('keeps an input that was emptied from 0, also when no typing was noted', () => {
    const filled = { ...FILLED, itoPercentage: 0 };
    const form = { ...filled, itoPercentage: '' };
    const next = { ...filled, itoPercentage: 20 };

    expect(writes(filled, form, next, NOTHING_TYPED)).toEqual([]);
  });

  it.each([undefined, null])(
    'reads an empty field the form holds as %s as left alone',
    held => {
      const form = { ...FILLED, address: held };
      const next = { ...FILLED, address: 'klv1synthetic' };

      expect(writes(FILLED, form, next, NOTHING_TYPED)).toEqual([
        ['royalties.address', 'klv1synthetic'],
      ]);
    },
  );

  it('fills an empty address when the reload brings one', () => {
    const next = { ...FILLED, address: 'klv1synthetic' };

    expect(writes(FILLED, { ...FILLED }, next, NOTHING_TYPED)).toEqual([
      ['royalties.address', 'klv1synthetic'],
    ]);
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

    expect(writes(filled, { ...filled }, next, NOTHING_TYPED)).toEqual([
      ['royalties.transferPercentage[0].percentage', 8],
    ]);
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

    expect(writes(filled, form, next, typed)).toEqual([]);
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

    expect(writes(filled, form, next, typed)).toEqual([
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

    expect(writes(filled, form, next, NOTHING_TYPED)).toEqual([]);
  });

  it('takes the reloaded rows when there were none and the form holds no list', () => {
    const form = { ...FILLED, transferPercentage: undefined };
    const rows = [{ amount: 1, percentage: 9 }];
    const next = { ...FILLED, transferPercentage: rows };

    expect(writes(FILLED, form, next, NOTHING_TYPED)).toEqual([
      ['royalties.transferPercentage', rows],
      ['transferPercentage', [{}]],
    ]);
  });
});

describe('royaltiesRefill: the lists it leaves to the user', () => {
  const TWO = [
    { amount: 100, percentage: 5 },
    { amount: 200, percentage: 5 },
  ];
  const filled = { ...FILLED, transferPercentage: TWO };
  const HAND = new Set([rowsChanged('transferPercentage')]);

  it('names a list with rows changed by hand once the asset has other rows', () => {
    const next = {
      ...FILLED,
      transferPercentage: [TWO[0], { amount: 200, percentage: 9 }],
    };

    expect(kept(filled, { ...filled }, next, HAND)).toEqual([
      'transferPercentage',
    ]);
  });

  it('names no list while the asset still has the rows it had', () => {
    const next = { ...filled, itoPercentage: 20 };

    expect(kept(filled, { ...filled }, next, HAND)).toEqual([]);
    expect(writes(filled, { ...filled }, next, HAND)).toEqual([
      ['royalties.itoPercentage', 20],
    ]);
  });

  it('names a typed list the asset has another number of rows for', () => {
    const typed = new Set(['royalties.transferPercentage[0].percentage']);
    const form = {
      ...filled,
      transferPercentage: [{ amount: 100, percentage: 6 }, TWO[1]],
    };
    const next = { ...FILLED, transferPercentage: [TWO[0]] };

    expect(kept(filled, form, next, typed)).toEqual(['transferPercentage']);
    expect(writes(filled, form, next, typed)).toEqual([]);
  });

  it('names typed transfer rows once the asset has another amount in one of them', () => {
    const typed = new Set(['royalties.transferPercentage[1].percentage']);
    const form = {
      ...filled,
      transferPercentage: [TWO[0], { amount: 200, percentage: 6 }],
    };
    const next = {
      ...FILLED,
      transferPercentage: [TWO[1], { amount: 300, percentage: 5 }],
    };

    expect(kept(filled, form, next, typed)).toEqual(['transferPercentage']);
    expect(writes(filled, form, next, typed)).toEqual([]);
  });

  it('lets untouched transfer rows take other amounts without naming them', () => {
    const next = {
      ...FILLED,
      transferPercentage: [TWO[1], { amount: 300, percentage: 5 }],
    };

    expect(kept(filled, { ...filled }, next, NOTHING_TYPED)).toEqual([]);
    expect(writes(filled, { ...filled }, next, NOTHING_TYPED)).toEqual([
      ['royalties.transferPercentage[0].amount', 200],
      ['royalties.transferPercentage[1].amount', 300],
    ]);
  });

  const split = (address: string, transfer: number) => ({
    address,
    percentTransferPercentage: transfer,
    percentTransferFixed: 0,
    percentMarketPercentage: 0,
    percentMarketFixed: 0,
    percentITOPercentage: 0,
    percentITOFixed: 0,
  });

  it('names no list once the rows on screen are the rows of the asset', () => {
    const before = { ...FILLED, splitRoyalties: [split('klv1first', 50)] };
    const rows = [split('klv1first', 50), split('klv1second', 50)];
    // The second row as it was typed: its other inputs stand empty.
    const form = {
      ...before,
      splitRoyalties: [
        rows[0],
        {
          address: 'klv1second',
          percentTransferPercentage: 50,
          percentTransferFixed: NaN,
          percentITOPercentage: '',
          percentITOFixed: '',
        },
      ],
    };
    const typed = new Set([
      'royalties.splitRoyalties[1].address',
      'royalties.splitRoyalties[1].percentTransferPercentage',
    ]);
    const next = { ...FILLED, splitRoyalties: rows };

    expect(kept(before, form, next, typed)).toEqual([]);
    expect(settled(before, form, next, typed)).toEqual(['splitRoyalties']);
    expect(writes(before, form, next, typed)).toEqual([]);
  });

  it('calls no list settled that it merged or left to the user', () => {
    const before = { ...FILLED, splitRoyalties: [split('klv1first', 50)] };
    const typed = new Set([
      'royalties.splitRoyalties[0].percentTransferPercentage',
    ]);
    const form = { ...before, splitRoyalties: [split('klv1first', 60)] };
    const merged = { ...FILLED, splitRoyalties: [split('klv1first', 70)] };
    const other = { ...FILLED, splitRoyalties: [split('klv1second', 70)] };

    expect(settled(before, form, merged, typed)).toEqual([]);
    expect(settled(before, form, other, typed)).toEqual([]);
    expect(kept(before, form, other, typed)).toEqual(['splitRoyalties']);
  });

  it('does not take a cell without an input for one that was typed over', () => {
    const before = { ...FILLED, splitRoyalties: [split('klv1first', 50)] };
    // After a reset of the form only the cells with an input are left.
    const form = {
      ...before,
      marketPercentage: undefined,
      splitRoyalties: [{ address: 'klv1first', percentTransferPercentage: 50 }],
    };
    const rows = [split('klv1second', 70)];
    const next = { ...FILLED, marketPercentage: 9, splitRoyalties: rows };

    expect(kept(before, form, next, NOTHING_TYPED)).toEqual([]);
    expect(writes(before, form, next, NOTHING_TYPED)).toEqual([
      ['royalties.marketPercentage', 9],
      ['royalties.splitRoyalties', rows],
    ]);
  });
});
