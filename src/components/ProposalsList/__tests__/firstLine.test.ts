import { fullFirstLine } from '../firstLine';

describe('fullFirstLine', () => {
  it.each([[undefined], [null], [42], [{ text: 'x' }], [['a']]])(
    'returns an empty string for the non-string %p',
    value => {
      expect(fullFirstLine(value)).toBe('');
    },
  );

  it('returns the first non-blank line with its whitespace collapsed', () => {
    expect(fullFirstLine('  \n  First   line \r\nsecond')).toBe('First line');
  });

  it('returns an empty string when every line is blank', () => {
    expect(fullFirstLine(' \n\t\n')).toBe('');
  });
});
