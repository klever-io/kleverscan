import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Withdraw from '../Withdraw';

const mockKdaProps: Record<string, unknown>[] = [];
const mockSubmit = jest.fn();

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false, queue: [] }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('../../KDASelect', () => ({
  KDASelect: (props: Record<string, unknown>) => {
    mockKdaProps.push(props);
    return null;
  },
}));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: ({
    options = [],
    onChange,
  }: {
    options?: { label: string }[];
    onChange: (option: unknown) => void;
  }) =>
    options.map(option => (
      <button
        type="button"
        key={option.label}
        data-option={option.label}
        onClick={() => onChange(option)}
      />
    )),
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Harness = ({ defaults }: { defaults?: Record<string, unknown> }) => {
  const methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Withdraw formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockClear();
  mockKdaProps.length = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// The dropdown loads through next/dynamic, one level inside another.
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const setup = async (defaults?: Record<string, unknown>) => {
  act(() => {
    root.render(<Harness defaults={defaults} />);
  });
  await settle();
};

const pick = async (label: string) => {
  await act(async () => {
    host
      .querySelector(`[data-option="${label}"]`)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await settle();
};

const type = async (name: string, value: string) => {
  await act(async () => {
    const input = host.querySelector(
      `input[name="${name}"]`,
    ) as HTMLInputElement;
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
  await settle();
};

const errors = () =>
  Array.from(host.querySelectorAll('[data-field-error]')).map(
    node => node.textContent,
  );

const isRequired = () =>
  (host.textContent || '').includes('Withdraw Type (required)');

describe('Withdraw type', () => {
  it('does not submit without a type and says the field is required', async () => {
    await setup();
    expect(isRequired()).toBe(true);

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errors()).toEqual(['This field is required']);
  });

  it('submits Staking, whose value is 0, once it is picked', async () => {
    await setup();
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    await pick('Staking');
    expect(errors()).toEqual([]);
    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({ withdrawType: 0 });
  });

  it('submits KDA Pool, whose value is 1, once it is picked', async () => {
    await setup();
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    await pick('KDA Pool');
    await type('amount', '2');
    await type('currencyId', 'KLV');
    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      withdrawType: 1,
      amount: 2,
      currencyId: 'KLV',
    });
  });

  // The Buckets tab opens the form with the type already set to 0.
  it.each([
    ['Staking', { withdrawType: 0, collection: 'KLV' }],
    ['KDA Pool', { withdrawType: 1, amount: 2, currencyId: 'KLV' }],
  ])('submits a required type that is preset to %s', async (_label, preset) => {
    await setup(preset);
    expect(isRequired()).toBe(true);

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject(preset);
  });

  // Without an asset the node reads the withdrawal as KLV.
  it.each([0, 1])(
    'requires the asset of a withdrawal of type %i',
    async withdrawType => {
      await setup({ withdrawType });

      expect(mockKdaProps.length).toBeGreaterThan(0);
      expect(mockKdaProps.every(props => props.required === true)).toBe(true);
    },
  );
});
