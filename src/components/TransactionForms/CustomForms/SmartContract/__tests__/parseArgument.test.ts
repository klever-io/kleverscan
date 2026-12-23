import { TextDecoder, TextEncoder } from 'util';
import {
  bytesToHex,
  encodeByType,
  getJSType,
} from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';

Object.assign(global, { TextEncoder, TextDecoder });

const emptyAbi = { types: {} } as ContractABI;

const encodeToHex = (
  value: unknown,
  type: string,
  abi: ContractABI = emptyAbi,
  nested = false,
): string => bytesToHex(encodeByType(value, type, abi, nested));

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
import { parseArgument } from '../index';
import type { ABIMap } from '../index';

describe('parseArgument', () => {
  it('encodes primitive values', () => {
    expect(parseArgument(100, 'u64', null)).toBe(encodeToHex(100, 'u64'));
    expect(parseArgument(42, 'u32', null)).toBe(encodeToHex(42, 'u32'));
    expect(parseArgument(5, 'u8', null)).toBe(encodeToHex(5, 'u8'));
    expect(parseArgument(1000000, 'BigUint', null)).toBe(
      encodeToHex(1000000, 'BigUint'),
    );
    expect(parseArgument('KLV', 'TokenIdentifier', null)).toBe(
      encodeToHex('KLV', 'TokenIdentifier'),
    );
    expect(parseArgument(true, 'bool', null)).toBe('01');
  });

  it('returns empty string for invalid primitive values', () => {
    expect(parseArgument(NaN, 'u64', null)).toBe('');
    expect(parseArgument(null, 'u64', null)).toBe('');
    expect(parseArgument(undefined, 'u64', null)).toBe('');
  });

  it('encodes Option<T> values with a single option prefix', () => {
    expect(parseArgument(42, 'Option<u64>', null)).toBe(
      `01${encodeToHex(42, 'u64', emptyAbi, true)}`,
    );
    expect(parseArgument(false, 'Option<bool>', null)).toBe('0100');
    expect(parseArgument(null, 'Option<u64>', null)).toBe('');
  });

  it('encodes structs from JSON input', () => {
    const abi = {
      types: {
        MyStruct: {
          type: 'struct',
          fields: [
            { name: 'amount', type: 'u64' },
            { name: 'flag', type: 'bool' },
          ],
        },
      },
    } as ABIMap;

    expect(
      parseArgument(
        JSON.stringify({ amount: 100, flag: true }),
        'MyStruct',
        abi,
        'object',
      ),
    ).toBe(
      encodeToHex(
        { amount: 100, flag: true },
        'MyStruct',
        abi as ContractABI,
      ),
    );
  });

  it('returns empty string for invalid struct input or missing ABI context', () => {
    const abi = {
      types: {
        MyStruct: {
          type: 'struct',
          fields: [{ name: 'amount', type: 'u64' }],
        },
      },
    } as ABIMap;

    expect(parseArgument('not json', 'MyStruct', abi, 'object')).toBe('');
    expect(parseArgument('{}', 'MyStruct', null, 'object')).toBe('');
  });

  it('encodes list arguments from JSON input', () => {
    expect(parseArgument(JSON.stringify([1, 2, 3]), 'List<u64>', emptyAbi as ABIMap, 'array')).toBe(
      encodeToHex([1, 2, 3], 'List<u64>'),
    );
    expect(
      parseArgument(
        JSON.stringify([1, 2]),
        'Option<List<u64>>',
        emptyAbi as ABIMap,
        'array',
      ),
    ).toBe(`01${encodeToHex([1, 2], 'List<u64>')}`);
  });

  it('returns empty string for invalid or empty list input', () => {
    expect(parseArgument('not an array', 'List<u64>', emptyAbi as ABIMap, 'array')).toBe('');
    expect(parseArgument('[]', 'List<u64>', emptyAbi as ABIMap, 'array')).toBe('');
    expect(
      parseArgument('{"amount":1}', 'List<u64>', emptyAbi as ABIMap, 'array'),
    ).toBe('');
  });

  it('maps enum inputs to their numeric discriminant encoding', () => {
    const abi = {
      types: {
        MyEnum: {
          type: 'enum',
          variants: [{ name: 'Ready', discriminant: 0, fields: [] }],
        },
      },
    } as ABIMap;

    expect(parseArgument(0, 'MyEnum', abi, 'MyEnum')).toBe('00');
  });

  it('preserves zero values and empty string encodings', () => {
    expect(parseArgument(0, 'u64', null)).toBe('00');
    expect(parseArgument('', 'TokenIdentifier', null)).toBe('');
  });

  describe('bytes arguments', () => {
    const HELLO = new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f]);
    const BYTES_TYPES = ['bytes', 'BoxedBytes', '&[u8]', 'Vec<u8>'];

    it.each(BYTES_TYPES)('sends the bytes of a hex value for %s', type => {
      expect(encodeToHex(HELLO, type)).toBe('68656c6c6f');

      expect(parseArgument('0x68656c6c6f', type, null)).toBe('68656c6c6f');
      expect(parseArgument('68656c6c6f', type, null)).toBe('68656c6c6f');
      expect(parseArgument('0X68656C6C6F', type, null)).toBe('68656c6c6f');
      expect(parseArgument('68656C6C6F', type, null, 'string')).toBe(
        '68656c6c6f',
      );
    });

    it.each(BYTES_TYPES)(
      'wraps the bytes of a hex value for Option<%s>',
      type => {
        const some = `01${encodeToHex(HELLO, type, emptyAbi, true)}`;
        expect(some).toBe('010000000568656c6c6f');

        expect(parseArgument('0x68656c6c6f', `Option<${type}>`, null)).toBe(
          some,
        );
        expect(parseArgument('68656C6C6F', `Option<${type}>`, null)).toBe(some);
      },
    );

    it('reads an empty value and a bare prefix as zero bytes', () => {
      expect(parseArgument('', 'bytes', null)).toBe('');
      expect(parseArgument('0x', 'bytes', null)).toBe('');
      expect(parseArgument('', 'Option<bytes>', null)).toBe('0100000000');
      expect(parseArgument('0x', 'Option<bytes>', null)).toBe('0100000000');
    });

    // What the encoder made of a string before: kept, so other callers of
    // parseArgument see no change for input the form rule refuses.
    it.each(['hello', '0x686', '686', '0xzz', ' 68', '68 65'])(
      'keeps the old output for "%s", which is not hex',
      value => {
        expect(parseArgument(value, 'bytes', null)).toBe(
          encodeToHex(value, 'bytes'),
        );
        expect(parseArgument(value, 'Option<bytes>', null)).toBe(
          `01${encodeToHex(value, 'bytes', emptyAbi, true)}`,
        );
      },
    );

    it('pins the old output for plain text', () => {
      expect(parseArgument('hello', 'bytes', null)).toBe('0h0e0l0l0o');
    });

    it.each(['String', 'ManagedBuffer', '&str', 'TokenIdentifier'])(
      'keeps a hex-looking value of %s as text',
      type => {
        expect(parseArgument('68656c6c6f', type, null)).toBe(
          encodeToHex('68656c6c6f', type),
        );
        expect(parseArgument('68656c6c6f', `Option<${type}>`, null)).toBe(
          `01${encodeToHex('68656c6c6f', type, emptyAbi, true)}`,
        );
      },
    );

    it('leaves bytes inside a list unconverted', () => {
      expect(
        parseArgument(
          JSON.stringify(['6869']),
          'List<bytes>',
          emptyAbi as ABIMap,
          'array',
        ),
      ).toBe(encodeToHex(['6869'], 'List<bytes>'));
    });
  });

  it('keeps getJSType expectations aligned with the ABI helpers in use', () => {
    expect(getJSType('u64')).toBe('number');
    expect(getJSType('bool')).toBe('checkbox');
    expect(getJSType('List<u64>')).toBe('array');
    expect(getJSType('Option<Address>')).toBe('string');
  });
});
