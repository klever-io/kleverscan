import theme from '@/styles/theme';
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
jest.mock('@/contexts/contract', () => ({ useContract: jest.fn() }));
jest.mock('@/utils/hooks', () => ({ useDidUpdateEffect: jest.fn() }));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: jest.fn(() => 'mainnet'),
}));
// The real dropdown of the form around a list that shows its pick, or its
// placeholder, and every option as a button.
jest.mock('next/dynamic', () => (loader: unknown) => {
  const { createElement } = jest.requireActual('react');
  type Option = { label: string; value: unknown };
  // The alias of the list itself is compiled to a path that climbs.
  const source = String(loader);
  if (!/\.\.\/Select["'`]/.test(source)) {
    return /["'`]\.\/Select["'`]/.test(source)
      ? jest.requireActual('../../../FormInput/Select').default
      : () => null;
  }
  return function MockSelect(props: {
    options?: Option[];
    value?: Option | null;
    placeholder?: string;
    onChange?: (option: Option) => void;
  }) {
    return createElement(
      'div',
      null,
      createElement(
        'span',
        { 'data-shown': true },
        props.value ? props.value.label : props.placeholder,
      ),
      ...(props.options ?? []).map(option =>
        createElement(
          'button',
          {
            type: 'button',
            key: option.label,
            'data-option': option.label,
            onClick: () => props.onChange?.(option),
          },
          option.label,
        ),
      ),
    );
  };
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockSubmit = jest.fn();

type Args = Record<
  string,
  { type: string; raw_type: string; required: boolean }
>;

const Harness = ({
  args,
  defaults,
}: {
  args?: Args;
  defaults?: Record<string, unknown>;
}) => {
  const methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(mockSubmit)}>
          <ArgumentsSection
            arguments={args}
            types={{}}
            handleInputChange={() => undefined}
            hasAbi={args !== undefined}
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
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
    });
  }
};

const show = async (props: Parameters<typeof Harness>[0]) => {
  await act(async () => {
    root.render(<Harness {...props} />);
  });
  await settle();
};

// The box of the first argument: its hidden input sits next to the list.
const box = () =>
  host.querySelector('input[name="arguments[0].value"]')!.parentElement!;
const shown = () => box().querySelector('[data-shown]')?.textContent;
const options = () =>
  Array.from(box().querySelectorAll('[data-option]')).map(
    option => option.textContent,
  );
const choose = async (label: string) => {
  await act(async () => {
    (box().querySelector(`[data-option="${label}"]`) as HTMLElement).click();
  });
  await settle();
};

// What the form sends for the row, read the way the form reads it.
const sent = async () => {
  mockSubmit.mockClear();
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
  if (mockSubmit.mock.calls.length === 0) return 'nothing sent';
  const row = mockSubmit.mock.calls[0][0].arguments[0];
  return parseArgument(
    row.value,
    row.raw_type,
    { types: {} },
    drawnArgumentType(argumentKind(row.raw_type, {})),
  );
};

const FLAG: Args = {
  flag: { type: 'checkbox', raw_type: 'Option<bool>', required: false },
};

describe('the choice a bool under an Option is drawn as', () => {
  it('starts on no value, says so, and sends none', async () => {
    await show({ args: FLAG });

    expect(options()).toEqual(['No value', 'True', 'False']);
    expect(shown()).toBe('No value');
    expect(host.textContent).toContain('An empty field sends no value');
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    expect(await sent()).toBe('');
  });

  it.each([
    ['True', '0101'],
    ['False', '0100'],
  ])('shows %s once it is picked and sends %s', async (label, data) => {
    await show({ args: FLAG });
    await choose(label);

    expect(shown()).toBe(label);
    expect(await sent()).toBe(data);
  });

  it('goes back to no value when that is picked after a value', async () => {
    await show({ args: FLAG });
    await choose('True');
    await choose('No value');

    expect(shown()).toBe('No value');
    expect(await sent()).toBe('');
  });

  it('shows the false a link hands over, and sends it', async () => {
    await show({
      defaults: {
        arguments: [{ type: 'string', raw_type: 'Option<bool>', value: false }],
      },
    });

    expect(shown()).toBe('False');
    expect(await sent()).toBe('0100');
  });
});
