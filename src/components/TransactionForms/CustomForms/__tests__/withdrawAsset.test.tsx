import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Withdraw from '../Withdraw';

const mockSubmit = jest.fn();

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false, queue: [] }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
// The picker's own rule on the asset, without its lists and its link.
jest.mock('../../KDASelect', () => {
  const { useFormContext } = jest.requireActual('react-hook-form');
  const { useCollectionField } = jest.requireActual(
    '../../KDASelect/useCollectionField',
  );
  return {
    KDASelect: function MockKdaSelect({ required }: { required?: boolean }) {
      const { register, formState } = useFormContext();
      useCollectionField(register, required);
      const message = formState.errors.collection?.message;
      return message ? (
        <span data-asset-error="">{String(message)}</span>
      ) : null;
    },
  };
});
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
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

const setup = async (defaults: Record<string, unknown>) => {
  act(() => {
    root.render(<Harness defaults={defaults} />);
  });
  await settle();
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};

const assetError = () =>
  host.querySelector('[data-asset-error]')?.textContent ?? null;

const POOL = { withdrawType: 1, amount: 2, currencyId: 'KLV' };

describe('Withdraw: the asset', () => {
  // Without one the node reads the withdrawal as KLV.
  it.each([
    ['Staking', { withdrawType: 0 }],
    ['KDA Pool', POOL],
  ])('refuses a %s withdrawal without an asset', async (_label, preset) => {
    await setup(preset);

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(assetError()).toBe('This field is required');
  });

  it.each([
    ['Staking', { withdrawType: 0, collection: 'TST-AAAA' }],
    ['Staking, with KLV picked', { withdrawType: 0, collection: 'KLV' }],
    ['KDA Pool', { ...POOL, collection: 'TST-AAAA' }],
  ])(
    'sends a %s withdrawal of the asset in the form',
    async (_label, preset) => {
      await setup(preset);

      await submit();

      expect(assetError()).toBeNull();
      expect(mockSubmit).toHaveBeenCalledTimes(1);
      expect(mockSubmit.mock.calls[0][0]).toMatchObject(preset);
    },
  );
});
