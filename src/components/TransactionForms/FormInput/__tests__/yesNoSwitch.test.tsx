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

type Options = [string, string];

const Harness = ({
  options,
  required,
  onSubmit,
}: {
  options: Options;
  required?: boolean;
  onSubmit: (v: Record<string, unknown>) => void;
}) => {
  const methods = useForm();
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <FormInput
            name="flag"
            title="Can freeze"
            type="checkbox"
            toggleOptions={options}
            required={required}
          />
          <button type="submit">go</button>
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
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const setup = (options: Options, required = false) => {
  const onSubmit = jest.fn();
  act(() => {
    root.render(
      <Harness options={options} required={required} onSubmit={onSubmit} />,
    );
  });
  return onSubmit;
};

const click = async (el: HTMLElement) => {
  await act(async () => {
    el.click();
  });
};

describe('FormInput Yes/No switch', () => {
  it('hides the words No and Yes and names the checkbox after the title', () => {
    setup(['No', 'Yes']);
    expect(screen.queryByText('No')).toBeNull();
    expect(screen.queryByText('Yes')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Can freeze' })).toBeTruthy();
  });

  it('keeps both option words for any other options', () => {
    setup(['In Favor', 'Against']);
    expect(screen.getByText('In Favor')).toBeTruthy();
    expect(screen.getByText('Against')).toBeTruthy();
  });

  it.each([
    ['No/Yes', ['No', 'Yes'] as Options],
    ['In Favor/Against', ['In Favor', 'Against'] as Options],
  ])('flips the registered value from false to true (%s)', async (_n, opts) => {
    const onSubmit = setup(opts);

    await click(screen.getByText('go'));
    expect(onSubmit.mock.calls[0][0]).toEqual({ flag: false });

    await click(screen.getByRole('checkbox'));
    await click(screen.getByText('go'));
    expect(onSubmit.mock.calls[1][0]).toEqual({ flag: true });
  });

  it('still shows the required marker on a required Yes/No field', () => {
    setup(['No', 'Yes'], true);
    expect(screen.getByText('(required)')).toBeTruthy();
  });
});
