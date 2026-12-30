import { parseContractDetails } from '..';

describe('parseContractDetails', () => {
  it('returns the object of a valid object string', () => {
    expect(
      parseContractDetails(
        '{"amount":1.5,"receiver":"klv1x","nested":{"a":[1]}}',
      ),
    ).toEqual({ amount: 1.5, receiver: 'klv1x', nested: { a: [1] } });
  });

  it('keeps numbers as JSON wrote them and parses none from strings', () => {
    expect(parseContractDetails('{"a":"1.50","b":1e3,"c":"Infinity"}')).toEqual(
      {
        a: '1.50',
        b: 1000,
        c: 'Infinity',
      },
    );
  });

  it.each([
    ['malformed JSON', '{not-json'],
    ['an empty string', ''],
    ['undefined', undefined],
    ['null', null],
    ['a repeated param', ['{"a":1}', '{"a":2}']],
    ['a single-item array', ['{"a":1}']],
    ['an object that is not a string', { a: 1 }],
    ['the string null', 'null'],
    ['a number string', '5'],
    ['an array string', '[]'],
    ['a filled array string', '[{"a":1}]'],
    ['a JSON string', '"x"'],
    ['the string true', 'true'],
  ])('returns an empty object for %s', (_label, raw) => {
    expect(parseContractDetails(raw)).toEqual({});
  });

  it('does not throw on 1MB of opening brackets', () => {
    const raw = '['.repeat(1024 * 1024);

    expect(() => parseContractDetails(raw)).not.toThrow();
    expect(parseContractDetails(raw)).toEqual({});
  });

  it('does not pollute Object.prototype through __proto__', () => {
    const parsed = parseContractDetails('{"__proto__":{"polluted":1}}');

    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
    expect(({ ...parsed } as { polluted?: unknown }).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  });
});
