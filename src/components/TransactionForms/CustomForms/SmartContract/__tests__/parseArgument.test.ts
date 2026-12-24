import { TextDecoder, TextEncoder } from 'util';
import {
  bytesToHex,
  encodeByType,
  getJSType,
  hexToBytes,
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
import { argumentFails, parseArgument } from '../index';
import type { ABIMap } from '../index';
import { nestedBytesType, validateNestedBytes } from '../bytesArgument';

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
      encodeToHex({ amount: 100, flag: true }, 'MyStruct', abi as ContractABI),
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
    expect(
      parseArgument(
        JSON.stringify([1, 2, 3]),
        'List<u64>',
        emptyAbi as ABIMap,
        'array',
      ),
    ).toBe(encodeToHex([1, 2, 3], 'List<u64>'));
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
    expect(
      parseArgument('not an array', 'List<u64>', emptyAbi as ABIMap, 'array'),
    ).toBe('');
    expect(parseArgument('[]', 'List<u64>', emptyAbi as ABIMap, 'array')).toBe(
      '',
    );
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

  it('reads the text of a bool instead of sending any text as true', () => {
    expect(parseArgument('true', 'bool', null)).toBe('01');
    expect(parseArgument(' TRUE ', 'bool', null)).toBe('01');
    expect(parseArgument('1', 'bool', null)).toBe('01');
    expect(parseArgument('false', 'bool', null)).toBe('00');
    expect(parseArgument('False', 'bool', null)).toBe('00');
    expect(parseArgument('0', 'bool', null)).toBe('00');
    expect(parseArgument('false', 'Option<bool>', null)).toBe('0100');
    expect(parseArgument('false', 'Option<Option<bool>>', null)).toBe('010100');
    expect(parseArgument('yes', 'bool', null)).toBe('');
    expect(argumentFails('yes', 'bool', null)).toBe(true);
    expect(argumentFails('false', 'bool', null)).toBe(false);
  });

  it('keeps the value a checkbox gives for a bool', () => {
    expect(parseArgument(true, 'bool', null, 'checkbox')).toBe('01');
    expect(parseArgument(false, 'bool', null, 'checkbox')).toBe('00');
    expect(parseArgument(false, 'Option<bool>', null, 'checkbox')).toBe('0100');
    expect(argumentFails(false, 'bool', null, 'checkbox')).toBe(false);
  });

  it('sends an enum by its variant name and under the type the form gives', () => {
    const abi = {
      types: {
        Mode: {
          type: 'enum',
          variants: [
            { name: 'Off', discriminant: 0, fields: [] },
            { name: 'On', discriminant: 1, fields: [] },
          ],
        },
      },
    } as ABIMap;

    expect(parseArgument('On', 'Mode', abi)).toBe('01');
    expect(parseArgument('Off', 'Mode', abi)).toBe('00');
    expect(parseArgument('1', 'Mode', abi)).toBe('01');
    expect(parseArgument(1, 'Mode', abi, 'enum')).toBe('01');
    expect(parseArgument(0, 'Mode', abi, 'enum')).toBe('00');
    // A dropdown nobody chose from is no value, not the first variant.
    expect(parseArgument('', 'Mode', abi, 'enum')).toBe('');
    expect(parseArgument('', 'Mode', abi)).toBe('');
    expect(parseArgument('Maybe', 'Mode', abi)).toBe('');
    expect(argumentFails('Maybe', 'Mode', abi)).toBe(true);
    expect(argumentFails('On', 'Mode', abi)).toBe(false);
  });

  it('sends an explicit empty list under an Option as a value', () => {
    const abi = emptyAbi as ABIMap;
    expect(parseArgument('[]', 'Option<List<u64>>', abi, 'array')).toBe(
      '0100000000',
    );
    expect(parseArgument('[7]', 'Option<List<u64>>', abi, 'array')).toBe(
      '01000000010000000000000007',
    );
    expect(parseArgument('[]', 'List<u64>', abi, 'array')).toBe('');
    expect(argumentFails('[]', 'List<u64>', abi, 'array')).toBe(false);
  });

  it('tells a value that was left out from one that encodes to nothing', () => {
    const abi = emptyAbi as ABIMap;
    [
      ['abc', 'u64'],
      ['1.5', 'u64'],
      ['-1', 'u64'],
      ['300', 'u8'],
      ['-5', 'BigUint'],
      ['klv1xyz', 'Address'],
      ['{"n":1}', 'Unknown'],
      ['1,2', 'List<u64>'],
    ].forEach(([value, type]) => {
      expect(parseArgument(value, type, abi)).toBe('');
      expect(argumentFails(value, type, abi)).toBe(true);
    });
    expect(argumentFails('["a",1]', 'List<u64>', abi)).toBe(true);

    [
      ['5', 'u64'],
      ['0x', 'bytes'],
      ['', 'ManagedBuffer'],
      ['[]', 'List<u64>'],
      ['[1,2]', 'List<u64>'],
    ].forEach(([value, type]) =>
      expect(argumentFails(value, type, abi)).toBe(false),
    );
    expect(argumentFails(NaN, 'u64', abi, 'number')).toBe(false);
    expect(argumentFails(undefined, 'u64', abi)).toBe(false);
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

    it('reads an empty value and a bare prefix as zero bytes, a blank Option as no value', () => {
      expect(parseArgument('', 'bytes', null)).toBe('');
      expect(parseArgument('0x', 'bytes', null)).toBe('');
      expect(parseArgument('', 'Option<bytes>', null)).toBe('');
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

    it('sends the bytes of hex inside a list', () => {
      expect(
        parseArgument(
          JSON.stringify(['6869']),
          'List<bytes>',
          emptyAbi as ABIMap,
          'array',
        ),
      ).toBe(encodeToHex([hexToBytes('6869')], 'List<bytes>'));
    });
  });

  describe('bytes inside a list, a struct or a second Option', () => {
    const types = {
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
          { name: 'll', type: 'List<List<bytes>>' },
          { name: 'lo', type: 'List<Option<bytes>>' },
        ],
      },
      Plain: {
        type: 'struct',
        fields: [
          { name: 'n', type: 'u32' },
          { name: 's', type: 'ManagedBuffer' },
        ],
      },
    };
    const abi = { types } as ABIMap;
    const lib = abi as ContractABI;
    const HI = hexToBytes('6869');
    const J = JSON.stringify;
    const deep = (leaf: unknown) => ({
      inner: { b: leaf, n: 1 },
      list: [leaf],
      vec: [leaf],
      maybe: leaf,
      ll: [[leaf]],
      lo: [leaf, null],
    });
    // What the encoder made of text: a length, then one byte per character.
    const OLD_DEEP_HELLO =
      '00000005000000000000000001000000010000000500000000000000000100000005000000000001000000050000000000000000010000000100000005000000000000000002010000000500000000' +
      '0000';

    it.each(['6869', '0x6869', '0X6869'])(
      'sends the bytes of %s in a list of any bytes type',
      hex => {
        ['bytes', 'BoxedBytes', '&[u8]'].forEach(inner => {
          const type = `List<${inner}>`;
          const sent = encodeToHex([HI, HI], type, lib, true);
          expect(sent).toBe('000000020000000268690000000268' + '69');

          expect(parseArgument(J([hex, hex]), type, abi, 'array')).toBe(sent);
          expect(parseArgument(J([hex, hex]), type, abi)).toBe(sent);
          expect(
            parseArgument(J([hex, hex]), `Option<${type}>`, abi, 'array'),
          ).toBe(`01${sent}`);
          expect(nestedBytesType(type, types, 'array')).toBe(type);
        });
      },
    );

    // The list path reads the item type itself, whatever the case of "List".
    it('sends the bytes of a list spelled in lower case', () => {
      expect(parseArgument('["6869"]', 'list<bytes>', abi)).toBe(
        '00000001000000026869',
      );
      expect(nestedBytesType('list<bytes>', types)).toBe('List<bytes>');
    });

    it('sends an empty text in a list as zero bytes', () => {
      expect(parseArgument('["", "0x"]', 'List<bytes>', abi, 'array')).toBe(
        encodeToHex([new Uint8Array(), new Uint8Array()], 'List<bytes>', lib),
      );
    });

    it.each(['struct', 'object'])(
      'sends the bytes of a field of a %s',
      jsType => {
        const sent = encodeToHex({ b: HI, n: 1 }, 'S', lib, true);
        expect(sent).toBe('00000002686900000001');

        expect(parseArgument('{"b":"0x6869","n":1}', 'S', abi, jsType)).toBe(
          sent,
        );
        expect(parseArgument('{"b":"6869","n":1}', 'S', abi, jsType)).toBe(
          sent,
        );
      },
    );

    it('sends the bytes of a struct in a list', () => {
      expect(
        parseArgument('[{"b":"6869","n":1}]', 'List<S>', abi, 'array'),
      ).toBe(encodeToHex([{ b: HI, n: 1 }], 'List<S>', lib, true));
    });

    it('sends the bytes at every depth of a struct', () => {
      const sent = encodeToHex(deep(HI), 'Deep', lib, true);
      expect(sent).not.toBe(encodeToHex(deep('6869'), 'Deep', lib, true));

      expect(parseArgument(J(deep('6869')), 'Deep', abi, 'struct')).toBe(sent);
      expect(parseArgument(J(deep('0x6869')), 'Deep', abi, 'struct')).toBe(
        sent,
      );
      expect(
        parseArgument(
          J({ ...deep('6869'), maybe: null }),
          'Deep',
          abi,
          'struct',
        ),
      ).toBe(encodeToHex({ ...deep(HI), maybe: null }, 'Deep', lib, true));
    });

    it.each(['Option<Option<bytes>>', 'Option<Option<Vec<u8>>>'])(
      'sends the bytes under %s',
      type => {
        const sent = `01${encodeToHex(HI, 'Option<bytes>', emptyAbi, true)}`;
        expect(sent).toBe('0101000000026869');

        expect(parseArgument('0x6869', type, abi)).toBe(sent);
        expect(parseArgument('6869', type, null, 'Option')).toBe(sent);
      },
    );

    it('sends the bytes under three options', () => {
      expect(parseArgument('6869', 'Option<Option<Option<bytes>>>', null)).toBe(
        '010101000000026869',
      );
    });

    it('sends the bytes of a real list handed in without an ABI', () => {
      const list = ['6869'];
      expect(parseArgument(list, 'List<bytes>', null)).toBe(
        encodeToHex([HI], 'List<bytes>'),
      );
      expect(list).toEqual(['6869']);
    });

    // Refused by the form and the write tab; the encoder keeps what it made.
    it.each([
      ['List<bytes>', 'array', '["hello"]', '00000001000000050000000000'],
      [
        'List<bytes>',
        'array',
        '["6869","hello"]',
        '000000020000000406080609000000050000000000',
      ],
      ['List<bytes>', 'array', '["0x686"]', '00000001000000050000060806'],
      ['List<bytes>', 'array', '[5]', '00000001'],
      ['List<bytes>', 'array', '[null]', '00000001'],
      ['List<bytes>', 'array', '["6869"', ''],
      ['List<bytes>', 'array', '{"0":"6869"}', ''],
      [
        'Option<List<bytes>>',
        'array',
        '["hello"]',
        '0100000001000000050000000000',
      ],
      ['S', 'struct', '{"b":"hello","n":1}', '00000005000000000000000001'],
      ['S', 'struct', '{"n":1}', '00000001'],
      ['S', 'struct', '{"b":5,"n":1}', '00000001'],
      ['S', 'struct', '{"b":null,"n":1}', '00000001'],
      ['S', 'struct', '5', ''],
      ['S', 'struct', 'null', ''],
      ['S', 'struct', 'not json', ''],
      [
        'List<S>',
        'array',
        '[{"b":"hello","n":1}]',
        '0000000100000005000000000000000001',
      ],
      ['Deep', 'struct', J(deep('hello')), OLD_DEEP_HELLO],
      ['Option<Option<bytes>>', 'Option', 'hello', '0101000000050000000000'],
    ])('keeps the old output of %s (%s) for %s', (type, jsType, text, old) => {
      expect(parseArgument(text, type, abi, jsType)).toBe(old);
    });

    it('keeps the old output of a struct with one field that is not hex', () => {
      const value = { ...deep('6869'), maybe: 'zz' };
      expect(parseArgument(J(value), 'Deep', abi, 'struct')).toBe(
        encodeToHex(value, 'Deep', lib, true),
      );
    });

    // Not encodable from the form for any inner type: a variadic is refused,
    // the others are left as they were.
    it.each([
      ['variadic<bytes>', 'variadic', '["6869"]', ''],
      ['variadic<bytes>', 'variadic', '["hello"]', ''],
      ['multi<bytes,u32>', 'variadic', '["6869",1]', ''],
      ['tuple<bytes,u32>', 'array', '["6869",1]', '00000002'],
      ['array2<bytes>', undefined, '["6869","6869"]', ''],
      ['Vec<bytes>', 'Vec', '["6869"]', ''],
      ['Vec<bytes>', undefined, '["6869"]', ''],
      ['S', undefined, '{"b":"6869","n":1}', ''],
    ])('leaves %s (%s) holding %s as it was', (type, jsType, text, old) => {
      expect(parseArgument(text, type, abi, jsType)).toBe(old);
      expect(nestedBytesType(type, types, jsType)).toBeUndefined();
    });

    // Refused by the form and the write tab: no count without its items.
    it.each([
      ['List<List<bytes>>', '[["6869"]]'],
      ['List<Option<bytes>>', '["6869"]'],
      ['List<Vec<u8>>', '["6869"]'],
      ['Option<List<List<u64>>>', '[[1]]'],
      ['List<List<bytes>>', '[[[104,105]]]'],
      ['List<List<u32>>', '[[1,2],[3]]'],
      ['List<tuple<bytes>>', '[["6869"]]'],
    ])('encodes nothing of %s holding %s', (type, text) => {
      expect(parseArgument(text, type, abi, 'array')).toBe('');
      expect(argumentFails(text, type, abi, 'array')).toBe(true);
      expect(nestedBytesType(type, types, 'array')).toBeUndefined();
    });

    it('still encodes a flat list item by item', () => {
      expect(parseArgument('[1,2]', 'List<u64>', abi, 'array')).toBe(
        '0000000200000000000000010000000000000002',
      );
      expect(argumentFails('[1,2]', 'List<u64>', abi, 'array')).toBe(false);
    });

    // What the code before the bytes conversion made of these: a tuple and
    // an array are read as a list there, and none of them is in scope.
    it.each([
      ['tuple<bytes>', 'array', '["0x68"]', '000000010000000400000608'],
      ['tuple<bytes>', 'array', '["6869"]', '000000010000000406080609'],
      ['tuple<bytes>', undefined, '["6869"]', '000000010000000406080609'],
      ['tuple<bytes>', 'array', '[[104,105]]', '00000001000000026869'],
      ['tuple<bytes>', 'array', '["hello"]', '00000001000000050000000000'],
      [
        'Option<tuple<bytes>>',
        'array',
        '["6869"]',
        '01000000010000000406080609',
      ],
      [
        'tuple<S>',
        'array',
        '[{"b":"6869","n":1}]',
        '00000001000000040608060900000001',
      ],
      ['array<bytes>', 'array', '["6869"]', '000000010000000406080609'],
      [
        'Option<array<bytes>>',
        'array',
        '["6869"]',
        '01000000010000000406080609',
      ],
      [
        'array<S>',
        'array',
        '[{"b":"6869","n":1}]',
        '00000001000000040608060900000001',
      ],
      ['array2<u8>', 'array2', '0x6869', '6869'],
      ['array2<u8>', 'array2', '[1,2]', ''],
      ['array2<u32>', 'array2', '[1,2]', ''],
      ['array2<bytes>', 'array2', '["6869","6869"]', ''],
      ['variadic<bytes>', 'variadic', '["6869","6869"]', ''],
      ['variadic<u32>', 'variadic', '[1,2]', ''],
      ['multi<bytes,bytes>', 'variadic', '["6869","6869"]', ''],
    ])('keeps %s (%s) holding %s out of scope', (type, jsType, text, old) => {
      expect(parseArgument(text, type, abi, jsType)).toBe(old);
      expect(nestedBytesType(type, types, jsType)).toBeUndefined();
    });

    it.each([
      ['S', 'struct', '{"b":[104,105],"n":1}', { b: HI, n: 1 }],
      ['List<bytes>', 'array', '[[104,105]]', [HI]],
      ['List<S>', 'array', '[{"b":[104,105],"n":1}]', [{ b: HI, n: 1 }]],
    ])(
      'sends a number array in %s (%s) as its bytes',
      (type, jsType, text, bytes) => {
        expect(parseArgument(text, type, abi, jsType)).toBe(
          encodeToHex(bytes, type, lib, true),
        );
        expect(
          validateNestedBytes(
            text,
            nestedBytesType(type, types, jsType),
            types,
          ),
        ).toBe(true);
      },
    );

    it('pins the encoding of the two number arrays', () => {
      expect(parseArgument('{"b":[104,105],"n":1}', 'S', abi, 'struct')).toBe(
        '00000002686900000001',
      );
      expect(parseArgument('[[104,105]]', 'List<bytes>', abi, 'array')).toBe(
        '00000001000000026869',
      );
    });

    // Before the bytes conversion each of these came out empty, not thrown.
    it.each([
      [
        'a field without a type',
        '{"a":1}',
        'B',
        { B: { type: 'struct', fields: [{ name: 'a' }] } },
        'object',
      ],
      [
        'a struct without fields',
        '{"a":1}',
        'B',
        { B: { type: 'struct' } },
        'struct',
      ],
      [
        'fields that are a text',
        '{"a":1}',
        'B',
        { B: { type: 'struct', fields: 'bytes' } },
        'struct',
      ],
      [
        'a list of a struct with a field without a type',
        '[{"a":1}]',
        'List<B>',
        { B: { type: 'struct', fields: [{ name: 'a' }] } },
        'array',
      ],
      ['a table that is a text', '{"a":1}', 'B', 'bytes', 'object'],
      ['a struct name that is not in the table', '{"a":1}', 'B', {}, 'object'],
    ])('encodes nothing for %s', (_label, text, type, table, jsType) => {
      const malformed = { types: table } as unknown as ABIMap;
      const old = type === 'List<B>' ? '00000001' : '';
      expect(parseArgument(text, type, malformed, jsType)).toBe(old);
    });

    it('encodes nothing for an argument without a type', () => {
      const none = undefined as unknown as string;
      expect(parseArgument('hello', none, null)).toBe('');
      expect(parseArgument('hello', none, abi, 'string')).toBe('');
    });

    it('leaves a list read without an ABI as it was', () => {
      expect(parseArgument('["6869"]', 'List<bytes>', null, 'array')).toBe('');
    });

    it('leaves a list and a struct without bytes as they were', () => {
      expect(parseArgument('[1,2]', 'List<u32>', abi, 'array')).toBe(
        '000000020000000100000002',
      );
      expect(parseArgument('["6869"]', 'List<String>', abi, 'array')).toBe(
        encodeToHex(['6869'], 'List<String>', lib, true),
      );
      expect(parseArgument('{"n":7,"s":"6869"}', 'Plain', abi, 'struct')).toBe(
        '000000070000000436383639',
      );
    });
  });

  describe('struct arguments', () => {
    const types = {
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
      S: {
        type: 'struct',
        fields: [
          { name: 'b', type: 'bytes' },
          { name: 'n', type: 'u32' },
        ],
      },
      O: {
        type: 'struct',
        fields: [
          { name: 'a', type: 'Option<u32>' },
          { name: 'p', type: 'Option<P>' },
        ],
      },
      Wrap: { type: 'struct', fields: [{ name: 'o', type: 'O' }] },
      OptionData: { type: 'struct', fields: [{ name: 'n', type: 'u32' }] },
      String: { type: 'struct', fields: [{ name: 'n', type: 'u32' }] },
    };
    const abi = { types } as ABIMap;
    const lib = abi as ContractABI;
    const P = '{"n":1,"s":"x"}';
    const SOME_P = '01000000010000000178';

    // The form reads Option<P> as 'P', the write tab as 'struct'.
    it.each(['P', 'struct', 'object', undefined])(
      'sends a present Option<Struct> read as %s with one option prefix',
      jsType => {
        expect(parseArgument(P, 'Option<P>', abi, jsType)).toBe(SOME_P);
        expect(SOME_P).toBe(encodeToHex({ n: 1, s: 'x' }, 'Option<P>', lib));
        expect(SOME_P).toBe(`01${parseArgument(P, 'P', abi, 'struct')}`);
      },
    );

    it('sends the real bytes of a present Option<Struct>', () => {
      const sent = parseArgument('{"b":"0x6869","n":1}', 'Option<S>', abi, 'S');
      expect(sent).toBe('0100000002686900000001');
      expect(sent).toBe(
        encodeToHex({ b: hexToBytes('6869'), n: 1 }, 'Option<S>', lib),
      );
    });

    it('sends the optional fields of an Option<Struct> as the struct does', () => {
      expect(parseArgument('{}', 'O', abi, 'struct')).toBe('0000');
      expect(parseArgument('{}', 'Option<O>', abi, 'O')).toBe('010000');
      expect(parseArgument('{"a":5,"p":null}', 'Option<O>', abi, 'O')).toBe(
        encodeToHex({ a: 5, p: null }, 'Option<O>', lib),
      );
    });

    it.each(['P', 'struct', undefined])(
      'sends nothing for an empty Option<Struct> read as %s',
      jsType => {
        expect(parseArgument('', 'Option<P>', abi, jsType)).toBe('');
        expect(parseArgument('null', 'Option<P>', abi, jsType)).toBe('');
        expect(parseArgument(null, 'Option<P>', abi, jsType)).toBe('');
        expect(parseArgument(undefined, 'Option<P>', abi, jsType)).toBe('');
      },
    );

    // Not handled: a second Option needs a second 01, so none is written.
    it.each([
      ['Option<Option<P>>', 'Option'],
      ['Option<Option<P>>', 'struct'],
      ['Option<String>', 'string'],
    ])('leaves %s read as %s as it was', (type, jsType) => {
      const old =
        type === 'Option<String>'
          ? '010000000f7b226e223a312c2273223a2278227d'
          : '';
      expect(parseArgument(P, type, abi, jsType)).toBe(old);
    });

    // Sent as no value before the struct was read: only an object is one now.
    it.each([
      ['Option<P>', '5'],
      ['Option<P>', '[{"n":1,"s":"x"}]'],
      ['Option<P>', '"x"'],
      ['Option<O>', '5'],
      ['Option<O>', '[1]'],
      ['Option<O>', 'true'],
    ])('sends nothing for %s holding %s', (type, text) => {
      expect(parseArgument(text, type, abi, type.slice(7, -1))).toBe('');
      expect(parseArgument(text, type, abi, 'struct')).toBe('');
    });

    it('keeps a struct named as an option as it was', () => {
      expect(parseArgument('{"n":1}', 'OptionData', abi, 'struct')).toBe(
        '0100000001',
      );
      expect(parseArgument('{"n":1}', 'OptionData', abi)).toBe('');
    });

    // Refused by the form and the write tab; the encoder keeps what it made.
    it.each([
      ['P', 'struct', '{"s":"x"}', '0000000178'],
      ['P', 'struct', '{"N":1,"s":"x"}', '0000000178'],
      ['P', 'struct', '{"n":1}', '0000000100000000'],
      ['P', 'struct', '{}', '00000000'],
      ['P', 'struct', '{"n":1,"s":"x","extra":true}', '000000010000000178'],
      ['N', 'struct', '{"x":1,"Y":2}', '0000000000000001'],
      ['N', 'struct', '{"x":1}', '0000000000000001'],
      ['Option<P>', 'P', '{"s":"x"}', '010000000178'],
      ['P', 'struct', '5', '00000000'],
      ['O', 'struct', '5', '0000'],
      ['O', 'struct', '[1]', '0000'],
    ])(
      'keeps what the encoder made of %s (%s) holding %s',
      (type, jsType, text, old) => {
        expect(parseArgument(text, type, abi, jsType)).toBe(old);
      },
    );

    it('sends a complete struct as before', () => {
      expect(parseArgument(P, 'P', abi, 'struct')).toBe('000000010000000178');
      expect(parseArgument('{"x":1,"y":2}', 'N', abi, 'struct')).toBe(
        '00000000000000010000000000000002',
      );
      expect(
        parseArgument('{"o":{"a":null,"p":null}}', 'Wrap', abi, 'struct'),
      ).toBe('0000');
    });
  });

  it('keeps getJSType expectations aligned with the ABI helpers in use', () => {
    expect(getJSType('u64')).toBe('number');
    expect(getJSType('bool')).toBe('checkbox');
    expect(getJSType('List<u64>')).toBe('array');
    expect(getJSType('Option<Address>')).toBe('string');
  });
});

describe('a blank value under an Option', () => {
  it.each([
    'Option<bytes>',
    'Option<String>',
    'Option<ManagedBuffer>',
    'Option<TokenIdentifier>',
    'Option<u64>',
  ])('sends a blank %s as no value', type => {
    expect(parseArgument('', type, null)).toBe('');
    expect(argumentFails('', type, null)).toBe(false);
  });

  it('keeps a typed value and the explicit empty bytes as a value', () => {
    expect(parseArgument('0x', 'Option<bytes>', null)).toBe('0100000000');
    expect(parseArgument('hi', 'Option<String>', null)).toBe('01000000026869');
    expect(parseArgument(' ', 'Option<ManagedBuffer>', null)).toBe(
      '010000000120',
    );
    expect(parseArgument(0, 'Option<u64>', null, 'number')).toBe(
      '010000000000000000',
    );
  });
});

describe('an integer argument', () => {
  it.each([
    ['i8', '200'],
    ['i8', '-200'],
    ['i16', '40000'],
    ['i32', '-2147483649'],
    ['i64', '9223372036854775808'],
    ['Option<i8>', '200'],
    ['Option<u8>', '300'],
    ['Option<u8>', '1.5'],
    ['Option<u16>', '-1'],
    ['Option<BigUint>', '-5'],
    ['Option<BigInt>', '-5'],
    ['u8', '0x10'],
    ['u32', '1e3'],
  ])(
    'refuses %s holding %s instead of sending another value',
    (type, value) => {
      expect(argumentFails(value, type, null)).toBe(true);
      expect(parseArgument(value, type, null)).toBe('');
    },
  );

  it.each([
    ['i8', '-5', 'fb'],
    ['i8', -128, '80'],
    ['i8', '127', '7f'],
    ['u8', '255', 'ff'],
    ['u32', ' 7 ', '07'],
    ['u64', '18446744073709551615', 'ffffffffffffffff'],
    ['i64', '-1', 'ffffffffffffffff'],
    ['i64', '-9223372036854775808', '8000000000000000'],
    ['Option<i8>', '-5', '01fb'],
    ['Option<u64>', '7', '010000000000000007'],
    ['BigUint', '0', '00'],
    ['BigInt', '12', '0c'],
  ])('sends %s holding %s as %s', (type, value, data) => {
    expect(argumentFails(value, type, null)).toBe(false);
    expect(parseArgument(value, type, null)).toBe(data);
  });
});

describe('an enum under an Option', () => {
  const abi = {
    types: {
      Mode: {
        type: 'enum',
        variants: [
          { name: 'Off', discriminant: 0, fields: [] },
          { name: 'On', discriminant: 1, fields: [] },
        ],
      },
    },
  } as ABIMap;

  it('sends a chosen variant behind the 01 of a value', () => {
    expect(parseArgument(1, 'Option<Mode>', abi, 'enum')).toBe('0101');
    expect(parseArgument(0, 'Option<Mode>', abi, 'enum')).toBe('0100');
    expect(parseArgument('On', 'Option<Mode>', abi)).toBe('0101');
    expect(argumentFails(1, 'Option<Mode>', abi, 'enum')).toBe(false);
  });

  it('sends an untouched one as no value and refuses an unknown variant', () => {
    expect(parseArgument('', 'Option<Mode>', abi, 'enum')).toBe('');
    expect(argumentFails('', 'Option<Mode>', abi, 'enum')).toBe(false);
    expect(parseArgument(undefined, 'Option<Mode>', abi, 'enum')).toBe('');
    expect(parseArgument('Maybe', 'Option<Mode>', abi)).toBe('');
    expect(argumentFails('Maybe', 'Option<Mode>', abi)).toBe(true);
  });
});
