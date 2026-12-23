import type { ABIType } from '@/types/contracts';
import {
  structArgumentName,
  validateStruct,
  validateStructArgument,
} from '../structArgument';

type Types = Record<string, ABIType>;

const types: Types = {
  P: {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u32' },
      { name: 's', type: 'ManagedBuffer' },
    ],
  },
  N: {
    type: 'struct',
    fields: [
      { name: 'x', type: 'u64' },
      { name: 'y', type: 'u64' },
    ],
  },
  // Only optional fields.
  O: {
    type: 'struct',
    fields: [
      { name: 'a', type: 'Option<u32>' },
      { name: 'p', type: 'Option<P>' },
    ],
  },
  Outer: {
    type: 'struct',
    fields: [
      { name: 'id', type: 'u32' },
      { name: 'inner', type: 'P' },
      { name: 'items', type: 'List<P>' },
      { name: 'maybe', type: 'Option<P>' },
      { name: 'memo', type: 'Option<bytes>' },
    ],
  },
  Wrap: { type: 'struct', fields: [{ name: 'o', type: 'O' }] },
  Deep: { type: 'struct', fields: [{ name: 'rows', type: 'Vec<List<N>>' }] },
  Many: { type: 'struct', fields: [{ name: 'list', type: 'List<O>' }] },
  Maybe: { type: 'struct', fields: [{ name: 'm', type: 'Option<O>' }] },
  Odd: {
    type: 'struct',
    fields: [
      { name: 'constructor', type: 'u32' },
      { name: 'toString', type: 'u32' },
    ],
  },
  E: { type: 'enum', variants: [] },
  String: { type: 'struct', fields: [{ name: 'b', type: 'bytes' }] },
};

const P = { n: 1, s: 'x' };
const outer = (change: Record<string, unknown> = {}) => ({
  id: 1,
  inner: P,
  items: [P, P],
  maybe: P,
  memo: '0x68',
  ...change,
});

describe('validateStruct', () => {
  it.each([
    ['a complete struct', P, 'P'],
    ['a complete struct with zero and empty values', { n: 0, s: '' }, 'P'],
    ['a required field holding null', { n: null, s: 'x' }, 'P'],
    ['a complete nested struct', outer(), 'Outer'],
    ['a missing Option field', outer({ memo: undefined }), 'Outer'],
    ['a null Option field', outer({ memo: null, maybe: null }), 'Outer'],
    ['an empty list of structs', outer({ items: [] }), 'Outer'],
    ['no key at all for a struct of Option fields', {}, 'O'],
    [
      'one null and one missing field in a struct of Option fields',
      { a: null },
      'O',
    ],
    [
      'nested structs of Option fields holding null',
      { list: [{ a: null, p: null }] },
      'Many',
    ],
    ['a null struct of Option fields under an Option', { m: null }, 'Maybe'],
    ['no key for a struct of Option fields under an Option', {}, 'Maybe'],
    [
      'a nested struct of Option fields holding null',
      { o: { a: null, p: null } },
      'Wrap',
    ],
    ['structs two lists deep', { rows: [[{ x: 1, y: 2 }], []] }, 'Deep'],
  ])('accepts %s', (_label, value, type) => {
    expect(validateStruct(JSON.parse(JSON.stringify(value)), type, types)).toBe(
      true,
    );
  });

  it.each([
    ['a missing first field', { s: 'x' }, 'P', 'Missing field "n" in P'],
    ['a missing last field', { n: 1 }, 'P', 'Missing field "s" in P'],
    [
      'an undefined field',
      { n: undefined, s: 'x' },
      'P',
      'Missing field "n" in P',
    ],
    [
      'an unknown key',
      { ...P, extra: true },
      'P',
      'Unknown field "extra" in P',
    ],
    ['a key in the wrong case', { x: 1, Y: 2 }, 'N', 'Unknown field "Y" in N'],
    [
      'an unknown key in a struct of Option fields',
      { b: 1 },
      'O',
      'Unknown field "b" in O',
    ],
    [
      'a nested struct missing a field',
      outer({ inner: { s: 'x' } }),
      'Outer',
      'Missing field "n" in P',
    ],
    [
      'a nested struct with an unknown key',
      outer({ inner: { ...P, N: 1 } }),
      'Outer',
      'Unknown field "N" in P',
    ],
    [
      'one bad struct in a list',
      outer({ items: [P, { n: 1 }] }),
      'Outer',
      'Missing field "s" in P',
    ],
    [
      'a bad struct in an Option field',
      outer({ maybe: { n: 1 } }),
      'Outer',
      'Missing field "s" in P',
    ],
    [
      'a bad struct two lists deep',
      { rows: [[{ x: 1, y: 2 }], [{ x: 1 }]] },
      'Deep',
      'Missing field "y" in N',
    ],
    [
      'a field named as an inherited key',
      {},
      'Odd',
      'Missing field "constructor" in Odd',
    ],
    [
      'a second field named as an inherited key',
      { constructor: 1 },
      'Odd',
      'Missing field "toString" in Odd',
    ],
  ])('refuses %s', (_label, value, type, error) => {
    expect(validateStruct(value, type, types)).toBe(error);
  });

  // The encoder reads a nested struct itself and throws on a key that is
  // not there, also an optional one: the argument would go out short.
  it.each([
    ['in a struct field', { o: {} }, 'Wrap', 'Missing field "a" in O'],
    [
      'in a struct field, after a null',
      { o: { a: null } },
      'Wrap',
      'Missing field "p" in O',
    ],
    [
      'in a struct in a list',
      { list: [{ a: null, p: null }, { a: 1 }] },
      'Many',
      'Missing field "p" in O',
    ],
    [
      'in a struct under an Option',
      { m: {} },
      'Maybe',
      'Missing field "a" in O',
    ],
  ])('wants every key of a nested struct, %s', (_label, value, type, error) => {
    expect(validateStruct(value, type, types)).toBe(error);
  });

  it.each([
    [
      'an unknown key before a missing field',
      { Y: 2 },
      'N',
      'Unknown field "Y" in N',
    ],
    [
      'unknown keys in the order of the value',
      { b: 1, a: 1, c: 1 },
      'O',
      'Unknown field "b" in O',
    ],
    [
      'missing fields in the order of the ABI',
      {},
      'P',
      'Missing field "n" in P',
    ],
    [
      'an unknown key before a nested problem',
      outer({ inner: {}, zz: 1 }),
      'Outer',
      'Unknown field "zz" in Outer',
    ],
    [
      'a nested problem before a later missing field',
      { id: 1, inner: { n: 1 } },
      'Outer',
      'Missing field "s" in P',
    ],
    [
      'an earlier missing field before a nested problem',
      { inner: {} },
      'Outer',
      'Missing field "id" in Outer',
    ],
    [
      'the first bad struct of a list',
      outer({ items: [{ s: 'x' }, {}] }),
      'Outer',
      'Missing field "n" in P',
    ],
  ])('reports %s', (_label, value, type, error) => {
    expect(validateStruct(value, type, types)).toBe(error);
  });

  it.each([
    ['a number', 5],
    ['a text', 'x'],
    ['null', null],
    ['undefined', undefined],
    ['a list', [{ s: 'x' }]],
    ['true', true],
  ])('leaves %s to the JSON rule', (_label, value) => {
    expect(validateStruct(value, 'P', types)).toBe(true);
  });

  it('leaves a list field that is not a list and a struct field that is not an object', () => {
    expect(validateStruct(outer({ items: 5 }), 'Outer', types)).toBe(true);
    expect(validateStruct(outer({ items: { n: 1 } }), 'Outer', types)).toBe(
      true,
    );
    expect(validateStruct(outer({ inner: 5 }), 'Outer', types)).toBe(true);
    expect(validateStruct(outer({ inner: [1] }), 'Outer', types)).toBe(true);
  });

  const malformed = {
    NoFields: { type: 'struct' },
    TextFields: { type: 'struct', fields: 'nope' },
    NoType: {
      type: 'struct',
      fields: [{ name: 'a' }, { name: 'n', type: 'u32' }],
    },
    NoName: {
      type: 'struct',
      fields: [{ type: 'u32' }, { name: 'n', type: 'u32' }],
    },
    NullField: { type: 'struct', fields: [null, { name: 'n', type: 'u32' }] },
    Ghost: { type: 'struct', fields: [{ name: 'g', type: 'Nowhere' }] },
    Nothing: null,
    Text: 'struct',
  } as unknown as Types;

  it.each([
    ['a struct without fields', {}, 'NoFields'],
    ['a struct without fields holding any key', { a: 1 }, 'NoFields'],
    ['fields that are not a list', { a: 1 }, 'TextFields'],
    ['a field without a type that is missing', { n: 1 }, 'NoType'],
    ['an unknown key next to a field without a name', { n: 1, z: 1 }, 'NoName'],
    ['an unknown key next to a null field', { n: 1, z: 1 }, 'NullField'],
    ['a field of a type in no table', { g: { z: 1 } }, 'Ghost'],
    ['a type in no table', { z: 1 }, 'Nowhere'],
    ['a type that is null', { z: 1 }, 'Nothing'],
    ['a type that is a text', { z: 1 }, 'Text'],
    ['an enum', { z: 1 }, 'E'],
  ])('does not complain about %s', (_label, value, type) => {
    expect(validateStruct(value, type, malformed)).toBe(true);
    expect(validateStruct(value, type, { ...types, ...malformed })).toBe(true);
  });

  it('still reports what a malformed struct does tell', () => {
    expect(validateStruct({ a: 1 }, 'NoType', malformed)).toBe(
      'Missing field "n" in NoType',
    );
    expect(validateStruct({}, 'NoType', malformed)).toBe(
      'Missing field "n" in NoType',
    );
    expect(validateStruct({ a: 1, n: 1, z: 1 }, 'NoType', malformed)).toBe(
      'Unknown field "z" in NoType',
    );
    expect(validateStruct({}, 'NoName', malformed)).toBe(
      'Missing field "n" in NoName',
    );
    expect(validateStruct({}, 'NullField', malformed)).toBe(
      'Missing field "n" in NullField',
    );
    expect(validateStruct({}, 'Ghost', malformed)).toBe(
      'Missing field "g" in Ghost',
    );
  });

  it('never throws', () => {
    const hostile = new Proxy(
      {},
      {
        get: () => {
          throw new Error('boom');
        },
      },
    ) as unknown as Types;
    const none = undefined as unknown as string;

    expect(validateStruct(P, 'P', hostile)).toBe(true);
    expect(validateStruct(P, 'P', undefined)).toBe(true);
    expect(validateStruct(P, none, types)).toBe(true);
    expect(validateStruct(P, 5 as unknown as string, types)).toBe(true);
    expect(validateStruct(P, '', types)).toBe(true);
    expect(validateStruct(Object.create(null), 'P', types)).toBe(
      'Missing field "n" in P',
    );
  });

  it('reads a type under an Option as the encoder of a top-level argument does', () => {
    expect(validateStruct(P, 'Option<P>', types)).toBe(true);
    expect(validateStruct(null, 'Option<P>', types)).toBe(true);
    expect(validateStruct({ s: 'x' }, 'Option<P>', types)).toBe(
      'Missing field "n" in P',
    );
    expect(validateStruct({}, 'Option<O>', types)).toBe(true);
  });
});

describe('validateStructArgument', () => {
  it('reads the text of an input', () => {
    expect(validateStructArgument('{"n":1,"s":"x"}', 'P', types)).toBe(true);
    expect(validateStructArgument(' { "n": 1, "s": "x" } ', 'P', types)).toBe(
      true,
    );
    expect(validateStructArgument('{"s":"x"}', 'P', types)).toBe(
      'Missing field "n" in P',
    );
    expect(validateStructArgument('{"x":1,"Y":2}', 'N', types)).toBe(
      'Unknown field "Y" in N',
    );
  });

  it.each([
    ['', 'P'],
    ['not json', 'P'],
    ['{"s":"x"', 'P'],
    ['null', 'P'],
    ['5', 'P'],
    ['[{"s":"x"}]', 'P'],
    ['{"s":"x"}', 'Nowhere'],
  ])('leaves %s read as %s to the other rules', (text, type) => {
    expect(validateStructArgument(text, type, types)).toBe(true);
  });

  it('leaves a value that is not a text', () => {
    expect(validateStructArgument(undefined, 'P', types)).toBe(true);
    expect(validateStructArgument({ s: 'x' }, 'P', types)).toBe(true);
    expect(validateStructArgument(NaN, 'P', types)).toBe(true);
  });
});

describe('structArgumentName', () => {
  it.each([
    ['P', 'P'],
    ['Option<P>', 'P'],
    ['O', 'O'],
  ])('reads %s as the struct %s', (rawType, name) => {
    expect(structArgumentName(rawType, types)).toBe(name);
  });

  // A second Option needs a second 01 that the encoder does not write.
  it.each([
    'Option<Option<P>>',
    'List<P>',
    'Option<List<P>>',
    'Unknown',
    'Option<Unknown>',
    'E',
    'Option<E>',
    'String',
    'Option<String>',
  ])('reads %s as no struct', rawType => {
    expect(structArgumentName(rawType, types)).toBeUndefined();
  });

  it('survives a missing type and a missing table', () => {
    expect(structArgumentName(undefined, types)).toBeUndefined();
    expect(structArgumentName(5 as unknown as string, types)).toBeUndefined();
    expect(structArgumentName('P', undefined)).toBeUndefined();
    expect(structArgumentName('Option<P>', undefined)).toBeUndefined();
  });
});
