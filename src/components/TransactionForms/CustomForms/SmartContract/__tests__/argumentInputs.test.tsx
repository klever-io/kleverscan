import theme from '@/styles/theme';
import type { ABIType } from '@/types/contracts';
import { setQueryAndRouter } from '@/utils';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { TextDecoder, TextEncoder } from 'util';
import { ArgumentsSection } from '../ArgumentsSection';
import { argumentKind, parseArgument } from '../index';
import { drawnArgumentType } from '../scalarArgument';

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

const ZERO_ADDRESS =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
const U64_MAX = '18446744073709551615';
const BIG = '1000000000000000001';
const BIG_HEX = '0de0b6b3a7640001';
const UNSUPPORTED = 'This argument type cannot be sent from this form yet';
const EMPTY_HINT = 'An empty field sends no value';

const mockSubmit = jest.fn();
const mockMirror = setQueryAndRouter as jest.Mock;

type Args = Record<
  string,
  { type: string; raw_type: string; required: boolean }
>;

const Harness = ({
  args,
  types,
  hasAbi = true,
  defaults,
}: {
  args?: Args;
  types?: Record<string, ABIType>;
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

beforeEach(() => {
  mockSubmit.mockClear();
  mockMirror.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (props: Parameters<typeof Harness>[0]) =>
  act(async () => {
    root.render(<Harness {...props} />);
  });

const nameOf = (index: number) => `arguments[${index}].value`;
const field = (index: number) =>
  host.querySelector(`input[name="${nameOf(index)}"]`) as HTMLInputElement;

const type = async (index: number, value: string) => {
  await act(async () => {
    const input = field(index);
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

const errorOf = (index: number) =>
  field(index).parentElement?.querySelector('[data-field-error]')
    ?.textContent ?? null;
const textOf = (index: number) => field(index).parentElement?.textContent ?? '';

// What the submitted row sends, read the way the form reads it.
const sent = (index: number, types?: Record<string, ABIType>) => {
  const row = mockSubmit.mock.calls[0][0].arguments[index];
  return parseArgument(
    row.value,
    row.raw_type,
    types ? { types } : null,
    drawnArgumentType(argumentKind(row.raw_type, types)),
  );
};

describe('an integer wider than a number input holds', () => {
  const ARGS: Args = {
    amount: { type: 'number', raw_type: 'u64', required: false },
    total: { type: 'number', raw_type: 'Option<BigUint>', required: false },
    count: { type: 'number', raw_type: 'u32', required: false },
    small: { type: 'number', raw_type: 'i8', required: false },
    signed: { type: 'number', raw_type: 'i64', required: false },
  };
  const [AMOUNT, TOTAL, COUNT, SMALL, SIGNED] = [0, 1, 2, 3, 4];

  beforeEach(() => show({ args: ARGS, hasAbi: false }));

  it('is typed as text under a label that names its raw type, and shows nothing at first', () => {
    [AMOUNT, TOTAL, SIGNED].forEach(index => {
      expect(field(index).getAttribute('type')).toBe('text');
      expect(field(index).value).toBe('');
    });
    expect(textOf(AMOUNT)).toContain('amount (u64)');
    // An Option< is encoded differently: the label has to tell them apart.
    expect(textOf(TOTAL)).toContain('total (Option<BigUint>)');
  });

  it('leaves a type that fits a number as a number input', () => {
    [COUNT, SMALL].forEach(index =>
      expect(field(index).getAttribute('type')).toBe('number'),
    );
  });

  it('keeps every typed digit in the form, in the link and in what is sent', async () => {
    await type(AMOUNT, U64_MAX);
    await type(TOTAL, BIG);
    expect(errorOf(AMOUNT)).toBeNull();
    expect(errorOf(TOTAL)).toBeNull();

    const [query] = mockMirror.mock.calls[mockMirror.mock.calls.length - 1];
    const mirrored = JSON.parse(query.contractDetails).arguments;
    expect(mirrored[AMOUNT].value).toBe(U64_MAX);
    expect(mirrored[TOTAL].value).toBe(BIG);

    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    const rows = mockSubmit.mock.calls[0][0].arguments;
    expect(rows[AMOUNT].value).toBe(U64_MAX);
    expect(rows[TOTAL].value).toBe(BIG);
    expect(sent(AMOUNT)).toBe('ffffffffffffffff');
    expect(sent(TOTAL)).toBe(`0100000008${BIG_HEX}`);
    expect(sent(SIGNED)).toBe('');
  });

  it.each([
    [
      AMOUNT,
      '18446744073709551616',
      'This value must be a whole number from 0 to 18446744073709551615 (u64)',
    ],
    [
      AMOUNT,
      '1.5',
      'This value must be a whole number from 0 to 18446744073709551615 (u64)',
    ],
    [
      AMOUNT,
      '-1',
      'This value must be a whole number from 0 to 18446744073709551615 (u64)',
    ],
    [TOTAL, 'abc', 'This value must be a whole number (BigUint)'],
    [SIGNED, '128', 'This value cannot be sent as i64 from this form yet'],
  ])('refuses what is typed in row %i: %s', async (index, value, message) => {
    await type(index, value);
    expect(errorOf(index)).toBe(message);
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('sends a negative and a small positive value of a signed type', async () => {
    await type(SIGNED, '-1');
    expect(errorOf(SIGNED)).toBeNull();
    await type(SMALL, '-5');
    await submit();
    expect(sent(SIGNED)).toBe('ffffffffffffffff');
    expect(sent(SMALL)).toBe('fb');
  });
});

describe('a wide integer restored from a shared link', () => {
  it('shows and sends a number and a text alike', async () => {
    await show({
      hasAbi: false,
      defaults: {
        arguments: [
          { type: 'number', raw_type: 'u64', value: 5 },
          { type: 'number', raw_type: 'BigUint', value: BIG },
          { type: 'number', raw_type: 'u64', value: U64_MAX },
        ],
      },
    });
    expect(field(0).value).toBe('5');
    expect(field(1).value).toBe(BIG);
    expect(field(2).value).toBe(U64_MAX);

    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(sent(0)).toBe('05');
    expect(sent(1)).toBe(BIG_HEX);
    expect(sent(2)).toBe('ffffffffffffffff');
  });
});

describe('a shared link whose type disagrees with its raw type', () => {
  it('shows an address behind no toggle and sends what it shows', async () => {
    await show({
      hasAbi: false,
      defaults: {
        arguments: [
          { type: 'checkbox', raw_type: 'Address', value: ZERO_ADDRESS },
          { type: 'checkbox', raw_type: 'bool', value: true },
          { type: 'number', raw_type: 'String', value: 'hi' },
          { type: 'hidden', raw_type: 'u8', value: 7 },
        ],
      },
    });
    expect(field(0).getAttribute('type')).toBe('string');
    expect(field(0).value).toBe(ZERO_ADDRESS);
    expect(textOf(0)).toContain('(Address)');
    expect(textOf(2)).toContain('(String)');
    expect(field(2).getAttribute('type')).toBe('string');
    expect(field(2).value).toBe('hi');
    expect(field(3).getAttribute('type')).toBe('number');
    expect(field(3).value).toBe('7');

    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(sent(0)).toBe('0'.repeat(64));
    expect(sent(1)).toBe('01');
    expect(sent(2)).toBe('6869');
    expect(sent(3)).toBe('07');
  });

  it('keeps the toggle of a plain bool, and only of a plain bool', async () => {
    await show({
      hasAbi: false,
      defaults: {
        arguments: [
          { type: 'checkbox', raw_type: 'Address', value: ZERO_ADDRESS },
          { type: 'checkbox', raw_type: 'bool', value: true },
          { type: 'string', raw_type: 'Option<bool>', value: false },
        ],
      },
    });
    expect(field(1).getAttribute('type')).toBe('checkbox');
    // A bool under an Option is a choice with no value in it, not a toggle.
    expect(field(2).getAttribute('type')).toBe('text');
    expect(host.querySelectorAll('input[type="checkbox"]').length).toBe(1);
  });

  it('shows a row without a raw type, or with one nothing knows, as text', async () => {
    await show({
      hasAbi: false,
      defaults: {
        arguments: [
          { type: 'checkbox', value: 'x' },
          { type: 'checkbox', raw_type: 'Unknown', value: 'y' },
          { type: 'enum', raw_type: 'Mode', value: 'z' },
          { type: 'object', raw_type: 5, value: 'w' },
        ],
      },
    });
    ['x', 'y', 'z', 'w'].forEach((value, index) => {
      expect(field(index).getAttribute('type')).toBe('text');
      expect(field(index).value).toBe(value);
    });
    expect(host.querySelectorAll('input[type="checkbox"]').length).toBe(0);

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});

describe('an enum of the ABI', () => {
  const types = {
    Mode: {
      type: 'enum',
      variants: [
        { name: 'Off', discriminant: 0 },
        { name: 'On', discriminant: 1 },
      ],
    },
  } as unknown as Record<string, ABIType>;
  // A link drops the choices: the row is the number input the section draws.
  const link = (value: unknown) => ({
    types,
    defaults: {
      arguments: [{ type: 'enum', raw_type: 'Mode', value }],
    },
  });

  it('draws a row without its choices as a number and refuses the number of no variant', async () => {
    await show(link(5));
    expect(field(0).getAttribute('type')).toBe('number');
    await submit();
    expect(errorOf(0)).toBe('This value is not a variant of Mode');
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('sends the number of a variant', async () => {
    await show(link(1));
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(sent(0, types)).toBe('01');
  });
});

describe('a text argument under an Option', () => {
  const ARGS: Args = {
    memo: { type: 'string', raw_type: 'Option<String>', required: false },
    buffer: {
      type: 'string',
      raw_type: 'Option<ManagedBuffer>',
      required: false,
    },
    token: {
      type: 'string',
      raw_type: 'Option<TokenIdentifier>',
      required: false,
    },
    note: { type: 'string', raw_type: 'String', required: false },
    count: { type: 'number', raw_type: 'Option<u8>', required: false },
    data: { type: 'string', raw_type: 'Option<bytes>', required: false },
  };

  beforeEach(() => show({ args: ARGS, hasAbi: false }));

  it('says that an empty field sends no value, there and nowhere else', () => {
    [0, 1, 2].forEach(index => expect(textOf(index)).toContain(EMPTY_HINT));
    [3, 4, 5].forEach(index => expect(textOf(index)).not.toContain(EMPTY_HINT));
    expect(textOf(5)).toContain('Hex, with or without 0x');
  });

  it('sends a blank as no value and a text as its value, as before', async () => {
    await type(1, 'hi');
    await submit();
    expect(sent(0)).toBe('');
    expect(sent(1)).toBe('01000000026869');
  });
});

describe('a variadic argument in the section', () => {
  const ARGS: Args = {
    count: { type: 'number', raw_type: 'u8', required: true },
    ids: { type: 'variadic', raw_type: 'variadic<u64>', required: true },
  };

  beforeEach(() => show({ args: ARGS }));

  it('does not ask for values: a call can go without them', async () => {
    await type(0, '5');
    await submit();
    expect(errorOf(1)).toBeNull();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it.each(['[1,2]', '5', '[]'])('refuses it holding %s', async value => {
    await type(0, '5');
    await type(1, value);
    expect(errorOf(1)).toBe(UNSUPPORTED);
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('still asks for a required argument that is no variadic', async () => {
    await submit();
    expect(errorOf(0)).toBe('This field is required');
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});
