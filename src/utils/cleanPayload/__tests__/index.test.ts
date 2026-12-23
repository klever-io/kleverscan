import { cleanPayload } from '..';

const empties: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['NaN', NaN],
  ['Infinity', Infinity],
  ['-Infinity', -Infinity],
];

describe('cleanPayload', () => {
  it.each(empties)('removes a top-level key holding %s', (_label, empty) => {
    expect(cleanPayload({ a: empty, keep: 1 })).toStrictEqual({ keep: 1 });
  });

  it.each(empties)('removes a nested key holding %s', (_label, empty) => {
    expect(
      cleanPayload({ nested: { b: empty, keep: 2, deeper: { c: empty } } }),
    ).toStrictEqual({ nested: { keep: 2, deeper: {} } });
  });

  it.each(empties)(
    'removes a key holding %s from an object inside an array',
    (_label, empty) => {
      expect(
        cleanPayload({
          list: [{ d: empty, keep: 4 }, [{ e: empty, keep: 5 }]],
        }),
      ).toStrictEqual({ list: [{ keep: 4 }, [{ keep: 5 }]] });
    },
  );

  it.each([
    ['0', 0],
    ['false', false],
    ['an empty string', ''],
    ['an empty object', {}],
    ['an empty array', []],
  ])('keeps %s', (_label, value) => {
    const payload = { a: value, nested: { b: value }, list: [{ c: value }] };
    expect(cleanPayload(payload)).toStrictEqual({
      a: value,
      nested: { b: value },
      list: [{ c: value }],
    });
  });

  it('keeps an object the cleaning emptied as {}', () => {
    expect(
      cleanPayload({
        staking: { minEpochsToClaim: null },
        royalties: { deep: { x: NaN } },
      }),
    ).toStrictEqual({ staking: {}, royalties: { deep: {} } });
  });

  it('never removes or moves an array element', () => {
    const out = cleanPayload({
      list: [null, 1, undefined, NaN, { a: null }, 0, Infinity, -Infinity],
    });
    expect(out.list).toHaveLength(8);
    expect(out.list).toStrictEqual([
      null,
      1,
      undefined,
      NaN,
      {},
      0,
      Infinity,
      -Infinity,
    ]);
  });

  it('does not change its input', () => {
    const input = {
      a: null,
      nested: { b: NaN, c: 1 },
      list: [{ d: undefined, e: 2 }],
    };
    const out = cleanPayload(input);
    expect(input).toStrictEqual({
      a: null,
      nested: { b: NaN, c: 1 },
      list: [{ d: undefined, e: 2 }],
    });
    expect(out).not.toBe(input);
    expect(out.nested).not.toBe(input.nested);
    expect(out.list).not.toBe(input.list);
    expect(out.list[0]).not.toBe(input.list[0]);
  });

  it('passes a value that is not a plain object through untouched', () => {
    const date = new Date(0);
    const buffer = Buffer.from('ab');
    const bytes = new Uint8Array([1, 2]);
    const out = cleanPayload({ date, buffer, bytes });
    expect(out.date).toBe(date);
    expect(out.buffer).toBe(buffer);
    expect(out.bytes).toBe(bytes);
  });

  it.each([[null], [undefined], [5], ['x']])('returns %p as it is', value => {
    expect(cleanPayload(value)).toBe(value);
  });
});
