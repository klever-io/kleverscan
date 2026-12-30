import { formatElapsed } from '@/utils/formatFunctions';
import { translatorFor } from '@/utils/localeKeys';
import { getAge } from '../index';

const NOW = Date.UTC(2026, 11, 30, 12, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => {
  jest.useRealTimers();
});

const cases: [number, string, string][] = [
  [0, '0 sec', '0 seg'],
  [SECOND, '1 sec', '1 seg'],
  [30 * SECOND, '30 secs', '30 seg'],
  [MINUTE, '1 min', '1 min'],
  [5 * MINUTE, '5 mins', '5 min'],
  [HOUR, '1 hour', '1 hora'],
  [3 * HOUR, '3 hours', '3 horas'],
  [DAY, '1 day', '1 dia'],
  [400 * DAY, '400 days', '400 dias'],
];

describe.each([
  ['en', 1, 'ago'],
  ['pt-BR', 2, 'atrás'],
] as const)('elapsed time in %s', (locale, column, suffix) => {
  const t = translatorFor(locale, 'common');

  it.each(cases)('%d ms', (...row) => {
    const at = NOW - row[0];
    expect(getAge(new Date(at), t)).toBe(row[column]);
    expect(formatElapsed(at, t)).toBe(`${row[column]} ${suffix}`);
  });

  it('reads the same for a timestamp in seconds', () => {
    const at = NOW - 3 * HOUR;
    expect(formatElapsed(at / 1000, t)).toBe(formatElapsed(at, t));
  });
});
