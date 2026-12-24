import type { ABIType } from '@/types/contracts';
import { TextDecoder, TextEncoder } from 'util';
import {
  LIST_ERROR,
  STRUCT_ERROR,
  structArgumentName,
  structListName,
  UNSUPPORTED_ERROR,
  validateListArgument,
  validateStruct,
  validateStructArgument,
  validateStructListArgument,
} from '../structArgument';

// The encoder writes a text with it, and jsdom has none.
Object.assign(global, { TextEncoder, TextDecoder });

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

  it('refuses a list field that is not a list and a struct field that is not an object', () => {
    const items = 'Could not encode field "items" in Outer';
    const inner = 'Could not encode field "inner" in Outer';
    expect(validateStruct(outer({ items: 5 }), 'Outer', types)).toBe(items);
    expect(validateStruct(outer({ items: { n: 1 } }), 'Outer', types)).toBe(
      items,
    );
    expect(validateStruct(outer({ inner: 5 }), 'Outer', types)).toBe(inner);
    expect(validateStruct(outer({ inner: [1] }), 'Outer', types)).toBe(inner);
  });

  // What the encoder throws on would leave the argument short.
  it.each([
    ['null in a number field', { n: null, s: 'x' }, 'P', 'n'],
    ['a text that is no number', { n: 'abc', s: 'x' }, 'P', 'n'],
    ['a number with a comma', { n: '1,5', s: 'x' }, 'P', 'n'],
    ['true in a number field', { n: true, s: 'x' }, 'P', 'n'],
    ['an object in a number field', { n: {}, s: 'x' }, 'P', 'n'],
    ['null in a text field', { n: 1, s: null }, 'P', 's'],
    ['a fraction in a u64 field', { x: 1.5, y: 2 }, 'N', 'x'],
    ['a text in a u64 field', { x: 1, y: 'abc' }, 'N', 'y'],
    ['a nested struct holding null', outer({ inner: null }), 'Outer', 'inner'],
    [
      'a nested struct with a bad number',
      outer({ inner: { n: 'abc', s: 'x' } }),
      'Outer',
      'inner',
    ],
    [
      'a list with a bad struct',
      outer({ items: [P, { n: null, s: 'x' }] }),
      'Outer',
      'items',
    ],
    ['a list holding null', outer({ items: [null] }), 'Outer', 'items'],
    [
      'an Option field with a bad struct',
      outer({ maybe: { n: 'abc', s: 'x' } }),
      'Outer',
      'maybe',
    ],
    [
      'an Option field that is no struct',
      outer({ maybe: 5 }),
      'Outer',
      'maybe',
    ],
  ])('refuses %s', (_label, value, type, field) => {
    expect(validateStruct(value, type, types)).toBe(
      `Could not encode field "${field}" in ${type}`,
    );
    expect(validateStruct(value, `Option<${type}>`, types)).toBe(
      `Could not encode field "${field}" in ${type}`,
    );
  });

  // The encoder takes these without a throw, so the rule does too.
  it.each([
    ['a number as text', { n: '5', s: 'x' }, 'P'],
    ['a u64 as text', { x: '18446744073709551615', y: '0' }, 'N'],
  ])('accepts %s, as the encoder does', (_label, value, type) => {
    expect(validateStruct(value, type, types)).toBe(true);
  });

  // The encoder takes these without a throw and sends another number.
  it.each([
    ['an empty text as a number', { n: '', s: 'x' }, 'P', 'n', 'u32'],
    ['a fraction in a u32 field', { n: 1.5, s: 'x' }, 'P', 'n', 'u32'],
    ['a negative number in a u32 field', { n: -1, s: 'x' }, 'P', 'n', 'u32'],
    ['a number above u32', { n: 4294967296, s: 'x' }, 'P', 'n', 'u32'],
    ['a negative number in a u64 field', { x: -1, y: 0 }, 'N', 'x', 'u64'],
    // A number this large has lost digits already: only its text is exact.
    [
      'a number above 2^53 in a u64 field',
      { x: 2 ** 60, y: 0 },
      'N',
      'x',
      'u64',
    ],
  ])('refuses %s', (_label, value, type, field, integer) => {
    const max = integer === 'u32' ? '4294967295' : '18446744073709551615';
    expect(validateStruct(value, type, types)).toBe(
      `Field "${field}" in ${type} must be a whole number from 0 to ${max} (${integer})`,
    );
  });

  it('names a missing and an unknown field before one that does not encode', () => {
    expect(validateStruct({ n: null }, 'P', types)).toBe(
      'Missing field "s" in P',
    );
    expect(validateStruct({ n: null, s: 'x', z: 1 }, 'P', types)).toBe(
      'Unknown field "z" in P',
    );
    expect(
      validateStruct(outer({ id: 'abc', inner: { n: 1 } }), 'Outer', types),
    ).toBe('Missing field "s" in P');
  });

  it('names the first field that does not encode', () => {
    expect(validateStruct({ n: 'abc', s: null }, 'P', types)).toBe(
      'Could not encode field "n" in P',
    );
  });

  it('encodes the bytes as the form sends them', () => {
    const value = { id: 1, inner: P, items: [], memo: '0x68' };
    expect(validateStruct(value, 'Outer', types)).toBe(true);
    // Bytes that are no hex are left to the bytes rule.
    expect(validateStruct({ ...value, memo: 'hello' }, 'Outer', types)).toBe(
      true,
    );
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
    Holder: { type: 'struct', fields: [{ name: 'h', type: 'NoFields' }] },
    Wide: { type: 'struct', fields: [{ name: 'w', type: 'List<Ghost>' }] },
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
    // A type the encoder cannot read tells nothing about the value.
    ['a value of a type in no table', { g: null }, 'Ghost'],
    ['a value next to a field without a type', { a: 'x', n: 1 }, 'NoType'],
    ['a field of a struct without fields', { h: 5 }, 'Holder'],
    ['a field of a struct with a field in no table', { w: 5 }, 'Wide'],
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
    ['', 'Option<P>'],
    ['{"s":"x"}', 'Nowhere'],
    ['not json', 'Nowhere'],
    ['not json', 'List<P>'],
    ['not json', 'Option<Option<P>>'],
  ])('leaves %s read as %s to the other rules', (text, type) => {
    expect(validateStructArgument(text, type, types)).toBe(true);
  });

  // An Option<Struct> that is not a JSON object would go out as no value.
  it.each([
    ['not json'],
    ['{"s":"x"'],
    ['{n:1,s:"x"}'],
    ['null'],
    ['5'],
    ['"x"'],
    ['true'],
    ['[1,"x"]'],
    ['[{"s":"x"}]'],
    [' '],
  ])('wants %s to be a JSON object', text => {
    expect(validateStructArgument(text, 'P', types)).toBe(STRUCT_ERROR);
    expect(validateStructArgument(text, 'Option<P>', types)).toBe(STRUCT_ERROR);
  });

  it('reads no value as an empty input and refuses any other that is no text', () => {
    expect(validateStructArgument(undefined, 'P', types)).toBe(true);
    expect(validateStructArgument(null, 'Option<P>', types)).toBe(true);
    expect(validateStructArgument({ s: 'x' }, 'P', types)).toBe(STRUCT_ERROR);
    expect(validateStructArgument(NaN, 'P', types)).toBe(STRUCT_ERROR);
    expect(validateStructArgument(5, 'Option<P>', types)).toBe(STRUCT_ERROR);
  });

  it('names the JSON rule, then the fields, then what does not encode', () => {
    expect(validateStructArgument('{"n":null', 'P', types)).toBe(STRUCT_ERROR);
    expect(validateStructArgument('{"n":null}', 'P', types)).toBe(
      'Missing field "s" in P',
    );
    expect(validateStructArgument('{"n":null,"s":"x"}', 'P', types)).toBe(
      'Could not encode field "n" in P',
    );
    expect(
      validateStructArgument('{"n":null,"s":"x"}', 'Option<P>', types),
    ).toBe('Could not encode field "n" in P');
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
    expect(validateStructArgument('{"n":1}', 'P', hostile)).toBe(true);
    expect(validateStructListArgument('[{"n":1}]', 'List<P>', hostile)).toBe(
      true,
    );
  });
});

describe('validateStructListArgument', () => {
  const list = (text: unknown, type = 'List<P>') =>
    validateStructListArgument(text, type, types);

  it.each([
    ['[{"n":1,"s":"x"}]', 'List<P>'],
    ['[{"n":"5","s":"x"},{"n":2,"s":""}]', 'List<P>'],
    ['[{"n":1,"s":"x"}]', 'Option<List<P>>'],
    ['[{"a":null,"p":null}]', 'List<O>'],
    ['[]', 'List<P>'],
    ['', 'Option<List<P>>'],
    // What is no list of structs has no rule here.
    ['not json', 'List<P>'],
    ['{"n":1}', 'List<P>'],
    ['["abc"]', 'List<u32>'],
    ['[{"n":1}]', 'Vec<P>'],
    ['[{"n":1}]', 'List<Option<P>>'],
    ['[{"n":1}]', 'List<Nowhere>'],
    ['[{"n":1}]', 'P'],
  ])('accepts %s read as %s', (text, type) => {
    expect(list(text, type)).toBe(true);
  });

  it.each([
    ['[{"n":1}]', 'List<P>', 'Missing field "s" in P'],
    ['[{"s":"x"}]', 'List<P>', 'Missing field "n" in P'],
    ['[{"n":1,"s":"x"},{"N":2,"s":"y"}]', 'List<P>', 'Unknown field "N" in P'],
    ['[{"n":1}]', 'Option<List<P>>', 'Missing field "s" in P'],
    // The encoder reads the struct of an item itself: every key has to be there.
    ['[{"a":null}]', 'List<O>', 'Missing field "p" in O'],
    ['[{}]', 'List<O>', 'Missing field "a" in O'],
    [
      '[{"n":null,"s":"x"}]',
      'List<P>',
      'Could not encode field "n" in item 1 of List<P>',
    ],
    [
      '[{"n":1,"s":"x"},{"n":"abc","s":"y"}]',
      'List<P>',
      'Could not encode field "n" in item 2 of List<P>',
    ],
    [
      '[{"n":1,"s":"x"},{"n":2,"s":null}]',
      'Option<List<P>>',
      'Could not encode field "s" in item 2 of Option<List<P>>',
    ],
    ['[[1,"x"]]', 'List<P>', 'Could not encode item 1 of List<P>'],
    ['[{"n":1,"s":"x"},null]', 'List<P>', 'Could not encode item 2 of List<P>'],
    ['[5]', 'Option<List<P>>', 'Could not encode item 1 of Option<List<P>>'],
    // A missing field in a later item before a bad value in an earlier one.
    ['[{"n":"abc","s":"x"},{"n":1}]', 'List<P>', 'Missing field "s" in P'],
  ])('refuses %s read as %s', (text, type, error) => {
    expect(list(text, type)).toBe(error);
  });

  it('reads the list type as the form does', () => {
    expect(structListName('List<P>', types)).toBe('P');
    expect(structListName('Option<List<P>>', types)).toBe('P');
    expect(structListName('List<P>', types, 'array')).toBe('P');
    expect(structListName('List<P>', types, 'string')).toBeUndefined();
    expect(structListName('List<u32>', types)).toBeUndefined();
    expect(structListName('List<String>', types)).toBeUndefined();
    expect(structListName('P', types)).toBeUndefined();
    expect(structListName(undefined, types)).toBeUndefined();
    expect(structListName('List<P>', undefined)).toBeUndefined();
  });

  it('does not complain about an item type the encoder cannot read', () => {
    const ghost = {
      ...types,
      Ghost: { type: 'struct', fields: [{ name: 'g', type: 'Nowhere' }] },
    } as Types;
    expect(
      validateStructListArgument('[{"g":null},5]', 'List<Ghost>', ghost),
    ).toBe(true);
  });

  it('leaves a value that is not a text', () => {
    expect(list(undefined)).toBe(true);
    expect(list([{ n: 1 }])).toBe(true);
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

describe('validateStruct on a type that refers to itself or to an enum', () => {
  const own: Types = {
    Node: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u32' },
        { name: 'next', type: 'Option<Node>' },
      ],
    },
    Mode: { type: 'enum', variants: [{ name: 'A', discriminant: 0 }] },
    BadMode: { type: 'enum' },
    Holder: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u32' },
        { name: 'mode', type: 'Mode' },
      ],
    },
    BadHolder: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u32' },
        { name: 'mode', type: 'BadMode' },
      ],
    },
  } as Types;

  it('reads a self-referencing field as encodable and checks its value', () => {
    expect(validateStruct({ n: 'abc', next: null }, 'Node', own)).toBe(
      'Could not encode field "n" in Node',
    );
    expect(validateStruct({ n: 1, next: null }, 'Node', own)).toBe(true);
    expect(
      validateStruct({ n: 1, next: { n: 'abc', next: null } }, 'Node', own),
    ).toBe('Could not encode field "next" in Node');
  });

  it('checks a field whose type is an enum with variants', () => {
    expect(validateStruct({ n: 1, mode: null }, 'Holder', own)).toBe(
      'Could not encode field "mode" in Holder',
    );
  });

  it('leaves a field whose enum has no variants array unchecked', () => {
    expect(validateStruct({ n: 1, mode: null }, 'BadHolder', own)).toBe(true);
  });
});

describe('validateStruct on a field of the wrong JSON type', () => {
  const flagTypes: Types = {
    F: {
      type: 'struct',
      fields: [
        { name: 'flag', type: 'bool' },
        { name: 's', type: 'String' },
        { name: 'maybe', type: 'Option<bool>' },
        { name: 'list', type: 'List<TokenIdentifier>' },
      ],
    },
    Holder: { type: 'struct', fields: [{ name: 'f', type: 'F' }] },
  };
  const f = (change: Record<string, unknown> = {}) => ({
    flag: true,
    s: 'x',
    maybe: null,
    list: ['TST-AAAA'],
    ...change,
  });
  const BOOL = 'must be true or false';
  const TEXT = 'must be text in quotes';

  // The encoder sends any text as true and an object as "[object Object]".
  it.each([
    [{ flag: 'false' }, `Field "flag" in F ${BOOL}`],
    [{ flag: 2 }, `Field "flag" in F ${BOOL}`],
    [{ s: { x: 1 } }, `Field "s" in F ${TEXT}`],
    [{ s: 5 }, `Field "s" in F ${TEXT}`],
    [{ s: true }, `Field "s" in F ${TEXT}`],
    [{ maybe: 'false' }, `Field "maybe" in F ${BOOL}`],
    [{ list: ['TST-AAAA', 5] }, `Field "list" in F ${TEXT}`],
  ])('refuses %j at the top and in a nested struct', (change, message) => {
    expect(validateStruct(f(change), 'F', flagTypes)).toBe(message);
    expect(validateStruct({ f: f(change) }, 'Holder', flagTypes)).toBe(message);
    expect(
      validateStructListArgument(
        JSON.stringify([f(), f(change)]),
        'List<F>',
        flagTypes,
      ),
    ).toBe(message.replace(' in F ', ' in item 2 of List<F> '));
  });

  it('refuses a number in a text field, which went out as its digits', () => {
    expect(validateStruct({ n: 1, s: 5 }, 'P', types)).toBe(
      'Field "s" in P must be text in quotes',
    );
    expect(validateStruct({ n: 1, s: '5' }, 'P', types)).toBe(true);
  });

  it('accepts the right JSON types', () => {
    expect(validateStruct(f(), 'F', flagTypes)).toBe(true);
    expect(
      validateStruct(
        f({ flag: false, s: '', maybe: true, list: [] }),
        'F',
        flagTypes,
      ),
    ).toBe(true);
    expect(validateStruct({ f: f() }, 'Holder', flagTypes)).toBe(true);
    expect(
      validateStructListArgument(JSON.stringify([f()]), 'List<F>', flagTypes),
    ).toBe(true);
  });
});

describe('validateListArgument', () => {
  it.each(['1,2,3', '5', '{"a":1}', '[1,2', '"x"', 'null', ' '])(
    'refuses "%s", which is no JSON list',
    text => {
      expect(validateListArgument(text, 'List<u64>', types)).toBe(LIST_ERROR);
      expect(validateListArgument(text, 'List<P>', types, 'array')).toBe(
        LIST_ERROR,
      );
      expect(validateListArgument(text, 'Option<List<u64>>', types)).toBe(
        LIST_ERROR,
      );
    },
  );

  it('accepts a JSON list, an empty list and no value', () => {
    ['[1,2]', '["3"]', '[]', '', undefined, null, []].forEach(value => {
      expect(validateListArgument(value, 'List<u64>', types)).toBe(true);
      expect(validateListArgument(value, 'Option<List<u64>>', types)).toBe(
        true,
      );
    });
  });

  // parseArgument reads the item type up to the first '>': none encodes.
  it.each([
    'List<List<u64>>',
    'List<Vec<u8>>',
    'List<Option<bytes>>',
    'Option<List<List<u64>>>',
    'tuple<u8,u16>',
  ])('refuses the type %s whatever it holds', type => {
    expect(validateListArgument('[1]', type, types)).toBe(UNSUPPORTED_ERROR);
    expect(validateListArgument('not json', type, types)).toBe(
      UNSUPPORTED_ERROR,
    );
    expect(validateListArgument('', type, types)).toBe(true);
  });

  it('leaves a type that is no list alone', () => {
    expect(validateListArgument('abc', 'u64', types)).toBe(true);
    expect(validateListArgument('abc', 'Vec<u8>', types)).toBe(true);
    expect(validateListArgument('abc', 'P', types, 'struct')).toBe(true);
    expect(validateListArgument('abc', undefined, types)).toBe(true);
  });

  it('names an item that does not encode or has the wrong JSON type', () => {
    expect(validateListArgument('[1,"a"]', 'List<u32>', types)).toBe(
      'Could not encode item 2 of List<u32>',
    );
    expect(validateListArgument('[null]', 'List<ManagedBuffer>', types)).toBe(
      'Could not encode item 1 of List<ManagedBuffer>',
    );
    expect(validateListArgument('["false"]', 'List<bool>', types)).toBe(
      'Item 1 of List<bool> must be true or false',
    );
    expect(validateListArgument('[{"x":1}]', 'List<String>', {})).toBe(
      'Item 1 of List<String> must be text in quotes',
    );
    expect(validateListArgument('[true,false]', 'List<bool>', types)).toBe(
      true,
    );
  });

  it('leaves a list of structs and a list of bad bytes to their own rules', () => {
    expect(validateListArgument('[{"n":1}]', 'List<P>', types)).toBe(true);
    expect(validateListArgument('["hello"]', 'List<bytes>', types)).toBe(true);
    expect(validateListArgument('[5]', 'List<bytes>', types)).toBe(true);
  });
});

import {
  validateListArgument as checkList,
  validateStruct as checkStruct,
  validateStructListArgument as checkStructList,
} from '../structArgument';

describe('an integer in a struct or a list', () => {
  const T = {
    Q: {
      type: 'struct',
      fields: [
        { name: 'a', type: 'u8' },
        { name: 'b', type: 'i8' },
        { name: 'c', type: 'Option<u16>' },
        { name: 'd', type: 'List<u8>' },
      ],
    },
  };
  const q = (over: Record<string, unknown> = {}) => ({
    a: 1,
    b: -1,
    c: null,
    d: [],
    ...over,
  });
  const U8 = 'must be a whole number from 0 to 255 (u8)';

  it.each([
    ['a number above its range', { a: 300 }, `Field "a" in Q ${U8}`],
    ['a fraction', { a: 1.5 }, `Field "a" in Q ${U8}`],
    ['an empty text', { a: '' }, `Field "a" in Q ${U8}`],
    [
      'a negative number in an unsigned type',
      { a: -1 },
      `Field "a" in Q ${U8}`,
    ],
    [
      'a signed number above its range',
      { b: 200 },
      'Field "b" in Q must be a whole number from -128 to 127 (i8)',
    ],
    [
      'a number above its range under an Option',
      { c: 70000 },
      'Field "c" in Q must be a whole number from 0 to 65535 (u16)',
    ],
    [
      'a list with a number above its range',
      { d: [1, 256] },
      `Field "d" in Q ${U8}`,
    ],
  ])('refuses a field holding %s', (_label, over, message) => {
    expect(checkStruct(q(over), 'Q', T)).toBe(message);
  });

  it('accepts every field inside its range, as a number or as text', () => {
    expect(
      checkStruct(q({ a: 255, b: -128, c: 65535, d: [0, 255] }), 'Q', T),
    ).toBe(true);
    expect(checkStruct(q({ a: '7', b: '-5' }), 'Q', T)).toBe(true);
  });

  it.each([
    ['List<u8>', '[1,300]', `Item 2 of List<u8> ${U8}`],
    ['List<u8>', '[1.5]', `Item 1 of List<u8> ${U8}`],
    ['List<u8>', '[""]', `Item 1 of List<u8> ${U8}`],
    [
      'List<i8>',
      '[200]',
      'Item 1 of List<i8> must be a whole number from -128 to 127 (i8)',
    ],
    [
      'Option<List<u16>>',
      '[-1]',
      'Item 1 of Option<List<u16>> must be a whole number from 0 to 65535 (u16)',
    ],
    [
      'List<BigUint>',
      '[-5]',
      'Item 1 of List<BigUint> must be a whole number, not negative (BigUint)',
    ],
    [
      'List<BigInt>',
      '[-5]',
      'Item 1 of List<BigInt> cannot be negative, a negative BigInt is not supported yet',
    ],
  ])('refuses %s holding %s', (type, text, message) => {
    expect(checkList(text, type, {}, 'array')).toBe(message);
  });

  it('accepts a list inside its range', () => {
    expect(checkList('[0,255]', 'List<u8>', {}, 'array')).toBe(true);
    expect(checkList('[-128,127,"-5"]', 'List<i8>', {}, 'array')).toBe(true);
    expect(
      checkList('["18446744073709551615"]', 'List<u64>', {}, 'array'),
    ).toBe(true);
    expect(checkList('[5]', 'List<BigInt>', {}, 'array')).toBe(true);
  });

  it('names the item of a list of structs and accepts one inside its range', () => {
    expect(
      checkStructList(
        '[{"a":300,"b":0,"c":null,"d":[]}]',
        'List<Q>',
        T,
        'array',
      ),
    ).toBe(`Field "a" in item 1 of List<Q> ${U8}`);
    expect(
      checkStructList(
        '[{"a":255,"b":0,"c":null,"d":[]}]',
        'List<Q>',
        T,
        'array',
      ),
    ).toBe(true);
  });
});
