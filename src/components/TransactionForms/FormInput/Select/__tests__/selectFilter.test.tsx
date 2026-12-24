import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Filter, { IDropdownItem } from '..';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('next/dynamic', () => () => {
  const Stub = (props: { value?: IDropdownItem | null }) => (
    <span data-shown={JSON.stringify(props.value)} />
  );
  return Stub;
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const OPTIONS: IDropdownItem[] = [
  { label: 'Deploy', value: 1 },
  { label: 'Invoke', value: 0 },
];

const Harness = (props: React.ComponentProps<typeof Filter>) => {
  const methods = useForm({ mode: 'all', defaultValues: { kind: 1 } });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Filter options={OPTIONS} {...props} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

const show = async (props: React.ComponentProps<typeof Filter>) => {
  await act(async () => {
    root.render(<Harness {...props} />);
  });
  const shown = host.querySelector('[data-shown]')?.getAttribute('data-shown');
  return shown === undefined || shown === null ? shown : JSON.parse(shown);
};

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('a dropdown without a name', () => {
  it('shows the option of the value it is handed and writes no hidden input', async () => {
    expect(await show({ value: 1 })).toStrictEqual(OPTIONS[0]);
    expect(host.querySelector('input')).toBeNull();
  });

  it('shows the option a selectFilter makes of the match', async () => {
    const selectFilter = jest.fn((match: IDropdownItem) => ({
      ...match,
      label: `${match.label}!`,
    }));

    expect(await show({ value: 1, selectFilter })).toStrictEqual({
      label: 'Deploy!',
      value: 1,
    });
    expect(selectFilter).toHaveBeenCalledWith(OPTIONS[0]);
  });

  it('shows nothing when the selectFilter returns nothing for the match', async () => {
    const selectFilter = jest.fn(() => undefined);

    expect(await show({ value: 1, selectFilter })).toBeNull();
    expect(selectFilter).toHaveBeenCalledWith(OPTIONS[0]);
  });

  it('keeps working when the options change after a selectFilter returned nothing', async () => {
    const selectFilter = jest.fn((match: IDropdownItem) =>
      match.value === 1 ? undefined : match,
    );
    expect(await show({ value: 1, selectFilter })).toBeNull();

    const next = [{ label: 'Deploy', value: 1 }, ...OPTIONS.slice(1)];
    expect(await show({ value: 1, selectFilter, options: next })).toBeNull();
    expect(await show({ value: 0, selectFilter, options: next })).toStrictEqual(
      OPTIONS[1],
    );
  });

  it('shows nothing for a value no option holds', async () => {
    const selectFilter = jest.fn((match: IDropdownItem) => match);

    expect(await show({ value: 7, selectFilter })).toBeNull();
    expect(selectFilter).not.toHaveBeenCalled();
  });
});

describe('a dropdown with a name and a selectFilter', () => {
  it('shows nothing when the selectFilter returns nothing for the match', async () => {
    const selectFilter = jest.fn(() => undefined);

    expect(await show({ name: 'kind', selectFilter })).toBeNull();
    expect(selectFilter).toHaveBeenCalledWith(OPTIONS[0]);
  });
});
