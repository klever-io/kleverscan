import { TextDecoder, TextEncoder } from 'util';

Object.assign(global, { TextEncoder, TextDecoder });

jest.mock('react-syntax-highlighter', () => ({}), { virtual: true });
jest.mock('react-syntax-highlighter/dist/cjs/prism-light', () => ({}), {
  virtual: true,
});
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: jest.fn(() => ({ metadata: '', setMetadata: jest.fn() })),
}));
jest.mock('@/contexts/contract', () => ({
  useContract: jest.fn(() => ({
    payload: null,
    formSend: jest.fn(),
    resetFormsData: jest.fn(),
  })),
}));
jest.mock('react-hook-form', () => ({
  useFormContext: jest.fn(() => ({
    handleSubmit: jest.fn(),
    watch: jest.fn(),
    getValues: jest.fn(),
  })),
  useFieldArray: jest.fn(() => ({
    fields: [],
    append: jest.fn(),
    remove: jest.fn(),
    replace: jest.fn(),
  })),
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));
jest.mock('next/router', () => ({
  useRouter: jest.fn(() => ({ query: {} })),
}));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('@/utils/hooks', () => ({
  useDidUpdateEffect: jest.fn(),
}));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: jest.fn(() => 'mainnet'),
}));

import type { ABIType } from '@/types/contracts';
import { argumentFails, argumentKind, parseArgument } from '../index';
import { validateIntegerArgument } from '../integerArgument';
import {
  UNSUPPORTED_ERROR,
  validateEnumArgument,
  validateListArgument,
  validateStructArgument,
  validateVariadicArgument,
} from '../structArgument';

const ZERO_ADDRESS =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
const ZEROS = '0'.repeat(64);
const BIG = '1000000000000000001';
const BIG_HEX = '0de0b6b3a7640001';
const U64_MAX = '18446744073709551615';

const types = {
  E: {
    type: 'enum',
    variants: [
      { name: 'A', discriminant: 0 },
      { name: 'B', discriminant: 1 },
    ],
  },
  All: {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u8' },
      { name: 'w', type: 'u32' },
      { name: 'x', type: 'u64' },
      { name: 's', type: 'i8' },
      { name: 't', type: 'i64' },
      { name: 'big', type: 'BigUint' },
      { name: 'flag', type: 'bool' },
      { name: 'to', type: 'Address' },
      { name: 'text', type: 'String' },
      { name: 'data', type: 'bytes' },
      { name: 'mode', type: 'E' },
    ],
  },
  Signed: {
    type: 'struct',
    fields: [
      { name: 'a', type: 'i8' },
      { name: 'b', type: 'i16' },
      { name: 'c', type: 'i32' },
      { name: 'd', type: 'i64' },
      { name: 'e', type: 'isize' },
    ],
  },
  Wide: { type: 'struct', fields: [{ name: 'y', type: 'BigInt' }] },
  U: { type: 'struct', fields: [{ name: 'a', type: 'u64' }] },
  F: {
    type: 'struct',
    fields: [
      { name: 'flag', type: 'bool' },
      { name: 's', type: 'String' },
    ],
  },
  T: { type: 'struct', fields: [{ name: 'e', type: 'E' }] },
} as unknown as Record<string, ABIType>;
const abi = { types };

const ALL = JSON.stringify({
  n: 5,
  w: 70000,
  x: U64_MAX,
  s: -5,
  t: -1,
  big: BIG,
  flag: true,
  to: ZERO_ADDRESS,
  text: 'hi',
  data: '6869',
  mode: 'B',
});
const ALL_HEX = [
  '05',
  '00011170',
  'ffffffffffffffff',
  'fb',
  'ffffffffffffffff',
  `00000008${BIG_HEX}`,
  '01',
  ZEROS,
  '000000026869',
  '000000026869',
  '01',
].join('');

const refusedAs = (type: string, subject = 'This value') =>
  `${subject} cannot be sent as ${type} from this form yet`;
const inQuotes = (token: string) =>
  `Put ${token} in quotes: a number this long loses digits`;

describe('values that go out exactly as they are given', () => {
  it.each<[string, unknown, string | undefined, string]>([
    ['u8', '5', undefined, '05'],
    ['u32', '70000', undefined, '011170'],
    ['u64', U64_MAX, undefined, 'ffffffffffffffff'],
    ['i8', '-5', undefined, 'fb'],
    ['i64', '-1', undefined, 'ffffffffffffffff'],
    ['i64', '127', undefined, '7f'],
    ['BigUint', BIG, undefined, BIG_HEX],
    ['bool', 'true', undefined, '01'],
    ['bool', false, 'checkbox', '00'],
    ['Address', ZERO_ADDRESS, undefined, ZEROS],
    ['String', 'hi', undefined, '6869'],
    ['bytes', '0x6869', undefined, '6869'],
    ['E', 'B', undefined, '01'],
    ['E', '1', undefined, '01'],
    ['E', 0, 'enum', '00'],
    ['All', ALL, 'struct', ALL_HEX],
    ['List<u64>', '[1,2]', 'array', '00000000000000010000000000000002'],
    ['Option<u8>', '5', undefined, '0105'],
    ['Option<String>', 'hi', undefined, '01000000026869'],
    ['Option<u64>', '7', undefined, '010000000000000007'],
    ['Option<E>', 'B', undefined, '0101'],
    ['Option<bool>', 'false', undefined, '0100'],
    ['Option<i16>', '200', undefined, '0100c8'],
  ])('sends %s holding %p (%s) as %s', (type, value, jsType, hex) => {
    expect(parseArgument(value, type, abi, jsType)).toBe(hex);
    expect(argumentFails(value, type, abi, jsType)).toBe(false);
  });

  it('refuses a negative BigInt, as before', () => {
    expect(parseArgument('-5', 'BigInt', abi)).toBe('');
    expect(argumentFails('-5', 'BigInt', abi)).toBe(true);
  });
});

describe('a variadic or multi argument', () => {
  it.each<[string, unknown, string | undefined]>([
    ['variadic<bool>', '[false]', 'variadic'],
    ['variadic<bool>', '[true]', undefined],
    ['variadic<String>', '["a","b"]', 'variadic'],
    ['variadic<bytes>', '["6869"]', 'variadic'],
    ['variadic<u64>', '[5]', 'variadic'],
    ['variadic<u64>', '5', undefined],
    ['variadic<u64>', '[]', 'variadic'],
    ['multi<bytes,u32>', '["6869",1]', 'variadic'],
    ['multi<u8,u8>', '[1,2]', undefined],
  ])('is refused: %s holding %p (%s)', (type, value, jsType) => {
    expect(parseArgument(value, type, abi, jsType)).toBe('');
    expect(argumentFails(value, type, abi, jsType)).toBe(true);
    expect(parseArgument(value, type, null, jsType)).toBe('');
    expect(argumentFails(value, type, null, jsType)).toBe(true);
    expect(validateVariadicArgument(value, type, jsType)).toBe(
      UNSUPPORTED_ERROR,
    );
  });

  it.each([[''], [[]], [undefined], [null]])(
    'is no value and no failure while it holds %p',
    value => {
      expect(parseArgument(value, 'variadic<u64>', abi, 'variadic')).toBe('');
      expect(argumentFails(value, 'variadic<u64>', abi, 'variadic')).toBe(
        false,
      );
      expect(validateVariadicArgument(value, 'variadic<u64>')).toBe(true);
    },
  );

  it('leaves a list to its own rules', () => {
    expect(validateVariadicArgument('[1]', 'List<u64>', 'array')).toBe(true);
    expect(validateVariadicArgument('5', 'u64')).toBe(true);
  });
});

describe('a signed integer the encoder writes as unsigned bytes', () => {
  it.each<[string, unknown]>([
    ['i16', '200'],
    ['i16', 200],
    ['i16', '128'],
    ['i16', '255'],
    ['i32', '32768'],
    ['isize', '255'],
    ['i64', '128'],
    ['BigInt', '128'],
    ['BigInt', 255],
    ['BigInt', '32768'],
  ])('refuses %s holding %p at top level', (type, value) => {
    expect(parseArgument(value, type, abi)).toBe('');
    expect(argumentFails(value, type, abi)).toBe(true);
    expect(validateIntegerArgument(value, type)).toBe(refusedAs(type));
  });

  it('refuses a BigInt starting at 0x80 under an Option, in a struct and in a list', () => {
    expect(parseArgument('128', 'Option<BigInt>', abi)).toBe('');
    expect(validateIntegerArgument('128', 'Option<BigInt>')).toBe(
      refusedAs('BigInt'),
    );
    expect(validateStructArgument('{"y":128}', 'Wide', types)).toBe(
      refusedAs('BigInt', 'Field "y" in Wide'),
    );
    expect(validateListArgument('[1,128]', 'List<BigInt>', types)).toBe(
      refusedAs('BigInt', 'Item 2 of List<BigInt>'),
    );
  });

  it.each<[string, string, string]>([
    ['i8', '127', '7f'],
    ['i8', '-128', '80'],
    ['i16', '127', '7f'],
    ['i16', '256', '0100'],
    ['i16', '32767', '7fff'],
    ['i16', '-1', 'ffff'],
    ['i16', '-200', 'ff38'],
    ['i32', '-1', 'ffffffff'],
    ['i32', '-2147483648', '80000000'],
    ['isize', '-1', 'ffffffff'],
    ['i64', '-9223372036854775808', '8000000000000000'],
    ['i64', '32767', '7fff'],
    ['BigInt', '127', '7f'],
    ['BigInt', '256', '0100'],
    ['Option<BigInt>', '127', '01000000017f'],
    ['u16', '200', 'c8'],
    ['u64', '128', '80'],
    ['BigUint', '255', 'ff'],
  ])('still sends %s holding %s as %s', (type, value, hex) => {
    expect(validateIntegerArgument(value, type)).toBe(true);
    expect(parseArgument(value, type, abi)).toBe(hex);
    expect(argumentFails(value, type, abi)).toBe(false);
  });

  it('sends a signed field of a fixed width at its full width, either sign', () => {
    const low = '{"a":-128,"b":-200,"c":-1,"d":-1,"e":-2}';
    expect(validateStructArgument(low, 'Signed', types)).toBe(true);
    expect(parseArgument(low, 'Signed', abi, 'struct')).toBe(
      '80' + 'ff38' + 'ffffffff' + 'ffffffffffffffff' + 'fffffffe',
    );
    const high = '{"a":127,"b":200,"c":32768,"d":128,"e":255}';
    expect(validateStructArgument(high, 'Signed', types)).toBe(true);
    expect(parseArgument(high, 'Signed', abi, 'struct')).toBe(
      '7f' + '00c8' + '00008000' + '0000000000000080' + '000000ff',
    );
    expect(parseArgument('[-1,200]', 'List<i16>', abi, 'array')).toBe(
      'ffff00c8',
    );
    expect(validateStructArgument('{"y":127}', 'Wide', types)).toBe(true);
    expect(parseArgument('{"y":127}', 'Wide', abi, 'struct')).toBe(
      '000000017f',
    );
  });
});

describe('a JSON number too long to keep its digits', () => {
  it.each<[string, string, string | undefined, string]>([
    ['U', `{"a":${BIG}}`, 'struct', BIG],
    ['U', '{"a":18446744073709551615}', 'struct', U64_MAX],
    ['U', '{"a":1e21}', 'struct', '1e21'],
    ['U', '{"a":1.0000000000000000001}', 'struct', '1.0000000000000000001'],
    ['List<u64>', `[1,${BIG}]`, 'array', BIG],
    [
      'List<BigUint>',
      '[-1234567890123456789]',
      'array',
      '-1234567890123456789',
    ],
    ['List<U>', `[{"a":${BIG}}]`, 'array', BIG],
    ['Option<U>', `{"a":${BIG}}`, undefined, BIG],
  ])('refuses %s holding %s', (type, text, jsType, token) => {
    const rule = type.includes('List')
      ? validateListArgument(text, type, types, jsType)
      : validateStructArgument(text, type, types);
    expect(rule).toBe(inQuotes(token));
    expect(parseArgument(text, type, abi, jsType)).toBe('');
    expect(argumentFails(text, type, abi, jsType)).toBe(true);
  });

  it.each<[string, string, string | undefined, string]>([
    ['U', `{"a":"${BIG}"}`, 'struct', BIG_HEX],
    ['U', `{"a":"${U64_MAX}"}`, 'struct', 'ffffffffffffffff'],
    ['U', '{"a":999999999999999}', 'struct', '00038d7ea4c67fff'],
    ['List<u64>', `["${BIG}"]`, 'array', BIG_HEX],
    ['List<BigUint>', `["${BIG}"]`, 'array', `00000008${BIG_HEX}`],
    ['List<U>', `[{"a":"${BIG}"}]`, 'array', BIG_HEX],
  ])('sends %s holding %s exactly', (type, text, jsType, hex) => {
    const rule = type.includes('List')
      ? validateListArgument(text, type, types, jsType)
      : validateStructArgument(text, type, types);
    expect(rule).toBe(true);
    expect(parseArgument(text, type, abi, jsType)).toBe(hex);
    expect(argumentFails(text, type, abi, jsType)).toBe(false);
  });

  it('leaves digits inside a quoted text alone', () => {
    const text = '{"flag":true,"s":"id \\"12345678901234567890\\" 1e99"}';
    expect(validateStructArgument(text, 'F', types)).toBe(true);
    expect(argumentFails(text, 'F', abi, 'struct')).toBe(false);
    expect(
      validateListArgument('["12345678901234567890"]', 'List<String>', types),
    ).toBe(true);
  });
});

describe('a bool given as a number in a struct or a list', () => {
  it.each<[string, string, string | undefined, string]>([
    ['F', '{"flag":1,"s":"x"}', 'struct', '010000000178'],
    ['F', '{"flag":0,"s":"x"}', 'struct', '000000000178'],
    ['List<bool>', '[0,1]', 'array', '0001'],
  ])('sends %s holding %s as its bool', (type, text, jsType, hex) => {
    const rule = type.includes('List')
      ? validateListArgument(text, type, types, jsType)
      : validateStructArgument(text, type, types);
    expect(rule).toBe(true);
    expect(parseArgument(text, type, abi, jsType)).toBe(hex);
  });

  it('still refuses any other number, a text for a bool and a number for a text', () => {
    expect(validateStructArgument('{"flag":2,"s":"x"}', 'F', types)).toBe(
      'Field "flag" in F must be true or false',
    );
    expect(validateStructArgument('{"flag":"1","s":"x"}', 'F', types)).toBe(
      'Field "flag" in F must be true or false',
    );
    expect(validateListArgument('[1,-1]', 'List<bool>', types)).toBe(
      'Item 2 of List<bool> must be true or false',
    );
    expect(validateStructArgument('{"flag":true,"s":1}', 'F', types)).toBe(
      'Field "s" in F must be text in quotes',
    );
  });
});

describe('an enum given as a number', () => {
  const NOT_E = 'This value is not a variant of E';

  it.each<[string, unknown, string | undefined]>([
    ['E', '5', undefined],
    ['E', 5, 'enum'],
    ['E', '1.5', undefined],
    ['E', '-1', undefined],
    ['Option<E>', '2', undefined],
    ['Option<E>', 2, 'enum'],
  ])('refuses %s holding %p (%s), no variant', (type, value, jsType) => {
    expect(validateEnumArgument(value, type, types)).toBe(NOT_E);
    expect(parseArgument(value, type, abi, jsType)).toBe('');
    expect(argumentFails(value, type, abi, jsType)).toBe(true);
  });

  it.each<[string, unknown, string | undefined, string]>([
    ['E', '0', undefined, '00'],
    ['E', 1, 'enum', '01'],
    ['E', 'A', undefined, '00'],
    ['Option<E>', '1', undefined, '0101'],
    ['Option<E>', 0, 'enum', '0100'],
  ])('sends %s holding %p (%s) as %s', (type, value, jsType, hex) => {
    expect(validateEnumArgument(value, type, types)).toBe(true);
    expect(parseArgument(value, type, abi, jsType)).toBe(hex);
  });

  it('refuses the number of no variant in a list and in a struct field', () => {
    expect(validateListArgument('[1,7]', 'List<E>', types)).toBe(
      'Item 2 of List<E> is not a variant of E',
    );
    expect(validateListArgument('["5"]', 'List<E>', types)).toBe(
      'Item 1 of List<E> is not a variant of E',
    );
    expect(validateStructArgument('{"e":5}', 'T', types)).toBe(
      'Field "e" in T is not a variant of E',
    );
  });

  it('sends the number or the name of a variant in a list and in a struct field', () => {
    expect(validateListArgument('[1,"A"]', 'List<E>', types)).toBe(true);
    expect(parseArgument('[1,"A"]', 'List<E>', abi, 'array')).toBe('0100');
    expect(validateStructArgument('{"e":1}', 'T', types)).toBe(true);
    expect(parseArgument('{"e":1}', 'T', abi, 'struct')).toBe('01');
  });

  it('has nothing to check a number against without the ABI of the enum', () => {
    expect(validateEnumArgument(5, 'E', undefined)).toBe(true);
    expect(validateEnumArgument(5, 'E', {})).toBe(true);
    expect(validateEnumArgument('', 'E', types)).toBe(true);
    expect(validateEnumArgument('5', 'u8', types)).toBe(true);
  });
});

describe('the kind an argument is read and drawn as', () => {
  it.each<[unknown, string]>([
    ['Address', 'string'],
    ['bool', 'checkbox'],
    ['Option<bool>', 'checkbox'],
    ['u64', 'number'],
    ['List<u8>', 'array'],
    ['variadic<u8>', 'variadic'],
    ['E', 'enum'],
    ['Option<E>', 'enum'],
    ['All', 'struct'],
    ['KdaTokenType', 'string'],
    ['array32<u8>', 'array32'],
    ['Option<All>', 'All'],
    ['Unknown', 'text'],
    ['', 'text'],
    [undefined, 'text'],
    [5, 'text'],
  ])('reads %p as %s', (rawType, kind) => {
    expect(argumentKind(rawType, types)).toBe(kind);
  });
});

describe('an integer handed over as a number above 2^53', () => {
  // An old link holds such a number; its digits were lost when it was made.
  it.each([
    ['u64', 12345678901234567890],
    ['BigUint', 1e30],
  ])('refuses it for %s, where its text would be exact', (type, value) => {
    expect(typeof validateIntegerArgument(value, type)).toBe('string');
    expect(validateIntegerArgument(String(BigInt(2) ** BigInt(60)), type)).toBe(
      true,
    );
  });

  it('still takes a number that is exact', () => {
    expect(validateIntegerArgument(9007199254740991, 'u64')).toBe(true);
  });
});

describe('a sized signed integer in the form', () => {
  // Under an Option< it is written at full width, so 200 is exact there.
  it('takes 200 as Option<i16> and refuses it as a plain i16', () => {
    expect(validateIntegerArgument('200', 'Option<i16>')).toBe(true);
    expect(typeof validateIntegerArgument('200', 'i16')).toBe('string');
  });
});
