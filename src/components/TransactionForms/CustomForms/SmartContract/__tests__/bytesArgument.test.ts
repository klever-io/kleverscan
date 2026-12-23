import { encodeByType } from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';
import {
  BYTES_ERROR,
  isBytesArgument,
  isBytesType,
  isHex,
  stripHexPrefix,
  validateBytes,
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
  it.each([...BYTES_TYPES, ...BYTES_TYPES.map(type => `Option<${type}>`)])(
    'accepts %s',
    rawType => {
      expect(isBytesArgument(rawType)).toBe(true);
    },
  );

  it.each([
    'Option<Option<bytes>>',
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
