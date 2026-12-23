import { ITO_COLUMNS, RIGHT_ALIGNED_COLUMNS } from '../columns';

describe('ITO_COLUMNS', () => {
  it('divides the whole row', () => {
    expect(ITO_COLUMNS.reduce((sum, column) => sum + column.share, 0)).toBe(
      100,
    );
  });

  it('derives the right-aligned indexes from the columns', () => {
    expect(RIGHT_ALIGNED_COLUMNS).toEqual([2, 5]);
  });

  it('has a heading key for every column in the locale file', () => {
    const locale = require('../../../../public/locales/en/itos.json');
    ITO_COLUMNS.forEach(column => {
      const key = column.i18nKey.split(':')[1].split('.');
      expect(locale[key[0]]).toHaveProperty(key[1]);
    });
  });
});
