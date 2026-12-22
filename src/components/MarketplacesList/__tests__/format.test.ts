import { displayName, EMPTY_MARKER, referralFee } from '../format';

describe('referralFee', () => {
  it.each([
    [undefined, '0%'],
    [0, '0%'],
    [200, '2%'],
    [150, '1.5%'],
    [10000, '100%'],
    [1, '0.01%'],
    [30, '0.3%'],
    [110, '1.1%'],
    [7, '0.07%'],
  ])('formats %s as %s', (input, expected) => {
    expect(referralFee(input)).toBe(expected);
  });

  it('never shows a floating point artefact', () => {
    [1, 3, 7, 9, 30, 70, 110, 290, 570, 1990, 9999].forEach(value => {
      expect(referralFee(value)).toMatch(/^\d+(\.\d{1,2})?%$/);
    });
  });

  it.each([
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['negative', -1],
    ['a string', '200' as unknown as number],
    ['null', null as unknown as number],
  ])('returns the empty marker for %s', (_name, input) => {
    expect(referralFee(input)).toBe(EMPTY_MARKER);
  });
});

describe('displayName', () => {
  it('keeps a real name', () => {
    expect(displayName('Alpha Market', 'abc')).toBe('Alpha Market');
  });

  it.each([undefined, '', '   ', '\t\n'])(
    'falls back to the id for %j',
    name => {
      expect(displayName(name as string | undefined, 'abc')).toBe('abc');
    },
  );
});
