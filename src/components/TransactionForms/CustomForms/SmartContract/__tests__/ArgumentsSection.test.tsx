import theme from '@/styles/theme';
import type { ABIType } from '@/types/contracts';
import {
  bytesToHex,
  encodeByType,
  hexToBytes,
} from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { TextDecoder, TextEncoder } from 'util';
import { ArgumentsSection } from '../ArgumentsSection';
import { parseArgument } from '../index';

Object.assign(global, { TextEncoder, TextDecoder });

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
// parseArgument comes from the form module: keep its page imports out.
jest.mock('@/contexts/contract', () => ({ useContract: jest.fn() }));
jest.mock('@/utils/hooks', () => ({ useDidUpdateEffect: jest.fn() }));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: jest.fn(() => 'mainnet'),
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const ARGS = {
  data: { type: 'string', raw_type: 'bytes', required: true },
  memo: { type: 'string', raw_type: 'Option<bytes>', required: false },
  note: { type: 'string', raw_type: 'ManagedBuffer', required: false },
};
const DATA = 'arguments[0].value';
const MEMO = 'arguments[1].value';
const NOTE = 'arguments[2].value';

const ERROR = 'Enter a hex value, for example 0x68656c6c6f';
const HINT = 'Hex, with or without 0x';

const mockSubmit = jest.fn();

type Args = Record<
  string,
  { type: string; raw_type: string; required: boolean }
>;

const Harness = ({
  args = ARGS,
  types,
  hasAbi = true,
}: {
  args?: Args;
  types?: Record<string, ABIType>;
  hasAbi?: boolean;
}) => {
  const methods = useForm({ mode: 'all' });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(mockSubmit)}>
          <ArgumentsSection
            arguments={args}
            types={types}
            handleInputChange={() => undefined}
            hasAbi={hasAbi}
          />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(async () => {
  mockSubmit.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<Harness />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const field = (name: string) =>
  host.querySelector(`input[name="${name}"]`) as HTMLInputElement;

const type = async (name: string, value: string) => {
  await act(async () => {
    const input = field(name);
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
};

const errorOf = (name: string) =>
  field(name).parentElement?.querySelector('[data-field-error]')?.textContent ??
  null;

const textOf = (name: string) => field(name).parentElement?.textContent ?? '';

describe('Smart Contract argument of a bytes type', () => {
  it.each([
    ['bytes', DATA],
    ['Option<bytes>', MEMO],
  ])('refuses plain text in a %s argument', async (_label, name) => {
    await type(name, 'hello');
    expect(errorOf(name)).toBe(ERROR);
  });

  it.each([
    ['with a prefix', '0x68656c6c6f'],
    ['without a prefix', '68656C6C6F'],
  ])('accepts hex %s', async (_label, value) => {
    await type(DATA, 'hello');
    expect(errorOf(DATA)).toBe(ERROR);

    await type(DATA, value);
    expect(errorOf(DATA)).toBeNull();
  });

  it('lets an optional bytes argument go back to empty', async () => {
    await type(MEMO, 'hello');
    expect(errorOf(MEMO)).toBe(ERROR);

    await type(MEMO, '');
    expect(errorOf(MEMO)).toBeNull();
  });

  it('keeps a text argument free of the hex rule', async () => {
    await type(DATA, 'hello');
    expect(errorOf(DATA)).toBe(ERROR);

    await type(NOTE, 'hello');
    expect(errorOf(NOTE)).toBeNull();
  });

  it('shows the hex hint and placeholder on bytes arguments only', () => {
    expect(textOf(DATA)).toContain(HINT);
    expect(textOf(MEMO)).toContain(HINT);
    expect(textOf(NOTE)).not.toContain(HINT);

    expect(field(DATA).placeholder).toBe('E.g. 0x68656c6c6f');
    expect(field(MEMO).placeholder).toBe('E.g. 0x68656c6c6f');
    expect(field(NOTE).placeholder).toBe('');
  });

  it('does not submit plain text and submits hex', async () => {
    await type(DATA, 'hello');
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(DATA)).toBe(ERROR);

    await type(DATA, '0x68656c6c6f');
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].arguments[0].value).toBe('0x68656c6c6f');
  });
});

describe('Smart Contract argument holding bytes in a list or a struct', () => {
  const TYPES: Record<string, ABIType> = {
    S: {
      type: 'struct',
      fields: [
        { name: 'b', type: 'bytes' },
        { name: 'n', type: 'u32' },
      ],
    },
  };
  const NESTED_ARGS: Args = {
    items: { type: 'array', raw_type: 'List<bytes>', required: true },
    maybe: { type: 'array', raw_type: 'Option<List<bytes>>', required: false },
    numbers: { type: 'array', raw_type: 'List<u32>', required: false },
    config: { type: 'struct', raw_type: 'S', required: false },
    twice: {
      type: 'Option',
      raw_type: 'Option<Option<bytes>>',
      required: false,
    },
    pairs: { type: 'array', raw_type: 'List<List<bytes>>', required: false },
  };
  const [ITEMS, MAYBE, NUMBERS, CONFIG, TWICE, PAIRS] = [0, 1, 2, 3, 4, 5].map(
    index => `arguments[${index}].value`,
  );
  const NESTED_ERROR =
    'Every bytes value must be hex, for example 0x68656c6c6f';
  const NESTED_HINT = 'Bytes values as hex, with or without 0x';
  const LIST_PLACEHOLDER = 'E.g. ["value1", "value2"]';

  // A new key gives a new form: nothing typed before carries over.
  const mount = async (
    props: { types?: typeof TYPES; hasAbi?: boolean },
    key = 'nested',
  ) => {
    await act(async () => {
      root.render(<Harness key={key} args={NESTED_ARGS} {...props} />);
    });
  };

  beforeEach(() => mount({ types: TYPES }));

  it.each([
    ['plain text in a list', ITEMS, '["hello"]'],
    ['an odd length in a list', ITEMS, '["0x686"]'],
    ['a number in a list', ITEMS, '[5]'],
    ['plain text in an optional list', MAYBE, '["hello"]'],
    ['plain text in a struct field', CONFIG, '{"b":"hello","n":1}'],
  ])('refuses %s', async (_label, name, value) => {
    await type(name, value);
    expect(errorOf(name)).toBe(NESTED_ERROR);
  });

  it.each([
    ['hex with a prefix in a list', ITEMS, '["0x6869"]'],
    ['hex without a prefix in a list', ITEMS, '["6869", "68AB"]'],
    ['hex in an optional list', MAYBE, '["6869"]'],
    ['hex in a struct field', CONFIG, '{"b":"0x6869","n":1}'],
  ])('accepts %s', async (_label, name, value) => {
    // A list in a struct field is stopped by the JSON rule before this one.
    await type(name, name === CONFIG ? '{"b":"hello","n":1}' : '["hello"]');
    expect(errorOf(name)).toBe(NESTED_ERROR);

    await type(name, value);
    expect(errorOf(name)).toBeNull();
  });

  it('lets an optional list go back to empty', async () => {
    await type(MAYBE, '["hello"]');
    expect(errorOf(MAYBE)).toBe(NESTED_ERROR);

    await type(MAYBE, '');
    expect(errorOf(MAYBE)).toBeNull();
  });

  it('holds a list without bytes and a list of lists to their own rules, not the bytes rule', async () => {
    await type(ITEMS, '["hello"]');
    expect(errorOf(ITEMS)).toBe(NESTED_ERROR);

    await type(NUMBERS, '["hello"]');
    expect(errorOf(NUMBERS)).toBe('Could not encode item 1 of List<u32>');
    await type(NUMBERS, 'not json');
    expect(errorOf(NUMBERS)).toBe('Enter the list as JSON, for example [1, 2]');
    await type(NUMBERS, '[1,2]');
    expect(errorOf(NUMBERS)).toBeNull();
    await type(PAIRS, '[["hello"]]');
    expect(errorOf(PAIRS)).toBe(
      'This argument type cannot be sent from this form yet',
    );
  });

  it('names the list rule, not the bytes rule, for a bytes list that is no JSON list', async () => {
    await type(ITEMS, '0x6869');
    expect(errorOf(ITEMS)).toBe('Enter the list as JSON, for example [1, 2]');

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('shows the hint where bytes are converted and nowhere else', () => {
    [ITEMS, MAYBE, CONFIG].forEach(name => {
      expect(textOf(name)).toContain(NESTED_HINT);
      expect(textOf(name)).not.toContain(HINT);
    });
    [NUMBERS, PAIRS].forEach(name => {
      expect(textOf(name)).not.toContain(NESTED_HINT);
      expect(textOf(name)).not.toContain(HINT);
    });
    [ITEMS, MAYBE, NUMBERS, PAIRS].forEach(name =>
      expect(field(name).placeholder).toBe(LIST_PLACEHOLDER),
    );
  });

  it('treats bytes under two options as one hex value', async () => {
    expect(textOf(TWICE)).toContain(HINT);
    expect(textOf(TWICE)).not.toContain(NESTED_HINT);
    expect(field(TWICE).placeholder).toBe('E.g. 0x68656c6c6f');

    await type(TWICE, 'hello');
    expect(errorOf(TWICE)).toBe(ERROR);
    await type(TWICE, '0x6869');
    expect(errorOf(TWICE)).toBeNull();
  });

  // Without an ABI no list or struct is encoded: it went out as an empty
  // argument, so it is refused, not by the bytes rule.
  it('has no bytes rule and no hint while no ABI is loaded', async () => {
    await type(ITEMS, '["hello"]');
    expect(errorOf(ITEMS)).toBe(NESTED_ERROR);

    await mount({ types: TYPES, hasAbi: false }, 'no-abi');
    expect(textOf(ITEMS)).not.toContain(NESTED_HINT);
    expect(textOf(CONFIG)).not.toContain(NESTED_HINT);
    await type(ITEMS, '["hello"]');
    expect(errorOf(ITEMS)).toBe('Could not encode this value as List<bytes>');
    await type(CONFIG, '{"b":"hello","n":1}');
    expect(errorOf(CONFIG)).toBe('Could not encode this value as S');
  });

  it('does not submit plain text in a list and submits hex as bytes', async () => {
    await type(ITEMS, '["hello"]');
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(ITEMS)).toBe(NESTED_ERROR);

    await type(ITEMS, '["0x6869"]');
    await type(CONFIG, '{"b":"0x6869","n":1}');
    await type(NUMBERS, '[1,2]');
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    const sent = mockSubmit.mock.calls[0][0].arguments;
    const abi = { types: TYPES };
    const lib = abi as unknown as ContractABI;
    const data = (index: number) =>
      parseArgument(
        sent[index].value,
        sent[index].raw_type,
        abi,
        sent[index].type,
      );
    const HI = hexToBytes('6869');

    expect(data(0)).toBe('00000001000000026869');
    expect(data(0)).toBe(bytesToHex(encodeByType([HI], 'List<bytes>', lib)));
    expect(data(3)).toBe(
      bytesToHex(encodeByType({ b: HI, n: 1 }, 'S', lib, true)),
    );
    expect(data(2)).toBe('000000020000000100000002');
  });
});

describe('Smart Contract argument holding a struct', () => {
  const TYPES: Record<string, ABIType> = {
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
  };
  // The types parseAbiFunctions gives: 'struct', and the name under an Option.
  const STRUCT_ARGS: Args = {
    point: { type: 'struct', raw_type: 'P', required: true },
    pair: { type: 'struct', raw_type: 'N', required: false },
    config: { type: 'struct', raw_type: 'S', required: false },
    maybe: { type: 'P', raw_type: 'Option<P>', required: false },
    maybeConfig: { type: 'S', raw_type: 'Option<S>', required: false },
    twice: { type: 'Option', raw_type: 'Option<Option<P>>', required: false },
    list: { type: 'array', raw_type: 'List<P>', required: false },
  };
  const [POINT, PAIR, CONFIG, MAYBE, MAYBE_CONFIG, TWICE, LIST] = [
    0, 1, 2, 3, 4, 5, 6,
  ].map(index => `arguments[${index}].value`);
  const NESTED_ERROR =
    'Every bytes value must be hex, for example 0x68656c6c6f';
  const NESTED_HINT = 'Bytes values as hex, with or without 0x';
  const STRUCT_ERROR = 'Enter the struct as JSON, for example {"name": 1}';
  const P = '{"n":1,"s":"x"}';

  const mount = async (hasAbi = true, key = 'struct') => {
    await act(async () => {
      root.render(
        <Harness key={key} args={STRUCT_ARGS} types={TYPES} hasAbi={hasAbi} />,
      );
    });
  };

  beforeEach(() => mount());

  const sent = (index: number) => {
    const argument = mockSubmit.mock.calls[0][0].arguments[index];
    return parseArgument(
      argument.value,
      argument.raw_type,
      { types: TYPES },
      argument.type,
    );
  };

  it.each([
    ['a missing field', POINT, '{"s":"x"}', 'Missing field "n" in P'],
    [
      'a key in the wrong case',
      PAIR,
      '{"x":1,"Y":2}',
      'Unknown field "Y" in N',
    ],
    [
      'an unknown key',
      POINT,
      '{"n":1,"s":"x","z":1}',
      'Unknown field "z" in P',
    ],
    [
      'a missing field under an Option',
      MAYBE,
      '{"s":"x"}',
      'Missing field "n" in P',
    ],
    [
      'an unknown key under an Option',
      MAYBE,
      '{"n":1,"s":"x","S":2}',
      'Unknown field "S" in P',
    ],
  ])('refuses %s and submits nothing', async (_label, name, value, error) => {
    await type(POINT, P);
    await type(name, value);
    expect(errorOf(name)).toBe(error);

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(name)).toBe(error);
  });

  it('submits complete structs, sent as before', async () => {
    await type(POINT, '{"s":"x"}');
    expect(errorOf(POINT)).toBe('Missing field "n" in P');

    await type(POINT, P);
    await type(PAIR, '{"x":1,"y":2}');
    await type(CONFIG, '{"b":"0x6869","n":1}');
    [POINT, PAIR, CONFIG].forEach(name => expect(errorOf(name)).toBeNull());
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    expect(sent(0)).toBe('000000010000000178');
    expect(sent(1)).toBe('00000000000000010000000000000002');
    expect(sent(2)).toBe('00000002686900000001');
  });

  it('asks for a required struct before reading its fields', async () => {
    await type(POINT, '{"s":"x"}');
    expect(errorOf(POINT)).toBe('Missing field "n" in P');

    await type(POINT, '');
    expect(errorOf(POINT)).toBe('This field is required');
  });

  it('names a missing field before the bytes rule and keeps the bytes rule', async () => {
    await type(CONFIG, '{"b":"hello"}');
    expect(errorOf(CONFIG)).toBe('Missing field "n" in S');
    await type(CONFIG, '{"n":1}');
    expect(errorOf(CONFIG)).toBe('Missing field "b" in S');
    await type(CONFIG, '{"b":"hello","n":1,"z":1}');
    expect(errorOf(CONFIG)).toBe('Unknown field "z" in S');

    await type(CONFIG, '{"b":"hello","n":1}');
    expect(errorOf(CONFIG)).toBe(NESTED_ERROR);
    await type(CONFIG, 'not json');
    expect(errorOf(CONFIG)).toBe(STRUCT_ERROR);
    await type(CONFIG, '{"b":"hello","n":"abc"}');
    expect(errorOf(CONFIG)).toBe('Could not encode field "n" in S');
    await type(CONFIG, '{"b":"hello","n":1}');
    expect(errorOf(CONFIG)).toBe(NESTED_ERROR);

    await type(POINT, P);
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    await type(CONFIG, '{"b":"6869","n":1}');
    expect(errorOf(CONFIG)).toBeNull();
  });

  it('submits a present Option<Struct> with its option prefix', async () => {
    await type(POINT, P);
    await type(MAYBE, P);
    await type(MAYBE_CONFIG, '{"b":"0x6869","n":1}');
    expect(errorOf(MAYBE)).toBeNull();
    expect(errorOf(MAYBE_CONFIG)).toBeNull();
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    expect(sent(3)).toBe('01000000010000000178');
    expect(sent(4)).toBe('0100000002686900000001');
  });

  it('submits an empty Option<Struct> as no value', async () => {
    await type(MAYBE, '{"s":"x"}');
    expect(errorOf(MAYBE)).toBe('Missing field "n" in P');
    await type(MAYBE, '');
    expect(errorOf(MAYBE)).toBeNull();

    await type(POINT, P);
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].arguments[3].value).toBe('');
    expect(sent(3)).toBe('');
    expect(sent(4)).toBe('');
  });

  it('holds the bytes of an Option<Struct> to the bytes rule', async () => {
    expect(textOf(MAYBE_CONFIG)).toContain(NESTED_HINT);
    expect(textOf(MAYBE)).not.toContain(NESTED_HINT);

    await type(MAYBE_CONFIG, '{"b":"hello","n":1}');
    expect(errorOf(MAYBE_CONFIG)).toBe(NESTED_ERROR);
    await type(MAYBE_CONFIG, '{"n":1}');
    expect(errorOf(MAYBE_CONFIG)).toBe('Missing field "b" in S');
    await type(MAYBE_CONFIG, '{"b":"6869","n":1}');
    expect(errorOf(MAYBE_CONFIG)).toBeNull();
  });

  // Without the rule each of these went out as an empty or a short argument.
  it.each([
    ['a list in an Option<Struct>', MAYBE, '[1,"x"]', STRUCT_ERROR],
    ['unquoted keys in an Option<Struct>', MAYBE, '{n:1,s:"x"}', STRUCT_ERROR],
    ['a number in an Option<Struct>', MAYBE, '5', STRUCT_ERROR],
    ['null in an Option<Struct>', MAYBE, 'null', STRUCT_ERROR],
    ['a list in a struct', POINT, '[1,"x"]', STRUCT_ERROR],
    ['a number in a struct', POINT, '5', STRUCT_ERROR],
    ['unquoted keys in a struct', POINT, '{n:1,s:"x"}', STRUCT_ERROR],
    [
      'null in a number field',
      POINT,
      '{"n":null,"s":"x"}',
      'Could not encode field "n" in P',
    ],
    [
      'a text in a number field',
      POINT,
      '{"n":"abc","s":"x"}',
      'Could not encode field "n" in P',
    ],
    [
      'a bad number under an Option',
      MAYBE,
      '{"n":"1,5","s":"x"}',
      'Could not encode field "n" in P',
    ],
    [
      'a list item missing a field',
      LIST,
      '[{"n":1}]',
      'Missing field "s" in P',
    ],
    [
      'a list item with a key in the wrong case',
      LIST,
      '[{"n":1,"s":"x"},{"N":2,"s":"y"}]',
      'Unknown field "N" in P',
    ],
    [
      'a list item with a bad number',
      LIST,
      '[{"n":1,"s":"x"},{"n":"abc","s":"y"}]',
      'Could not encode field "n" in item 2 of List<P>',
    ],
    [
      'a list item that is no struct',
      LIST,
      '[[1,"x"]]',
      'Could not encode item 1 of List<P>',
    ],
  ])('refuses %s and submits nothing', async (_label, name, value, error) => {
    if (name !== POINT) await type(POINT, P);
    await type(name, value);
    expect(errorOf(name)).toBe(error);

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(name)).toBe(error);
  });

  it('submits a list of complete structs and a number given as text', async () => {
    await type(POINT, '{"n":"1","s":"x"}');
    await type(LIST, '[{"n":1,"s":"x"},{"n":2,"s":""}]');
    expect(errorOf(POINT)).toBeNull();
    expect(errorOf(LIST)).toBeNull();
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    expect(sent(0)).toBe('000000010000000178');
    expect(sent(6)).toBe('0000000200000001000000017800000002' + '00000000');
  });

  // None of these is encoded as a struct: each went out as an empty argument.
  it('has no struct rule under a second Option and while no ABI is loaded', async () => {
    await type(TWICE, '{"s":"x"}');
    expect(errorOf(TWICE)).toBe(
      'Could not encode this value as Option<Option<P>>',
    );
    await type(POINT, '{"s":"x"}');
    expect(errorOf(POINT)).toBe('Missing field "n" in P');

    await mount(false, 'no-abi');
    await type(POINT, '{"s":"x"}');
    expect(errorOf(POINT)).toBe('Could not encode this value as P');
    await type(MAYBE, '{"s":"x"}');
    expect(errorOf(MAYBE)).toBe('Could not encode this value as Option<P>');
  });
});

describe('Smart Contract argument that is a list, an address or a mistyped field', () => {
  const TYPES: Record<string, ABIType> = {
    P: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u32' },
        { name: 's', type: 'ManagedBuffer' },
      ],
    },
    F: {
      type: 'struct',
      fields: [
        { name: 'flag', type: 'bool' },
        { name: 's', type: 'ManagedBuffer' },
      ],
    },
  };
  const RULE_ARGS: Args = {
    numbers: { type: 'array', raw_type: 'List<u64>', required: false },
    maybe: { type: 'array', raw_type: 'Option<List<u64>>', required: false },
    points: { type: 'array', raw_type: 'List<P>', required: false },
    vecs: { type: 'array', raw_type: 'List<Vec<u8>>', required: false },
    options: {
      type: 'array',
      raw_type: 'List<Option<bytes>>',
      required: false,
    },
    owner: { type: 'string', raw_type: 'Address', required: false },
    heir: { type: 'string', raw_type: 'Option<Address>', required: false },
    flags: { type: 'struct', raw_type: 'F', required: false },
  };
  const [NUMBERS, MAYBE, POINTS, VECS, OPTIONS, OWNER, HEIR, FLAGS] = [
    0, 1, 2, 3, 4, 5, 6, 7,
  ].map(index => `arguments[${index}].value`);
  const LIST_ERROR = 'Enter the list as JSON, for example [1, 2]';
  const UNSUPPORTED = 'This argument type cannot be sent from this form yet';
  const ADDRESS_ERROR = 'Enter a valid Klever address';
  const ZERO_ADDRESS =
    'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';

  const mount = async (hasAbi = true, key = 'rules') => {
    await act(async () => {
      root.render(
        <Harness key={key} args={RULE_ARGS} types={TYPES} hasAbi={hasAbi} />,
      );
    });
  };

  beforeEach(() => mount());

  const sent = (index: number) => {
    const argument = mockSubmit.mock.calls[0][0].arguments[index];
    return parseArgument(
      argument.value,
      argument.raw_type,
      { types: TYPES },
      argument.type,
    );
  };

  // Without the rule each of these went out as an empty argument.
  it.each([
    ['numbers with commas', NUMBERS, '1,2,3'],
    ['one number', NUMBERS, '5'],
    ['a list that is not closed', NUMBERS, '[1,2'],
    ['one number in an optional list', MAYBE, '5'],
    ['one struct in a list of structs', POINTS, '{"n":1,"s":"x"}'],
  ])('refuses %s and submits nothing', async (_label, name, value) => {
    await type(name, value);
    expect(errorOf(name)).toBe(LIST_ERROR);

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(name)).toBe(LIST_ERROR);
  });

  it('submits a JSON list, an empty list and an untouched optional list', async () => {
    await type(NUMBERS, '5');
    expect(errorOf(NUMBERS)).toBe(LIST_ERROR);
    await type(NUMBERS, '[1,2]');
    await type(POINTS, '[]');
    [NUMBERS, MAYBE, POINTS].forEach(name => expect(errorOf(name)).toBeNull());
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    expect(sent(0)).toBe('0000000200000000000000010000000000000002');
    expect(sent(1)).toBe('');
    expect(sent(2)).toBe('');
  });

  it('submits an explicit empty list under an Option as a value', async () => {
    await type(MAYBE, '[]');
    expect(errorOf(MAYBE)).toBeNull();
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    expect(sent(1)).toBe('0100000000');
  });

  // Each of these passed every rule and went out as a count without items.
  it.each([
    ['a list of Vec', VECS, '["6869"]'],
    ['a list of Option', OPTIONS, '["6869"]'],
  ])('refuses %s and submits nothing', async (_label, name, value) => {
    await type(name, value);
    expect(errorOf(name)).toBe(UNSUPPORTED);

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    await type(name, '');
    expect(errorOf(name)).toBeNull();
  });

  it.each([
    ['an address', OWNER, 5],
    ['an optional address', HEIR, 6],
  ])(
    'refuses %s that is not one and submits a real one',
    async (_label, name, index) => {
      await type(name, 'klv1xyz');
      expect(errorOf(name)).toBe(ADDRESS_ERROR);
      await submit();
      expect(mockSubmit).not.toHaveBeenCalled();

      await type(name, '');
      expect(errorOf(name)).toBeNull();
      await type(name, ZERO_ADDRESS);
      expect(errorOf(name)).toBeNull();
      await submit();
      expect(mockSubmit).toHaveBeenCalledTimes(1);
      expect(sent(index)).toBe(`${index === 6 ? '01' : ''}${'0'.repeat(64)}`);
    },
  );

  it('holds an address to its rule while no ABI is loaded', async () => {
    await mount(false, 'no-abi');
    await type(OWNER, 'klv1xyz');
    expect(errorOf(OWNER)).toBe(ADDRESS_ERROR);
    await type(OWNER, ZERO_ADDRESS);
    expect(errorOf(OWNER)).toBeNull();
  });

  it('refuses a struct field of the wrong JSON type and submits the right one', async () => {
    await type(FLAGS, '{"flag":"false","s":"x"}');
    expect(errorOf(FLAGS)).toBe('Field "flag" in F must be true or false');
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    await type(FLAGS, '{"flag":false,"s":{"x":1}}');
    expect(errorOf(FLAGS)).toBe('Field "s" in F must be text in quotes');

    await type(FLAGS, '{"flag":false,"s":"x"}');
    expect(errorOf(FLAGS)).toBeNull();
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(sent(7)).toBe('000000000178');
  });
});

describe('Smart Contract argument of an input type the section does not draw', () => {
  const LINK_ARGS: Args = {
    secret: { type: 'hidden', raw_type: 'u64', required: false },
    pass: { type: 'password', raw_type: 'ManagedBuffer', required: false },
    note: { type: 'string', raw_type: 'ManagedBuffer', required: false },
  };
  const [SECRET, PASS, NOTE_TEXT] = [0, 1, 2].map(
    index => `arguments[${index}].value`,
  );

  beforeEach(async () => {
    await act(async () => {
      root.render(<Harness key="link" args={LINK_ARGS} hasAbi={false} />);
    });
  });

  it('draws it as a visible text argument with its label', () => {
    expect(field(SECRET).getAttribute('type')).toBe('text');
    // Drawn by its raw type, as any other ManagedBuffer.
    expect(field(PASS).getAttribute('type')).toBe('string');
    expect(textOf(SECRET)).toContain('secret');
    expect(textOf(PASS)).toContain('pass');
  });

  it('keeps a known input type as it is', () => {
    expect(field(NOTE_TEXT).getAttribute('type')).toBe('string');
    expect(textOf(NOTE_TEXT)).toContain('note');
  });

  it('submits what is typed in it, encoded by its own type', async () => {
    await type(SECRET, '7');
    await type(NOTE_TEXT, 'hi');
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    const sent = mockSubmit.mock.calls[0][0].arguments;
    expect(sent[0].value).toBe('7');
    expect(parseArgument(sent[0].value, sent[0].raw_type, null)).toBe('07');
    expect(parseArgument(sent[2].value, sent[2].raw_type, null)).toBe('6869');
  });
});

describe('Smart Contract argument that is an integer', () => {
  const INT_ARGS: Args = {
    small: { type: 'number', raw_type: 'i8', required: false },
    wide: { type: 'number', raw_type: 'Option<i64>', required: false },
    count: { type: 'number', raw_type: 'u8', required: false },
    big: { type: 'number', raw_type: 'BigInt', required: false },
  };
  const [SMALL, WIDE, COUNT, BIG] = [0, 1, 2, 3].map(
    index => `arguments[${index}].value`,
  );

  beforeEach(async () => {
    await act(async () => {
      root.render(<Harness key="ints" args={INT_ARGS} hasAbi={false} />);
    });
  });

  const sent = (index: number) => {
    const argument = mockSubmit.mock.calls[0][0].arguments[index];
    return parseArgument(
      argument.value,
      argument.raw_type,
      null,
      argument.type,
    );
  };

  it('takes a negative value in a signed type and submits it as typed', async () => {
    await type(SMALL, '-5');
    await type(WIDE, '-1');
    expect(errorOf(SMALL)).toBeNull();
    expect(errorOf(WIDE)).toBeNull();
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(sent(0)).toBe('fb');
    expect(sent(1)).toBe('01ffffffffffffffff');
  });

  it('still refuses a negative value in an unsigned type', async () => {
    await type(COUNT, '-5');
    expect(errorOf(COUNT)).toBe('Minimum value is 0');
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a value above the range of an i8',
      SMALL,
      '200',
      'This value must be a whole number from -128 to 127 (i8)',
    ],
    [
      'a value below the range of an i8',
      SMALL,
      '-200',
      'Minimum value is -128',
    ],
    [
      'a value above the range of a u8',
      COUNT,
      '300',
      'This value must be a whole number from 0 to 255 (u8)',
    ],
    [
      'a fraction',
      COUNT,
      '1.5',
      'This value must be a whole number from 0 to 255 (u8)',
    ],
    [
      'a negative BigInt',
      BIG,
      '-5',
      'This value cannot be negative, a negative BigInt is not supported yet',
    ],
  ])('refuses %s and submits nothing', async (_label, name, value, message) => {
    await type(name, value);
    expect(errorOf(name)).toBe(message);
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('submits a value inside its range and leaves an empty one out', async () => {
    await type(COUNT, '255');
    await type(BIG, '12');
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(sent(2)).toBe('ff');
    expect(sent(3)).toBe('0c');
    expect(sent(0)).toBe('');
    expect(sent(1)).toBe('');
  });
});

describe('Smart Contract argument the encoder does not take', () => {
  const ODD_ARGS: Args = {
    many: { type: 'array', raw_type: 'List', required: false },
    note: { type: 'string', raw_type: 'ManagedBuffer', required: false },
  };
  const [MANY, TEXT] = [0, 1].map(index => `arguments[${index}].value`);

  beforeEach(async () => {
    await act(async () => {
      root.render(<Harness key="odd" args={ODD_ARGS} hasAbi={false} />);
    });
  });

  it('refuses a value that would go out as an empty argument', async () => {
    await type(MANY, '[1]');
    expect(errorOf(MANY)).toBe('Could not encode this value as List');
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('submits a text and leaves an untouched argument alone', async () => {
    await type(TEXT, 'hi');
    expect(errorOf(MANY)).toBeNull();
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    const sent = mockSubmit.mock.calls[0][0].arguments;
    expect(parseArgument(sent[1].value, sent[1].raw_type, null)).toBe('6869');
  });
});

describe('Smart Contract arguments when the function or the ABI changes', () => {
  const VARIADIC: Args = {
    ids: { type: 'variadic', raw_type: 'variadic<u64>', required: false },
  };
  const PLAIN: Args = {
    amount: { type: 'number', raw_type: 'u64', required: false },
  };

  const Switch = ({
    args,
    hasAbi = true,
    defaults,
  }: {
    args?: Args;
    hasAbi?: boolean;
    defaults?: Record<string, unknown>;
  }) => {
    const methods = useForm({ mode: 'all', defaultValues: defaults });
    return (
      <ThemeProvider theme={theme}>
        <FormProvider {...methods}>
          <form onSubmit={methods.handleSubmit(mockSubmit)}>
            <ArgumentsSection
              arguments={args}
              handleInputChange={() => undefined}
              hasAbi={hasAbi}
            />
          </form>
        </FormProvider>
      </ThemeProvider>
    );
  };
  const show = (
    args?: Args,
    hasAbi = true,
    defaults?: Record<string, unknown>,
  ) =>
    act(async () => {
      root.render(<Switch args={args} hasAbi={hasAbi} defaults={defaults} />);
    });
  const addButton = () =>
    Array.from(host.querySelectorAll('button')).find(
      button => button.textContent === 'Add Argument',
    );
  const rows = () => host.querySelectorAll('input[name^="arguments["]').length;
  const submitted = () =>
    (mockSubmit.mock.calls[0][0].arguments ?? []).map(
      (argument: { raw_type: string }) => argument.raw_type,
    );

  it('drops the Add Argument button and its rows with the variadic function', async () => {
    await show(VARIADIC);
    expect(addButton()).toBeDefined();
    await act(async () => addButton()!.click());
    expect(rows()).toBe(2);

    await show(PLAIN);
    expect(addButton()).toBeUndefined();
    expect(rows()).toBe(1);
    await submit();
    expect(submitted()).toEqual(['u64']);
  });

  it('keeps the button while the function is variadic', async () => {
    await show(VARIADIC);
    await show({ ...VARIADIC });
    expect(addButton()).toBeDefined();
    await act(async () => addButton()!.click());
    await submit();
    expect(submitted()).toEqual(['variadic<u64>', 'variadic<u64>']);
  });

  it('removes the rows of a function when its ABI goes', async () => {
    await show(PLAIN);
    await type('arguments[0].value', '5');
    await show(undefined, false);
    expect(rows()).toBe(0);
    await submit();
    expect(submitted()).toEqual([]);
  });

  it('keeps the rows of a shared link while there is no ABI', async () => {
    const defaults = {
      arguments: [{ type: 'number', raw_type: 'u64', value: 5 }],
    };
    await show(undefined, false, defaults);
    await show(undefined, false, defaults);
    expect(rows()).toBe(1);
    await submit();
    expect(submitted()).toEqual(['u64']);
  });
});
