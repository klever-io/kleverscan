import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import FormInput from '..';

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

const NESTED = 'packInfo[0].packs[0].price';
const DOTTED = 'royalties.itoFixed';
const FLAT = 'amount';
const CLEAN = 'packInfo[0].packs[0].amount';

const Harness = () => {
  const methods = useForm({ mode: 'onChange' });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form>
          {[NESTED, DOTTED, FLAT, CLEAN].map(name => (
            <FormInput key={name} name={name} type="number" precision={2} />
          ))}
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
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

const errorOf = (name: string) =>
  field(name).parentElement?.querySelector('[data-field-error]')?.textContent ??
  null;

describe('FormInput error lookup', () => {
  it.each([
    ['a nested array name', NESTED],
    ['a dotted name', DOTTED],
    ['a flat name', FLAT],
  ])('shows the error of %s under its own field', async (_label, name) => {
    await type(name, '1.123');
    expect(errorOf(name)).toBe('Maximum 2 decimals allowed');
    expect(host.querySelectorAll('[data-field-error]')).toHaveLength(1);

    await type(name, '1.12');
    expect(host.querySelector('[data-field-error]')).toBeNull();
  });

  it('shows nothing for a valid field next to an invalid sibling', async () => {
    await type(NESTED, '1.123');
    await type(CLEAN, '1.12');
    expect(errorOf(CLEAN)).toBeNull();
  });
});
