import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import AssetTrigger from '../AssetTrigger';

const mockQueue: { collection?: unknown }[] = [{}];
const mockSetMetadata = jest.fn();
const mockSubmit = jest.fn();

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: mockQueue,
    metadata: '',
    setMetadata: mockSetMetadata,
  }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: 'klv1wallet' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/contracts', () => ({
  assetTriggerTypes: [
    { label: 'Update Metadata (8)', value: 8 },
    { label: 'Update Logo (10)', value: 10 },
  ],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('../CreateAsset/RoyaltiesSection', () => ({
  RoyaltiesSection: () => null,
}));
jest.mock('../CreateAsset/StakingSection', () => ({
  StakingSection: () => null,
}));
jest.mock('../CreateAsset/URIsSection', () => ({ URIsSection: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let methods: UseFormReturn<Record<string, unknown>>;

const Harness = ({ triggerType }: { triggerType: number }) => {
  methods = useForm({ mode: 'all', defaultValues: { triggerType } });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <AssetTrigger formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockClear();
  mockSetMetadata.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const NFT = { value: 'NFT-AAAA', label: 'NFT-AAAA', isNFT: true };
const SFT = { value: 'SFT-AAAA', label: 'SFT-AAAA', isNFT: false };

// The form empties itself on mount, so the values are filled in after it.
const open = async (
  triggerType: number,
  collection: unknown,
  values: Record<string, unknown>,
) => {
  mockQueue[0] = { collection };
  await act(async () => {
    root.render(<Harness triggerType={triggerType} />);
  });
  await act(async () => {
    Object.entries(values).forEach(([name, value]) =>
      methods.setValue(name, value),
    );
  });
};

// Types as a user does: a change event and then leaving the field.
const type = async (name: string, text: string) => {
  const field = host.querySelector(`[name="${name}"]`) as HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    'value',
  )!.set!;
  await act(async () => {
    setValue.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  return mockSubmit.mock.calls[0][0];
};

const hex = (text: string) => Buffer.from(text).toString('hex');

describe('Asset Trigger: Update Metadata', () => {
  it('sends the text of an NFT in the transaction data only', async () => {
    await open(8, NFT, { mime: 'text/plain', receiver: 'klv1holder' });
    await type('metadata', 'hello');

    expect(mockSetMetadata).toHaveBeenLastCalledWith('hello');
    expect(await submit()).toStrictEqual({
      triggerType: 8,
      mime: 'text/plain',
      receiver: 'klv1holder',
    });
    expect(methods.getValues('metadata')).toBe('hello');
  });

  it('sends the name and text of an SFT in the transaction data only', async () => {
    await open(8, SFT, { mime: 'text/plain' });
    await type('name', 'Sub');
    await type('metadata', 'hello');

    expect(mockSetMetadata).toHaveBeenLastCalledWith(
      `${hex('Sub')}@${hex('hello')}`,
    );
    expect(await submit()).toStrictEqual({
      triggerType: 8,
      mime: 'text/plain',
    });
    expect(methods.getValues('metadata')).toBe('hello');
    expect(methods.getValues('name')).toBe('Sub');
  });

  it('leaves the fields of another trigger type alone', async () => {
    await open(10, NFT, {
      logo: 'https://logo.example/a.png',
      name: 'Sub',
      metadata: 'hello',
      mime: 'text/plain',
      receiver: 'klv1holder',
    });

    expect(await submit()).toStrictEqual({
      triggerType: 10,
      logo: 'https://logo.example/a.png',
      name: 'Sub',
      metadata: 'hello',
      mime: 'text/plain',
      receiver: 'klv1holder',
    });
  });
});
