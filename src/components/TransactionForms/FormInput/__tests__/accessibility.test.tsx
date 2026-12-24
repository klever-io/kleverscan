import theme from '@/styles/theme';
import { screen } from '@testing-library/dom';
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

let root: Root | undefined;
let host: HTMLDivElement | undefined;

const render = (ui: React.ReactElement) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(ui));
};

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

let methods: ReturnType<typeof useForm>;

const Harness = ({ children }: { children: React.ReactNode }) => {
  methods = useForm();
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form>{children}</form>
      </FormProvider>
    </ThemeProvider>
  );
};

describe('FormInput accessibility', () => {
  it('ties the label to its input', () => {
    render(
      <Harness>
        <FormInput name="amount" title="Amount" />
      </Harness>,
    );
    expect(screen.getByLabelText('Amount')).toHaveAttribute('name', 'amount');
  });

  it('gives two fields of the same name different ids', () => {
    render(
      <Harness>
        <FormInput name="amount" title="First" />
        <FormInput name="amount" title="Second" />
      </Harness>,
    );
    const first = screen.getByLabelText('First');
    const second = screen.getByLabelText('Second');
    expect(first.id).not.toBe('');
    expect(first.id).not.toBe(second.id);
  });

  it('marks an error, points at its message, and drops both when it clears', async () => {
    render(
      <Harness>
        <FormInput name="amount" title="Amount" />
      </Harness>,
    );
    const input = screen.getByLabelText('Amount');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');

    await act(async () => {
      methods.setError('amount', { type: 'manual', message: 'Too small' });
    });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const id = input.getAttribute('aria-describedby') as string;
    expect(document.getElementById(id)).toHaveTextContent('Too small');

    await act(async () => {
      methods.clearErrors('amount');
    });
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('describes a field by its helper text without calling it invalid', () => {
    render(
      <Harness>
        <FormInput name="amount" title="Amount" helperText="Whole numbers" />
      </Harness>,
    );
    const input = screen.getByLabelText('Amount');
    const id = input.getAttribute('aria-describedby') as string;
    expect(document.getElementById(id)).toHaveTextContent('Whole numbers');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('does not flip a switch when its info icon is clicked', () => {
    render(
      <Harness>
        <FormInput
          name="flag"
          title="Flag"
          type="checkbox"
          toggleOptions={['No', 'Yes']}
          tooltip="Why"
        />
      </Harness>,
    );
    const box = screen.getByRole('checkbox', { name: 'Flag' });
    const icon = host?.querySelector('label svg') as SVGElement;

    act(() =>
      icon.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      ),
    );
    expect(box).not.toBeChecked();

    act(() => screen.getByText('Flag').click());
    expect(box).toBeChecked();
  });

  it('gives a two-word switch an accessible name', () => {
    render(
      <Harness>
        <FormInput
          name="side"
          title="Buy Type"
          type="checkbox"
          toggleOptions={['Market Buy', 'Order Buy']}
        />
      </Harness>,
    );
    expect(
      screen.getByRole('checkbox', { name: 'Buy Type' }),
    ).toBeInTheDocument();
  });
});
