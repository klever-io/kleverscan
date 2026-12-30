import {
  MARKETPLACE_COLUMNS,
  MarketplaceColumnKey,
  RIGHT_ALIGNED_COLUMNS,
} from '../columns';

describe('MARKETPLACE_COLUMNS', () => {
  it('lists the six columns in order, each key once', () => {
    expect(MARKETPLACE_COLUMNS.map(column => column.key)).toEqual<
      MarketplaceColumnKey[]
    >([
      'marketplace',
      'id',
      'owner',
      'referral',
      'referralFee',
      'activeListings',
    ]);
  });

  it('gives every column a heading and a marketPlaces locale key', () => {
    MARKETPLACE_COLUMNS.forEach(column => {
      expect(column.header).not.toBe('');
      expect(column.i18nKey.startsWith('marketPlaces:Table.')).toBe(true);
    });
  });

  it('leaves exactly the marketplace column free to take the remaining width', () => {
    const flexible = MARKETPLACE_COLUMNS.filter(column => !column.width);
    expect(flexible.map(column => column.key)).toEqual(['marketplace']);
  });
});

describe('RIGHT_ALIGNED_COLUMNS', () => {
  it('matches the right-aligned flags', () => {
    const expected = MARKETPLACE_COLUMNS.flatMap((column, index) =>
      column.rightAligned ? [index] : [],
    );
    expect(RIGHT_ALIGNED_COLUMNS).toEqual(expected);
  });

  it('names the two numeric columns and nothing else', () => {
    expect(
      RIGHT_ALIGNED_COLUMNS.map(index => MARKETPLACE_COLUMNS[index].key),
    ).toEqual(['referralFee', 'activeListings']);
  });
});
