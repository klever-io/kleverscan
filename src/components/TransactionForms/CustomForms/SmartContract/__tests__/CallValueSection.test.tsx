import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { CallValueSection } from '../CallValueSection';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
// The token select needs a wallet and the asset lists: a plain input here.
jest.mock('../../../KDASelect/Named', () => ({
  NamedKDASelect: ({ name }: { name: string }) => {
    const { createElement } = jest.requireActual('react');
    const { useFormContext } = jest.requireActual('react-hook-form');
    return createElement('input', { ...useFormContext().register(name) });
  },
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const DUPLICATE = 'This token is already used in another row';

const Harness = () => {
  const methods = useForm({
    mode: 'all',
    defaultValues: { callValue: [{}, {}, {}] },
  });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <CallValueSection />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(async () => {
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

const token = async (index: number, value: string) => {
  await act(async () => {
    const input = host.querySelector(
      `input[name="callValue[${index}].label"]`,
    ) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const messages = () => (host.textContent ?? '').split(DUPLICATE).length - 1;

describe('Smart Contract tokens to send', () => {
  it('names every later row that holds a token already used', async () => {
    await token(0, 'TST-AAAA');
    await token(1, 'TST-AAAA');
    expect(messages()).toBe(1);

    await token(2, 'TST-AAAA');
    expect(messages()).toBe(2);
  });

  it('has no message for different tokens, nor once a token is changed', async () => {
    await token(0, 'TST-AAAA');
    await token(1, 'TST-BBBB');
    expect(messages()).toBe(0);

    await token(2, 'TST-AAAA');
    expect(messages()).toBe(1);
    await token(2, 'TST-CCCC');
    expect(messages()).toBe(0);
  });
});
