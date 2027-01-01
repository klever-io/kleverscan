import Contract from '@/components/Contract';
import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import { pickFormKeys } from '../formKeys';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockHandleSubmit = jest.fn();
let mockQueue: {
  elementId: number;
  contractType: string;
  collection?: unknown;
}[] = [];

jest.mock('next/link', () => ({ __esModule: true, default: () => null }));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('clipboard-polyfill', () => ({ writeText: jest.fn() }));
jest.mock('react-toastify', () => ({
  toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() },
}));
jest.mock('@/components/Contract/FeeValue', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Copy', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Form/Metadata', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Form/SubmitButton', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Loader', () => ({ InlineLoader: () => null }));
jest.mock('@/components/Loader/styles', () => ({ Loader: () => null }));
jest.mock('@/components/Modals/ConfirmPayload', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Contract/utils', () => ({ contractsDescription: {} }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    txLoading: false,
    txHash: null,
    setTxHash: jest.fn(),
    handleSubmit: mockHandleSubmit,
    isMultisig: { current: false },
    broadcasting: { current: false },
    contractOptions: [],
    payload: null,
  }),
}));
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 1 }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: mockQueue,
    isMultiContract: false,
    isModal: true,
    metadata: '',
    setMetadata: jest.fn(),
    clearQuery: jest.fn(),
    setCollection: jest.fn(),
    setSelectedRoyaltiesFees: jest.fn(),
    setSelectedContractAndQuery: jest.fn(),
  }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/contracts', () => {
  const types = (count: number) =>
    Array.from({ length: count }, (_, value) => ({ label: `${value}`, value }));
  return { assetTriggerTypes: types(18), ITOTriggerTypes: types(10) };
});
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useIsFetching: () => 0,
}));
jest.mock('@/components/TransactionForms/KDASelect', () => ({
  KDASelect: () => null,
}));
// The two real forms, under the real Contract that hands them the link.
jest.mock('@/components/TransactionForms/CustomForms', () => {
  const { createElement } = jest.requireActual('react');
  const forms: Record<string, unknown> = {
    AssetTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/AssetTrigger',
    ).default,
    ITOTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/ITOTrigger',
    ).default,
  };
  return {
    RenderContract: ({ contractName, contractProps }: any) =>
      createElement(forms[contractName] as any, contractProps),
  };
});

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  jest.useFakeTimers();
  mockHandleSubmit.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};

const FT = { value: 'FT-AAAA', label: 'FT-AAAA', isFungible: true };

// Opens the form as a link does and sends it untouched.
const sendLink = async (
  contractType: string,
  collection: unknown,
  link: Record<string, unknown>,
) => {
  mockQueue = [{ elementId: 0, contractType, collection }];
  await act(async () => {
    root.render(
      <ThemeProvider theme={theme}>
        <Contract
          elementId={0}
          defaultValues={pickFormKeys(contractType, link)}
        />
      </ThemeProvider>,
    );
  });
  await settle();
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
  expect(mockHandleSubmit).toHaveBeenCalledTimes(1);
  return mockHandleSubmit.mock.calls[0][0];
};

describe('a link for one trigger type with keys of another', () => {
  it('sends an Asset Trigger burn without the keys of the other types', async () => {
    const sent = await sendLink('AssetTriggerContract', FT, {
      triggerType: 1,
      collection: 'FT-AAAA',
      amount: 5,
      receiver: 'klv1other',
      logo: 'https://logo.example/a.png',
      mime: 'text/plain',
      role: { address: 'klv1other', hasRoleMint: true },
    });

    expect(sent).toEqual({ triggerType: 1, collection: 'FT-AAAA', amount: 5 });
  });

  it('sends an ITO Trigger status change without the keys of the other types', async () => {
    const sent = await sendLink('ITOTriggerContract', FT, {
      triggerType: 1,
      collection: 'FT-AAAA',
      status: 2,
      receiverAddress: 'klv1other',
      maxAmount: 5,
      defaultLimitPerAddress: 7,
      whitelistStatus: 1,
    });

    expect(sent).toEqual({ triggerType: 1, collection: 'FT-AAAA', status: 2 });
  });
});
