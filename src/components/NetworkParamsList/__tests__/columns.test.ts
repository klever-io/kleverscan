import {
  HEADED_COLUMNS,
  PARAM_COLUMNS,
  RIGHT_ALIGNED_COLUMNS,
} from '../columns';

describe('network parameter columns', () => {
  it('keeps the planned order with unique keys', () => {
    expect(PARAM_COLUMNS.map(c => c.key)).toEqual([
      'number',
      'parameter',
      'currentValue',
      'action',
    ]);
  });

  it('right-aligns only the current value', () => {
    expect(RIGHT_ALIGNED_COLUMNS).toEqual([2]);
    expect(PARAM_COLUMNS[RIGHT_ALIGNED_COLUMNS[0]].key).toBe('currentValue');
  });

  it('does not right-align the number, the name or the action', () => {
    ['number', 'parameter', 'action'].forEach(key => {
      const index = PARAM_COLUMNS.findIndex(c => c.key === key);
      expect(RIGHT_ALIGNED_COLUMNS).not.toContain(index);
    });
  });

  it('lets only the parameter column take the remaining width', () => {
    expect(
      PARAM_COLUMNS.filter(c => c.width === undefined).map(c => c.key),
    ).toEqual(['parameter']);
  });

  it('gives a heading key to every column but the action', () => {
    expect(HEADED_COLUMNS.map(c => c.key)).toEqual([
      'number',
      'parameter',
      'currentValue',
    ]);
    HEADED_COLUMNS.forEach(c =>
      expect(c.i18nKey).toMatch(/^proposals:Table\./),
    );
    expect(PARAM_COLUMNS.find(c => c.key === 'action')?.i18nKey).toBe('');
  });
});
