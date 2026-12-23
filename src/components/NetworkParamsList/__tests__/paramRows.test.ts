import { proposalsMap } from '@/components/Tabs/NetworkParams/proposalsMap';
import { paramRows } from '../paramRows';

const keys = Object.keys(proposalsMap);
const payload = (parameters: Record<string, { value: unknown }>) => ({
  parameters,
});

describe('paramRows', () => {
  it('numbers rows by position in proposalsMap and keeps the key as name', () => {
    const rows = paramRows(
      payload({ [keys[1]]: { value: '1000000' }, [keys[0]]: { value: '5' } }),
    );
    expect(rows.map(r => r.number)).toEqual([0, 1]);
    expect(rows[0].name).toBe(keys[0]);
    expect(rows[0].parameter).toBe(proposalsMap[keys[0]].message);
  });

  it('keeps the original numbering when earlier rows are dropped', () => {
    const rows = paramRows(payload({ [keys[2]]: { value: '1' } }));
    expect(rows).toHaveLength(1);
    expect(rows[0].number).toBe(2);
  });

  it('divides by the precision and appends the unit', () => {
    const entry = proposalsMap[keys[0]];
    const rows = paramRows(payload({ [keys[0]]: { value: '1234567' } }));
    expect(rows[0].currentValue).toBe(
      `${(1234567 / 10 ** entry.precision).toLocaleString('en-US', {
        maximumFractionDigits: entry.precision,
      })} ${entry.unit}`,
    );
  });

  it('keeps every decimal of a precision 6 value', () => {
    const rows = paramRows(payload({ FeePerDataByte: { value: '8400' } }));
    expect(rows[0].currentValue).toBe('0.0084 KLV/Byte');
  });

  it('formats big numbers with en-US grouping', () => {
    const key = keys.find(
      k => proposalsMap[k].unit !== 'Gas' && proposalsMap[k].precision === 0,
    );
    if (!key) return;
    const rows = paramRows(payload({ [key]: { value: '1234567' } }));
    expect(rows[0].currentValue.startsWith('1,234,567 ')).toBe(true);
  });

  it('prints a Gas value in full, never shortened', () => {
    const rows = paramRows(
      payload({ MaxGasPerBlock: { value: '1504000000' } }),
    );
    expect(rows[0].currentValue).toBe('1,504,000,000 Gas');
  });

  it.each([undefined, null, '', 0])('drops a row whose value is %p', bad => {
    expect(paramRows(payload({ [keys[0]]: { value: bad } }))).toEqual([]);
  });

  it('drops a row with an empty parameter name', () => {
    const entry = proposalsMap[keys[0]];
    const original = entry.message;
    entry.message = '';
    try {
      expect(paramRows(payload({ [keys[0]]: { value: '5' } }))).toEqual([]);
    } finally {
      entry.message = original;
    }
  });

  it('returns no rows for a missing payload or parameters', () => {
    expect(paramRows(undefined)).toEqual([]);
    expect(paramRows(null)).toEqual([]);
    expect(paramRows({})).toEqual([]);
  });

  it('does not mutate the payload', () => {
    const data = payload({ [keys[0]]: { value: '5' } });
    const before = JSON.parse(JSON.stringify(data));
    paramRows(data);
    expect(data).toEqual(before);
  });
});
