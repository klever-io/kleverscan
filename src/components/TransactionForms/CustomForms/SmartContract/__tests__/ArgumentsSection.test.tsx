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
    ['a list that is not JSON', ITEMS, '0x6869'],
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

  it('keeps a list without bytes and a list of lists free of the rule', async () => {
    await type(ITEMS, '["hello"]');
    expect(errorOf(ITEMS)).toBe(NESTED_ERROR);

    await type(NUMBERS, '["hello"]');
    expect(errorOf(NUMBERS)).toBeNull();
    await type(NUMBERS, 'not json');
    expect(errorOf(NUMBERS)).toBeNull();
    await type(PAIRS, '[["hello"]]');
    expect(errorOf(PAIRS)).toBeNull();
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

  it('has no rule and no hint while no ABI is loaded', async () => {
    await type(ITEMS, '["hello"]');
    expect(errorOf(ITEMS)).toBe(NESTED_ERROR);

    await mount({ types: TYPES, hasAbi: false }, 'no-abi');
    expect(textOf(ITEMS)).not.toContain(NESTED_HINT);
    expect(textOf(CONFIG)).not.toContain(NESTED_HINT);
    await type(ITEMS, '["hello"]');
    expect(errorOf(ITEMS)).toBeNull();
    await type(CONFIG, '{"b":"hello","n":1}');
    expect(errorOf(CONFIG)).toBeNull();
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

  it('has no struct rule under a second Option and while no ABI is loaded', async () => {
    await type(TWICE, '{"s":"x"}');
    expect(errorOf(TWICE)).toBeNull();
    await type(POINT, '{"s":"x"}');
    expect(errorOf(POINT)).toBe('Missing field "n" in P');

    await mount(false, 'no-abi');
    await type(POINT, '{"s":"x"}');
    expect(errorOf(POINT)).toBeNull();
    await type(MAYBE, '{"s":"x"}');
    expect(errorOf(MAYBE)).toBeNull();
  });
});
