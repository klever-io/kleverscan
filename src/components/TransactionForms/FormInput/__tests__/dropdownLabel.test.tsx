import theme from '@/styles/theme';
import { screen, waitFor } from '@testing-library/dom';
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
jest.mock('next/dynamic', () => (loader: any) => {
  const R = jest.requireActual('react');
  let Loaded: any = null;
  let pending: any = null;
  return (props: any) => {
    const [, force] = R.useState(0);
    R.useEffect(() => {
      if (Loaded) return;
      pending =
        pending ||
        loader().then((m: any) => {
          Loaded = m.default || m;
        });
      let live = true;
      pending.then(() => live && force((n: number) => n + 1));
      return () => {
        live = false;
      };
    }, []);
    return Loaded ? R.createElement(Loaded, props) : null;
  };
});
(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let methods: ReturnType<typeof useForm>;

const Harness = () => {
  methods = useForm();
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form>
          <FormInput
            name="kind"
            title="Kind"
            type="dropdown"
            options={[{ label: 'One', value: 1 }]}
            required
          />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

beforeEach(async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(<Harness />));
  // Two boxes: the dropdown itself and its small "Custom value?" choice.
  await waitFor(() => expect(screen.getAllByRole('combobox')).toHaveLength(2));
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const labelled = (): HTMLElement => {
  const label = host?.querySelector('label[for]') as HTMLLabelElement;
  return document.getElementById(label.htmlFor) as HTMLElement;
};

describe('FormInput dropdown accessibility', () => {
  it('ties the label to the box the user sees, not to the hidden input', () => {
    const box = labelled();

    expect(box).toHaveAttribute('role', 'combobox');
    expect(document.querySelectorAll(`[id="${box.id}"]`)).toHaveLength(1);
    expect(box).not.toHaveAttribute('aria-invalid');
  });

  it('marks the visible box invalid and points it at the message', async () => {
    await act(async () => {
      await methods.trigger('kind');
    });
    const box = labelled();

    expect(box).toHaveAttribute('aria-invalid', 'true');
    const id = box.getAttribute('aria-errormessage') as string;
    expect(document.getElementById(id)).toHaveTextContent(/required/i);
  });
});
