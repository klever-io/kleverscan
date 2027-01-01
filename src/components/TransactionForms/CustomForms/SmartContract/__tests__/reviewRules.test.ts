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
import { argumentFails, parseArgument } from '../index';
import { longJsonNumber } from '../integerArgument';
import { isVariadicArgument } from '../scalarArgument';
import {
  UNSUPPORTED_ERROR,
  validateEnumArgument,
  validateListArgument,
  validateStructArgument,
  validateStructListArgument,
  validateVariadicArgument,
} from '../structArgument';
import * as rules from '../structArgument';

const TYPES: Record<string, ABIType> = {
  Pair: {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u8' },
      { name: 's', type: 'ManagedBuffer' },
    ],
  },
  Wrap: { type: 'struct', fields: [{ name: 'items', type: 'List<u8>' }] },
  Token: {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u8' },
      { name: 'kind', type: 'KdaTokenType' },
    ],
  },
  Deep: { type: 'struct', fields: [{ name: 'token', type: 'Token' }] },
  Maybe: {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u8' },
      { name: 'kind', type: 'Option<KdaTokenType>' },
    ],
  },
  Mode: {
    type: 'enum',
    variants: [
      { name: 'Off', discriminant: 0 },
      { name: 'On', discriminant: 1 },
    ],
  },
  Action: {
    type: 'enum',
    variants: [
      { name: 'None', discriminant: 0 },
      {
        name: 'Pay',
        discriminant: 1,
        fields: [{ name: 'amount', type: 'u64' }],
      },
    ] as ABIType['variants'],
  },
  Holder: { type: 'struct', fields: [{ name: 'a', type: 'Action' }] },
};
const ABI = { types: TYPES };

// As a generated ABI declares it. The numbers are those of this fixture.
const ENUM_TYPES: Record<string, ABIType> = {
  ...TYPES,
  KdaTokenType: {
    type: 'enum',
    variants: [
      { name: 'Fungible', discriminant: 0 },
      { name: 'NonFungible', discriminant: 1 },
      { name: 'SemiFungible', discriminant: 2 },
    ],
  },
};

const sentWith = (
  types: Record<string, ABIType> | null,
  value: unknown,
  type: string,
  jsType?: string,
) => {
  const abi = types && { types };
  return {
    data: parseArgument(value, type, abi, jsType),
    failed: argumentFails(value, type, abi, jsType),
  };
};

const sent = (value: unknown, type: string, jsType?: string) =>
  sentWith(TYPES, value, type, jsType);

describe('a list at top level goes out as its items, without a count', () => {
  // Written out by hand: every item in its nested form, nothing in front.
  it.each<[string, string, string]>([
    ['List<u32>', '[1,2]', '00000001' + '00000002'],
    ['List<u64>', '[1,2]', '0000000000000001' + '0000000000000002'],
    ['List<u8>', '[10,20]', '0a' + '14'],
    ['List<bool>', '[true,false]', '01' + '00'],
    ['List<ManagedBuffer>', '["hi"]', '00000002' + '6869'],
    ['List<bytes>', '["0x6869","6869"]', '000000026869' + '000000026869'],
    ['List<BigUint>', '["256"]', '00000002' + '0100'],
    ['List<Mode>', '[1,"Off"]', '01' + '00'],
    ['List<Pair>', '[{"n":1,"s":"x"}]', '01' + '00000001' + '78'],
    ['List<Wrap>', '[{"items":[1,2]}]', '00000002' + '0102'],
  ])('%s holding %s is %s', (type, value, data) => {
    expect(sent(value, type, 'array')).toEqual({ data, failed: false });
  });

  it('sends an empty list as an argument without a value', () => {
    expect(sent('[]', 'List<u32>', 'array')).toEqual({
      data: '',
      failed: false,
    });
  });

  it.each<[string, string, string, string | undefined]>([
    [
      'Option<List<u32>>',
      '[1,2]',
      '01' + '00000002' + '0000000100000002',
      'array',
    ],
    ['Option<List<u32>>', '[]', '01' + '00000000', 'array'],
    ['Wrap', '{"items":[1,2]}', '00000002' + '0102', 'object'],
    ['Option<Wrap>', '{"items":[]}', '01' + '00000000', 'object'],
  ])('keeps the count of %s holding %s: %s', (type, value, data, jsType) => {
    expect(sent(value, type, jsType)).toEqual({ data, failed: false });
  });

  it('without an ABI sends an untouched list row as no items and refuses any other', () => {
    expect(parseArgument([], 'List<u32>', null, 'array')).toBe('');
    expect(argumentFails([], 'List<u32>', null, 'array')).toBe(false);
    expect(parseArgument([1, 2], 'List<u32>', null, 'array')).toBe('');
    expect(argumentFails([1, 2], 'List<u32>', null, 'array')).toBe(true);
    expect(parseArgument([1, 2], 'Vec<u32>', null)).toBe('');
    expect(argumentFails([1, 2], 'Vec<u32>', null)).toBe(true);
  });

  it('still sends bytes written as Vec<u8> without an ABI', () => {
    expect(parseArgument('0x6869', 'Vec<u8>', null)).toBe('6869');
  });
});

describe('a bare number in JSON is refused by its size, not by its digits', () => {
  it.each([
    '[1234567890123456]',
    '[9007199254740991]',
    '[-9007199254740991]',
    '{"n":1234567890123456}',
    '[1000000000000000.0]',
    '[1e3]',
    '[1.5]',
    '["9007199254740993"]',
    '[0]',
  ])('lets %s through', text => {
    expect(longJsonNumber(text)).toBeUndefined();
  });

  it.each([
    ['[9007199254740993]', '9007199254740993'],
    ['[9007199254740992]', '9007199254740992'],
    ['[-9007199254740993]', '-9007199254740993'],
    ['{"n":12345678901234567}', '12345678901234567'],
    ['[1e16]', '1e16'],
    ['[900719925474099.3e1]', '900719925474099.3e1'],
    ['[4503599627370497.5]', '4503599627370497.5'],
    ['[1e-400]', '1e-400'],
  ])('names the number of %s', (text, token) => {
    expect(longJsonNumber(text)).toBe(token);
  });

  it('sends an exact 16 digit number in a list and in a struct', () => {
    // 1234567890123456 is 0x000462d53c8abac0.
    expect(validateListArgument('[1234567890123456]', 'List<u64>', TYPES)).toBe(
      true,
    );
    expect(sent('[1234567890123456]', 'List<u64>', 'array')).toEqual({
      data: '000462d53c8abac0',
      failed: false,
    });
    expect(sent('[9007199254740991]', 'List<u64>', 'array')).toEqual({
      data: '001fffffffffffff',
      failed: false,
    });
  });

  it('refuses a number that is no longer the one typed', () => {
    expect(validateListArgument('[9007199254740993]', 'List<u64>', TYPES)).toBe(
      'Put 9007199254740993 in quotes: a number this long loses digits',
    );
    expect(sent('[9007199254740993]', 'List<u64>', 'array')).toEqual({
      data: '',
      failed: true,
    });
  });
});

describe('a KdaTokenType below the top level', () => {
  const TOKEN_TYPE_ERROR =
    'A KdaTokenType inside a struct, a list or an Option cannot be sent from this form yet';
  const validate = (value: unknown, type: string, types: unknown = TYPES) =>
    (
      rules as unknown as Record<
        string,
        (value: unknown, type: string, types: unknown) => true | string
      >
    ).validateTokenTypeArgument?.(value, type, types);

  it.each<[string, string, string | undefined]>([
    ['Token', '{"n":1,"kind":"Fungible"}', 'object'],
    ['Option<Token>', '{"n":1,"kind":"Fungible"}', 'object'],
    ['Deep', '{"token":{"n":1,"kind":"Fungible"}}', 'object'],
    ['List<KdaTokenType>', '["Fungible"]', 'array'],
    ['List<Token>', '[{"n":1,"kind":"Fungible"}]', 'array'],
    ['Option<KdaTokenType>', 'Fungible', undefined],
  ])('refuses %s holding %s and sends nothing of it', (type, value, jsType) => {
    expect(sent(value, type, jsType)).toEqual({ data: '', failed: true });
    expect(validate(value, type)).toBe(TOKEN_TYPE_ERROR);
  });

  it('sends a struct whose optional token type is left out, and refuses it filled in', () => {
    expect(validate('{"n":1}', 'Maybe')).toBe(true);
    expect(validate('{"n":1,"kind":null}', 'Maybe')).toBe(true);
    expect(sent('{"n":1}', 'Maybe', 'object')).toEqual({
      data: '01' + '00',
      failed: false,
    });
    expect(validate('{"n":1,"kind":"Fungible"}', 'Maybe')).toBe(
      TOKEN_TYPE_ERROR,
    );
    expect(sent('{"n":1,"kind":"Fungible"}', 'Maybe', 'object')).toEqual({
      data: '',
      failed: true,
    });
  });

  it('lets a blank Option of one through as no value', () => {
    expect(sent('', 'Option<KdaTokenType>')).toEqual({
      data: '',
      failed: false,
    });
    expect(validate('', 'Option<KdaTokenType>')).toBe(true);
    expect(validate('', 'Option<Token>')).toBe(true);
  });

  it('leaves a struct without one as it was', () => {
    expect(sent('{"n":1,"s":"x"}', 'Pair', 'object')).toEqual({
      data: '01' + '00000001' + '78',
      failed: false,
    });
    expect(validate('{"n":1,"s":"x"}', 'Pair')).toBe(true);
  });

  describe('at top level, without its enum in the ABI', () => {
    const ENUM_ERROR =
      'A KdaTokenType can only be sent with an ABI that describes it as an enum';

    // The encoder would write the name as text: 46756e6769626c65.
    it.each<[unknown, string | undefined]>([
      ['Fungible', undefined],
      ['Fungible', 'string'],
      ['1', undefined],
      [1, undefined],
    ])('refuses %p (drawn as %s) and sends nothing of it', (value, jsType) => {
      expect(sent(value, 'KdaTokenType', jsType)).toEqual({
        data: '',
        failed: true,
      });
      expect(validate(value, 'KdaTokenType')).toBe(ENUM_ERROR);
    });

    it('refuses it without an ABI as well, bare and under an Option', () => {
      expect(sentWith(null, 'Fungible', 'KdaTokenType', 'string')).toEqual({
        data: '',
        failed: true,
      });
      expect(validate('Fungible', 'KdaTokenType', undefined)).toBe(ENUM_ERROR);
      expect(sentWith(null, 'Fungible', 'Option<KdaTokenType>')).toEqual({
        data: '',
        failed: true,
      });
      expect(validate('Fungible', 'Option<KdaTokenType>', undefined)).toBe(
        TOKEN_TYPE_ERROR,
      );
    });

    it('lets a blank one through as it was', () => {
      expect(sent('', 'KdaTokenType')).toEqual({ data: '', failed: false });
      expect(validate('', 'KdaTokenType')).toBe(true);
    });
  });

  describe('with its enum in the ABI', () => {
    const sentEnum = (value: unknown, type: string, jsType?: string) =>
      sentWith(ENUM_TYPES, value, type, jsType);

    // One byte per value: at top level, and behind the 01 of an Option.
    it.each<[string, unknown, string | undefined, string]>([
      ['KdaTokenType', 0, 'enum', '00'],
      ['KdaTokenType', 1, 'enum', '01'],
      ['KdaTokenType', '2', undefined, '02'],
      ['KdaTokenType', 'NonFungible', undefined, '01'],
      ['Option<KdaTokenType>', 0, 'enum', '01' + '00'],
      ['Option<KdaTokenType>', 1, 'enum', '01' + '01'],
      ['Option<KdaTokenType>', '2', undefined, '01' + '02'],
      ['Option<KdaTokenType>', 'NonFungible', undefined, '01' + '01'],
    ])(
      'sends %s holding %p (drawn as %s) as %s',
      (type, value, jsType, data) => {
        expect(validate(value, type, ENUM_TYPES)).toBe(true);
        expect(sentEnum(value, type, jsType)).toEqual({ data, failed: false });
      },
    );

    it('sends a blank Option of one as no value', () => {
      expect(validate('', 'Option<KdaTokenType>', ENUM_TYPES)).toBe(true);
      expect(sentEnum('', 'Option<KdaTokenType>', 'enum')).toEqual({
        data: '',
        failed: false,
      });
    });

    it('sends nothing of a number that is no variant', () => {
      expect(sentEnum(9, 'Option<KdaTokenType>', 'enum')).toEqual({
        data: '',
        failed: true,
      });
      expect(sentEnum(9, 'KdaTokenType', 'enum')).toEqual({
        data: '',
        failed: true,
      });
    });

    it.each(['KdaTokenType', 'Option<KdaTokenType>'])(
      'never sends %s as text: not a name that is no variant, not a row read as text',
      type => {
        expect(sentEnum('Fungibel', type)).toEqual({ data: '', failed: true });
        expect(sentEnum('NonFungible', type, 'string')).toEqual({
          data: '',
          failed: true,
        });
      },
    );

    it('keeps refusing an Option of an Option of one', () => {
      const type = 'Option<Option<KdaTokenType>>';
      expect(validate('NonFungible', type, ENUM_TYPES)).toBe(TOKEN_TYPE_ERROR);
      expect(sentEnum('NonFungible', type)).toEqual({ data: '', failed: true });
    });

    // There the encoder reads the name before the ABI: text with a length.
    it.each<[string, string, string | undefined]>([
      ['Token', '{"n":1,"kind":"NonFungible"}', 'object'],
      ['Token', '{"n":1,"kind":1}', 'object'],
      ['Option<Token>', '{"n":1,"kind":"NonFungible"}', 'object'],
      ['Deep', '{"token":{"n":1,"kind":"NonFungible"}}', 'object'],
      ['Maybe', '{"n":1,"kind":"NonFungible"}', 'object'],
      ['Maybe', '{"n":1,"kind":1}', 'object'],
      ['List<KdaTokenType>', '["NonFungible"]', 'array'],
      ['List<KdaTokenType>', '[1]', 'array'],
      ['Option<List<KdaTokenType>>', '[1]', 'array'],
      ['List<Token>', '[{"n":1,"kind":"NonFungible"}]', 'array'],
    ])('still refuses %s holding %s', (type, value, jsType) => {
      expect(sentEnum(value, type, jsType)).toEqual({ data: '', failed: true });
      expect(validate(value, type, ENUM_TYPES)).toBe(TOKEN_TYPE_ERROR);
    });

    it('still sends a struct whose optional token type is left out', () => {
      expect(validate('{"n":1}', 'Maybe', ENUM_TYPES)).toBe(true);
      expect(sentEnum('{"n":1}', 'Maybe', 'object')).toEqual({
        data: '01' + '00',
        failed: false,
      });
    });
  });
});

describe('an enum variant with fields', () => {
  const WITH_FIELDS = (subject: string) =>
    `${subject} is a variant of Action with fields, which cannot be sent from this form yet`;

  it.each<[unknown]>([[1], ['1'], ['Pay']])(
    'refuses the variant chosen as %p at top level',
    value => {
      expect(sent(value, 'Action', 'enum')).toEqual({ data: '', failed: true });
      expect(validateEnumArgument(value, 'Action', TYPES)).toBe(
        WITH_FIELDS('This value'),
      );
      expect(sent(value, 'Option<Action>', 'enum').failed).toBe(true);
    },
  );

  it('refuses it inside a struct and inside a list', () => {
    expect(validateStructArgument('{"a":1}', 'Holder', TYPES)).toBe(
      WITH_FIELDS('Field "a" in Holder'),
    );
    expect(validateStructArgument('{"a":"Pay"}', 'Holder', TYPES)).toBe(
      WITH_FIELDS('Field "a" in Holder'),
    );
    expect(validateListArgument('[0,1]', 'List<Action>', TYPES)).toBe(
      WITH_FIELDS('Item 2 of List<Action>'),
    );
    expect(validateStructListArgument('[{"a":1}]', 'List<Holder>', TYPES)).toBe(
      WITH_FIELDS('Field "a" in item 1 of List<Holder>'),
    );
  });

  it('still sends a variant without fields, of that enum and of a plain one', () => {
    expect(sent(0, 'Action', 'enum')).toEqual({ data: '00', failed: false });
    expect(validateEnumArgument(0, 'Action', TYPES)).toBe(true);
    expect(validateStructArgument('{"a":0}', 'Holder', TYPES)).toBe(true);
    expect(validateStructArgument('{"a":"None"}', 'Holder', TYPES)).toBe(true);
    expect(sent(1, 'Mode', 'enum')).toEqual({ data: '01', failed: false });
    expect(sent(1, 'Option<Mode>', 'enum')).toEqual({
      data: '0101',
      failed: false,
    });
  });
});

describe('an optional<T> argument', () => {
  const OPTIONAL_ERROR =
    'Leave this empty: a value for an optional argument cannot be sent from this form yet';

  it.each([
    'optional<u32>',
    'optional<bool>',
    'optional<List<u32>>',
    'optional<Pair>',
  ])('reads %s as an argument that adds none to the call', type => {
    expect(isVariadicArgument(type)).toBe(true);
  });

  it.each<[unknown]>([[''], [NaN], [undefined], [null], [[]]])(
    'lets a blank one (%p) through',
    value => {
      expect(validateVariadicArgument(value, 'optional<u32>')).toBe(true);
      expect(sent(value, 'optional<u32>')).toEqual({ data: '', failed: false });
    },
  );

  it.each<[unknown, string]>([
    [5, 'optional<u32>'],
    ['5', 'optional<u32>'],
    [false, 'optional<bool>'],
    ['hi', 'optional<ManagedBuffer>'],
    ['[1]', 'optional<List<u32>>'],
  ])('refuses %p as %s and sends nothing of it', (value, type) => {
    expect(validateVariadicArgument(value, type)).toBe(OPTIONAL_ERROR);
    expect(sent(value, type)).toEqual({ data: '', failed: true });
  });

  it('keeps Option<T> an argument of its own and a variadic as it was', () => {
    expect(isVariadicArgument('Option<u32>')).toBe(false);
    expect(validateVariadicArgument('5', 'Option<u32>')).toBe(true);
    expect(sent('5', 'Option<u32>')).toEqual({
      data: '0100000005',
      failed: false,
    });
    expect(validateVariadicArgument('5', 'variadic<u32>')).toBe(
      UNSUPPORTED_ERROR,
    );
    expect(validateVariadicArgument('', 'variadic<u32>')).toBe(true);
  });
});
