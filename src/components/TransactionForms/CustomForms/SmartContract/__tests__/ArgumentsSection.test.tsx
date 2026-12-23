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
    ['a struct without its bytes field', CONFIG, '{"n":1}'],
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
    await type(name, '["hello"]');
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
