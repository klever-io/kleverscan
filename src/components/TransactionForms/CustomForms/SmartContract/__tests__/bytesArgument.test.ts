import {
  bytesToHex,
  encodeByType,
  hexToBytes,
} from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';
import {
  BYTES_ERROR,
  convertNestedBytes,
  hasValidNestedBytes,
  isBytesArgument,
  isBytesType,
  isHex,
  NESTED_BYTES_ERROR,
  NESTED_BYTES_HINT,
  nestedBytesType,
  stripHexPrefix,
  validateBytes,
  validateNestedBytes,
} from '../bytesArgument';

const emptyAbi = { types: {} } as ContractABI;
const BYTES_TYPES = ['bytes', 'BoxedBytes', '&[u8]', 'Vec<u8>'];

describe('isBytesType', () => {
  it.each(BYTES_TYPES)('accepts %s', type => {
    expect(isBytesType(type)).toBe(true);
  });

  it.each([
    'Option<bytes>',
    'String',
    'ManagedBuffer',
    '&str',
    'u8',
    'Vec',
    'List<bytes>',
    'variadic<bytes>',
    '',
    undefined,
  ])('rejects %s', type => {
    expect(isBytesType(type)).toBe(false);
  });

  // The encoder matches the four names by exact case and encodes nothing for
  // another spelling, so a hex rule there would promise bytes it never sends.
  it.each(['Bytes', 'BYTES', 'boxedbytes', 'vec<u8>'])(
    'rejects %s, which the encoder refuses',
    type => {
      expect(isBytesType(type)).toBe(false);
      expect(() => encodeByType('00', type, emptyAbi)).toThrow();
    },
  );
});

describe('isBytesArgument', () => {
  it.each([
    ...BYTES_TYPES,
    ...BYTES_TYPES.map(type => `Option<${type}>`),
    ...BYTES_TYPES.map(type => `Option<Option<${type}>>`),
    'Option<Option<Option<bytes>>>',
  ])('accepts %s', rawType => {
    expect(isBytesArgument(rawType)).toBe(true);
  });

  it.each([
    'Option<Option<String>>',
    'Option<Option<List<bytes>>>',
    'Option<option<bytes>>',
    'List<bytes>',
    'Option<List<bytes>>',
    'variadic<bytes>',
    'multi<bytes,u8>',
    'tuple<bytes,u8>',
    'option<bytes>',
    'Option<String>',
    'ManagedBuffer',
    '',
    undefined,
  ])('rejects %s', rawType => {
    expect(isBytesArgument(rawType)).toBe(false);
  });
});

describe('isHex', () => {
  // Empty and a bare prefix both mean zero bytes: an optional argument may
  // stay empty, and a required one is stopped by the required rule.
  it.each([
    '',
    '0x',
    '0X',
    '68656c6c6f',
    '0x68656c6c6f',
    '0X68656C6C6F',
    'aB',
    '00',
  ])('accepts "%s"', value => {
    expect(isHex(value)).toBe(true);
  });

  it.each([
    ['odd length', '0x686'],
    ['one digit', 'f'],
    ['plain text', 'hello'],
    ['non-hex digits after the prefix', '0xzz'],
    ['a prefix without its zero', 'x68'],
    ['a doubled prefix', '0x0x68'],
    ['a leading space', ' 68'],
    ['a trailing space', '68 '],
    ['a space between bytes', '68 65'],
    ['a trailing newline', '68\n'],
    ['only whitespace', '\t'],
  ])('rejects %s', (_label, value) => {
    expect(isHex(value)).toBe(false);
  });
});

describe('stripHexPrefix', () => {
  it.each([
    ['0x68', '68'],
    ['0X68', '68'],
    ['68', '68'],
    ['0x', ''],
    ['', ''],
  ])('turns "%s" into "%s"', (value, stripped) => {
    expect(stripHexPrefix(value)).toBe(stripped);
  });
});

describe('validateBytes', () => {
  it('returns the error text for a value that is not hex', () => {
    expect(BYTES_ERROR).toBe('Enter a hex value, for example 0x68656c6c6f');
    expect(validateBytes('hello')).toBe(BYTES_ERROR);
    expect(validateBytes('0x686')).toBe(BYTES_ERROR);
  });

  it('passes hex, an empty value and a value that is not text yet', () => {
    expect(validateBytes('0x68656c6c6f')).toBe(true);
    expect(validateBytes('68656c6c6f')).toBe(true);
    expect(validateBytes('')).toBe(true);
    expect(validateBytes(undefined)).toBe(true);
  });
});

const TYPES = {
  S: {
    type: 'struct',
    fields: [
      { name: 'b', type: 'bytes' },
      { name: 'n', type: 'u32' },
    ],
  },
  Deep: {
    type: 'struct',
    fields: [
      { name: 'inner', type: 'S' },
      { name: 'list', type: 'List<bytes>' },
      { name: 'vec', type: 'Vec<BoxedBytes>' },
      { name: 'maybe', type: 'Option<bytes>' },
      { name: 'll', type: 'List<List<Vec<u8>>>' },
      { name: 'lo', type: 'List<Option<&[u8]>>' },
    ],
  },
  Plain: {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u32' },
      { name: 's', type: 'ManagedBuffer' },
    ],
  },
  Node: {
    type: 'struct',
    fields: [
      { name: 'b', type: 'bytes' },
      { name: 'next', type: 'Option<Node>' },
    ],
  },
  Loop: { type: 'struct', fields: [{ name: 'next', type: 'Option<Loop>' }] },
  Color: { type: 'enum', variants: [{ name: 'Red', discriminant: 0 }] },
};
const abi = { types: TYPES } as unknown as ContractABI;
const HI = hexToBytes('6869');
const encode = (value: unknown, type: string) =>
  bytesToHex(encodeByType(value, type, abi, true));
const deep = (leaf: unknown) => ({
  inner: { b: leaf, n: 1 },
  list: [leaf],
  vec: [leaf],
  maybe: leaf,
  ll: [[leaf]],
  lo: [leaf, null],
});

describe('nestedBytesType', () => {
  it.each([
    ['List<bytes>', undefined, 'List<bytes>'],
    ['List<bytes>', 'array', 'List<bytes>'],
    ['List<BoxedBytes>', 'array', 'List<BoxedBytes>'],
    ['List<&[u8]>', 'array', 'List<&[u8]>'],
    ['Option<List<bytes>>', 'array', 'List<bytes>'],
    ['Option<List<bytes>>', undefined, 'List<bytes>'],
    ['list<bytes>', undefined, 'List<bytes>'],
    ['List<S>', 'array', 'List<S>'],
    ['List<Node>', undefined, 'List<Node>'],
    ['S', 'struct', 'S'],
    ['S', 'object', 'S'],
    ['Deep', 'struct', 'Deep'],
    ['Node', 'struct', 'Node'],
  ])('reads %s (%s) as %s', (rawType, jsType, type) => {
    expect(nestedBytesType(rawType, TYPES, jsType)).toBe(type);
  });

  // Each of these reaches the encoder in a form the converter does not touch.
  it.each([
    ['List<u32>', 'array'],
    ['List<String>', 'array'],
    ['List<Plain>', 'array'],
    ['List<Color>', 'array'],
    ['List<Bytes>', 'array'],
    ['Plain', 'struct'],
    ['Loop', 'struct'],
    ['Color', 'enum'],
    ['S', undefined],
    ['S', 'S'],
    ['Option<S>', 'S'],
    ['Unknown', 'object'],
    ['Vec<bytes>', 'Vec'],
    ['Vec<bytes>', undefined],
    ['variadic<bytes>', 'variadic'],
    ['multi<bytes,u32>', 'variadic'],
    ['tuple<bytes,u32>', 'array'],
    ['tuple<bytes>', 'array'],
    ['tuple<bytes>', undefined],
    ['Option<tuple<bytes>>', 'array'],
    ['tuple<S>', 'array'],
    ['array<bytes>', 'array'],
    ['Option<array<bytes>>', undefined],
    ['array<S>', 'array'],
    ['array2<bytes>', undefined],
    ['List<List<bytes>>', 'array'],
    ['List<Option<bytes>>', 'array'],
    ['List<Vec<u8>>', 'array'],
    ['bytes', 'string'],
    ['Option<bytes>', 'string'],
    ['Option<Option<bytes>>', 'Option'],
    ['', undefined],
    [undefined, undefined],
  ])('has nothing to convert in %s (%s)', (rawType, jsType) => {
    expect(nestedBytesType(rawType, TYPES, jsType)).toBeUndefined();
  });

  it('needs the type table for a struct and not for a list', () => {
    expect(nestedBytesType('S', undefined, 'struct')).toBeUndefined();
    expect(nestedBytesType('List<S>', undefined, 'array')).toBeUndefined();
    expect(nestedBytesType('List<bytes>', undefined, 'array')).toBe(
      'List<bytes>',
    );
  });
});

describe('convertNestedBytes', () => {
  it.each([
    ['List<bytes>', ['0x6869'], [HI]],
    ['List<bytes>', ['6869', '0X6869'], [HI, HI]],
    ['List<bytes>', ['68AB', ''], [hexToBytes('68ab'), new Uint8Array()]],
    ['List<bytes>', [], []],
    ['Vec<Vec<u8>>', ['6869'], [HI]],
    ['List<BoxedBytes>', ['6869'], [HI]],
    ['List<&[u8]>', ['6869'], [HI]],
    ['Option<List<bytes>>', ['6869'], [HI]],
    ['Option<List<bytes>>', null, null],
    ['Option<Option<bytes>>', '0x6869', HI],
    ['Option<bytes>', '6869', HI],
    ['bytes', '6869', HI],
    ['List<List<bytes>>', [['6869'], []], [[HI], []]],
    ['List<Option<bytes>>', ['6869', null], [HI, null]],
    ['S', { b: '0x6869', n: 1 }, { b: HI, n: 1 }],
    ['S', { b: '6869', n: 1, extra: '6869' }, { b: HI, n: 1, extra: '6869' }],
    ['List<S>', [{ b: '6869', n: 1 }], [{ b: HI, n: 1 }]],
    ['Deep', deep('0x6869'), deep(HI)],
    [
      'Node',
      { b: '68', next: { b: '69', next: null } },
      { b: hexToBytes('68'), next: { b: hexToBytes('69'), next: null } },
    ],
  ])('turns the hex of %s %j into bytes', (type, value, bytes) => {
    const before = JSON.stringify(value);
    const converted = convertNestedBytes(value, type, TYPES);

    expect(converted).toEqual(bytes);
    expect(JSON.stringify(value)).toBe(before);
    if (bytes !== null) {
      expect(encode(converted, type)).toBe(encode(bytes, type));
    }
  });

  it('pins what the encoder makes of converted and of plain values', () => {
    expect(
      encode(convertNestedBytes(['6869'], 'List<bytes>'), 'List<bytes>'),
    ).toBe('00000001000000026869');
    expect(encode(['6869'], 'List<bytes>')).toBe('000000010000000406080609');
    expect(
      encode(convertNestedBytes({ b: '6869', n: 1 }, 'S', TYPES), 'S'),
    ).toBe('00000002686900000001');
  });

  it('leaves a leaf that is not hex as it is and converts the others', () => {
    expect(
      convertNestedBytes(['6869', 'hello', '686', 5, null], 'List<bytes>'),
    ).toEqual([HI, 'hello', '686', 5, null]);
    expect(convertNestedBytes({ n: 1 }, 'S', TYPES)).toEqual({ n: 1 });
    expect(convertNestedBytes({ b: 5, n: 1 }, 'S', TYPES)).toEqual({
      b: 5,
      n: 1,
    });
  });

  it.each([
    ['List<u32>', [1, 2]],
    ['List<String>', ['6869']],
    ['Plain', { n: 1, s: '6869' }],
    ['Loop', { next: { next: null } }],
    ['Color', '6869'],
    ['String', '6869'],
    ['list<bytes>', ['6869']],
    ['List<Bytes>', ['6869']],
    ['option<bytes>', '6869'],
    ['variadic<bytes>', ['6869']],
    ['multi<bytes,u32>', ['6869', 1]],
    ['tuple<bytes,u32>', ['6869', 1]],
    ['array2<bytes>', ['6869', '6869']],
    ['List<bytes>', '6869'],
    ['List<bytes>', { 0: '6869' }],
    ['S', '6869'],
    ['S', ['6869']],
    ['S', null],
  ])('returns the value of %s %j untouched', (type, value) => {
    expect(convertNestedBytes(value, type, TYPES)).toBe(value);
  });

  it('does not know a struct without the type table', () => {
    const value = { b: '6869', n: 1 };
    expect(convertNestedBytes(value, 'S')).toBe(value);
    expect(convertNestedBytes(value, 'S', {})).toBe(value);
  });
});

describe('hasValidNestedBytes', () => {
  it.each([
    ['List<bytes>', ['0x6869', '6869', '0X68AB']],
    ['List<bytes>', []],
    ['List<bytes>', ['']],
    ['List<bytes>', ['0x']],
    ['Option<List<bytes>>', null],
    ['Option<Option<bytes>>', '6869'],
    ['Option<Option<bytes>>', null],
    ['S', { b: '6869', n: 1 }],
    ['S', { b: '6869' }],
    ['S', { b: '6869', n: 'not a number', extra: 'hello' }],
    ['Deep', deep('0x6869')],
    ['Deep', { ...deep('6869'), maybe: null }],
    ['Deep', { ...deep('6869'), maybe: undefined }],
    ['Deep', { ...deep('6869'), lo: [null, null] }],
    ['Node', { b: '68', next: { b: '69', next: null } }],
    ['List<u32>', ['hello']],
    ['Plain', 'hello'],
    ['Loop', { next: 5 }],
    ['list<bytes>', ['hello']],
    ['variadic<bytes>', ['hello']],
  ])('passes %s %j', (type, value) => {
    expect(hasValidNestedBytes(value, type, TYPES)).toBe(true);
  });

  it.each([
    ['plain text', 'List<bytes>', ['hello']],
    ['an odd length', 'List<bytes>', ['0x686']],
    ['one bad leaf among good ones', 'List<bytes>', ['6869', 'zz']],
    ['a number', 'List<bytes>', [5]],
    ['null', 'List<bytes>', [null]],
    ['an object', 'List<bytes>', [{}]],
    ['a list', 'List<bytes>', [['6869']]],
    ['text in place of the list', 'List<bytes>', '6869'],
    ['an object in place of the list', 'List<bytes>', { 0: '6869' }],
    ['null in place of the list', 'List<bytes>', null],
    ['plain text under two options', 'Option<Option<bytes>>', 'hello'],
    ['plain text in a field', 'S', { b: 'hello', n: 1 }],
    ['a missing field', 'S', { n: 1 }],
    ['a null field', 'S', { b: null, n: 1 }],
    ['a number field', 'S', { b: 5, n: 1 }],
    ['a number in place of the struct', 'S', 5],
    ['null in place of the struct', 'S', null],
    ['a list in place of the struct', 'S', ['6869']],
    ['a bad struct in a list', 'List<S>', [{ b: '6869' }, { b: 'hello' }]],
    ['a bad nested struct', 'Deep', { ...deep('6869'), inner: { b: 'zz' } }],
    ['a missing nested struct', 'Deep', { ...deep('6869'), inner: undefined }],
    ['a bad list in a struct', 'Deep', { ...deep('6869'), list: ['zz'] }],
    ['a missing list in a struct', 'Deep', { ...deep('6869'), vec: undefined }],
    ['a bad option in a struct', 'Deep', { ...deep('6869'), maybe: 'zz' }],
    ['a bad list of lists', 'Deep', { ...deep('6869'), ll: [['zz']] }],
    ['a bad list of options', 'Deep', { ...deep('6869'), lo: [null, 'zz'] }],
    ['a bad struct down a chain', 'Node', { b: '68', next: { b: 'zz' } }],
  ])('refuses %s', (_label, type, value) => {
    expect(hasValidNestedBytes(value, type, TYPES)).toBe(false);
  });
});

describe('validateNestedBytes', () => {
  it('pins the texts', () => {
    expect(NESTED_BYTES_ERROR).toBe(
      'Every bytes value must be hex, for example 0x68656c6c6f',
    );
    expect(NESTED_BYTES_HINT).toBe('Bytes values as hex, with or without 0x');
  });

  it.each([
    ['List<bytes>', '["0x6869", "6869", "0X68AB"]'],
    ['List<bytes>', '[]'],
    ['List<bytes>', '[""]'],
    ['S', '{"b":"0x6869","n":1}'],
    ['S', '{"b":"6869","n":1,"extra":"hello"}'],
    ['Deep', JSON.stringify(deep('0x6869'))],
  ])('passes %s holding %s', (type, text) => {
    expect(validateNestedBytes(text, type, TYPES)).toBe(true);
  });

  // An optional argument may stay empty; the form holds [] before any typing.
  it.each([[''], [undefined], [null], [[]]])(
    'passes %j, which is no text to read',
    value => {
      expect(validateNestedBytes(value, 'List<bytes>', TYPES)).toBe(true);
    },
  );

  it.each([
    ['List<bytes>', '["hello"]'],
    ['List<bytes>', '["0x686"]'],
    ['List<bytes>', '[5]'],
    ['List<bytes>', '[null]'],
    ['List<bytes>', '"6869"'],
    ['List<bytes>', '{}'],
    ['List<bytes>', 'null'],
    ['List<bytes>', 'not json'],
    ['List<bytes>', '["6869"'],
    ['List<bytes>', '0x6869'],
    ['List<bytes>', ' '],
    ['S', '{"n":1}'],
    ['S', '{"b":5,"n":1}'],
    ['S', '{"b":"hello","n":1}'],
    ['S', '5'],
    ['S', 'null'],
    ['S', '{"b":"6869"'],
    ['Deep', JSON.stringify(deep('hello'))],
    ['Deep', JSON.stringify({ ...deep('6869'), ll: [['zz']] })],
  ])('refuses %s holding %s', (type, text) => {
    expect(validateNestedBytes(text, type, TYPES)).toBe(NESTED_BYTES_ERROR);
  });

  it.each([
    ['List<u32>', 'not json'],
    ['List<String>', '["hello"]'],
    ['Plain', '{"n":'],
    ['Loop', 'not json'],
    ['variadic<bytes>', '["hello"]'],
    [undefined, 'not json'],
  ])('does not read %s holding %s, which has no bytes', (type, text) => {
    const parse = jest.spyOn(JSON, 'parse');
    try {
      expect(validateNestedBytes(text, type, TYPES)).toBe(true);
      expect(parse).not.toHaveBeenCalled();
    } finally {
      parse.mockRestore();
    }
  });
});

describe('a number array at a bytes position', () => {
  it.each([
    ['S', { b: [104, 105], n: 1 }, { b: HI, n: 1 }],
    ['List<bytes>', [[104, 105]], [HI]],
    ['List<bytes>', [[0, 255], []], [hexToBytes('00ff'), new Uint8Array()]],
    ['List<bytes>', [[104, 105], '6869'], [HI, HI]],
    ['Option<List<bytes>>', [[104, 105]], [HI]],
    ['List<S>', [{ b: [104, 105], n: 1 }], [{ b: HI, n: 1 }]],
    ['Deep', deep([104, 105]), deep(HI)],
  ])('passes %s %j and encodes it as the same bytes', (type, value, bytes) => {
    expect(hasValidNestedBytes(value, type, TYPES)).toBe(true);
    expect(validateNestedBytes(JSON.stringify(value), type, TYPES)).toBe(true);

    const converted = convertNestedBytes(value, type, TYPES);
    expect(encode(converted, type)).toBe(encode(bytes, type));
  });

  it('hands the array to the encoder as it is', () => {
    const leaf = [104, 105];
    const converted = convertNestedBytes([leaf], 'List<bytes>') as unknown[];
    expect(converted[0]).toBe(leaf);
  });

  it.each([
    ['256', [256]],
    ['-1', [-1]],
    ['a fraction', [1.5]],
    ['a text', ['68']],
    ['null', [null]],
    ['a nested array', [[104]]],
    ['an object', [{}]],
    ['a boolean', [true]],
    ['one bad number among good ones', [104, 256, 105]],
  ])('refuses an array holding %s', (_label, leaf) => {
    expect(hasValidNestedBytes([leaf], 'List<bytes>', TYPES)).toBe(false);
    expect(hasValidNestedBytes({ b: leaf, n: 1 }, 'S', TYPES)).toBe(false);
    expect(
      validateNestedBytes(JSON.stringify({ b: leaf, n: 1 }), 'S', TYPES),
    ).toBe(NESTED_BYTES_ERROR);
  });
});

describe('an ABI that is not well formed', () => {
  const MALFORMED: [string, unknown][] = [
    [
      'a field without a type',
      { B: { type: 'struct', fields: [{ name: 'a' }] } },
    ],
    [
      'a field type that is a number',
      { B: { type: 'struct', fields: [{ name: 'a', type: 5 }] } },
    ],
    [
      'a field type that is null',
      { B: { type: 'struct', fields: [{ name: 'a', type: null }] } },
    ],
    ['a field that is null', { B: { type: 'struct', fields: [null] } }],
    ['a field that is a text', { B: { type: 'struct', fields: ['bytes'] } }],
    ['a struct without fields', { B: { type: 'struct' } }],
    ['fields that are null', { B: { type: 'struct', fields: null } }],
    ['fields that are a text', { B: { type: 'struct', fields: 'bytes' } }],
    [
      'fields that are an object',
      { B: { type: 'struct', fields: { a: { name: 'a', type: 'bytes' } } } },
    ],
    ['a struct that is null', { B: null }],
    ['a struct that is a text', { B: 'struct' }],
    ['a struct name that is not in the table', { Other: TYPES.S }],
    ['a table that is a text', 'bytes'],
    ['a table that is a number', 5],
    ['a table that is null', null],
    ['a table that is a list', [TYPES.S]],
  ];

  it.each(MALFORMED)('reads %s as no bytes', (_label, table) => {
    const types = table as Record<string, never>;
    const value = { a: 'hello' };

    expect(nestedBytesType('B', types, 'struct')).toBeUndefined();
    expect(nestedBytesType('B', types, 'object')).toBeUndefined();
    expect(nestedBytesType('List<B>', types, 'array')).toBeUndefined();
    expect(nestedBytesType('B', types)).toBeUndefined();
    expect(hasValidNestedBytes(value, 'B', types)).toBe(true);
    expect(convertNestedBytes(value, 'B', types)).toBe(value);
    expect(convertNestedBytes([value], 'List<B>', types)).toEqual([value]);
    expect(validateNestedBytes('{"a":"hello"}', 'B', types)).toBe(true);
  });

  it('still reads the well formed fields next to a bad one', () => {
    const types = {
      B: {
        type: 'struct',
        fields: [{ name: 'a' }, null, { name: 'b', type: 'bytes' }],
      },
    } as unknown as Record<string, never>;

    expect(nestedBytesType('B', types, 'struct')).toBe('B');
    expect(convertNestedBytes({ a: 1, b: '6869' }, 'B', types)).toEqual({
      a: 1,
      b: HI,
    });
    expect(hasValidNestedBytes({ a: 1, b: 'hello' }, 'B', types)).toBe(false);
  });

  it.each([[undefined], [null], [5], [{}], [['bytes']]])(
    'reads the type %j as no bytes',
    type => {
      const bad = type as unknown as string;
      const value = ['hello'];

      expect(isBytesArgument(bad)).toBe(false);
      expect(nestedBytesType(bad, TYPES)).toBeUndefined();
      expect(nestedBytesType(bad, TYPES, 'array')).toBeUndefined();
      expect(nestedBytesType(bad, TYPES, 'struct')).toBeUndefined();
      expect(hasValidNestedBytes(value, bad, TYPES)).toBe(true);
      expect(convertNestedBytes(value, bad, TYPES)).toBe(value);
      expect(validateNestedBytes('["hello"]', bad, TYPES)).toBe(true);
    },
  );
});
