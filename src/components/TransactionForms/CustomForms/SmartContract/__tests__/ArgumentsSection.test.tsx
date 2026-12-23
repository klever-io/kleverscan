import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { ArgumentsSection } from '../ArgumentsSection';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));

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

const Harness = () => {
  const methods = useForm({ mode: 'all' });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(mockSubmit)}>
          <ArgumentsSection
            arguments={ARGS}
            handleInputChange={() => undefined}
            hasAbi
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
