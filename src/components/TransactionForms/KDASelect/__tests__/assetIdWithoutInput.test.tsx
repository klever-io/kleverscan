import {
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import theme from '@/styles/theme';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// A router as Next hands it out: a new instance after every navigation, and
// a navigation that lands a tick later.
const mockStore: { instance: any; listeners: Set<() => void> } = {
  instance: null,
  listeners: new Set(),
};
const mockMake = (pathname: string, query: Record<string, unknown>) => {
  const go = (url: any) =>
    new Promise(resolve =>
      setTimeout(() => {
        mockStore.instance = mockMake(pathname, url.query);
        mockStore.listeners.forEach(listener => listener());
        resolve(true);
      }, 0),
    );
  return { pathname, isReady: true, query: { ...query }, push: go };
};
jest.mock('next/router', () => ({
  useRouter: () => {
    const { useSyncExternalStore } = jest.requireActual('react');
    return useSyncExternalStore(
      (listener: () => void) => {
        mockStore.listeners.add(listener);
        return () => mockStore.listeners.delete(listener);
      },
      () => mockStore.instance,
    );
  },
}));
// As the real one: the new query is readable at once, then the URL follows.
jest.mock('@/utils', () => ({
  setQueryAndRouter: (query: any, router: any) => {
    router.query = { ...query };
    router.push({ pathname: router.pathname, query: router.query });
  },
}));

const mockAssets = [
  { assetId: 'KLV', value: 'KLV', label: 'KLV', isFungible: true, balance: 10 },
  {
    assetId: 'NFT-AB12',
    value: 'NFT-AB12',
    label: 'NFT-AB12',
    isNFT: true,
    isFungible: false,
    assetType: 'NonFungible',
    balance: 10,
  },
];
// Not loaded: a first load that failed, or a wallet that owns nothing.
const mockData = { loaded: false };
const mockEmpty: unknown[] = [];
const mockHandleSubmit = jest.fn();

jest.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQuery: ({ queryKey }: any) => ({
    data: ['assetsList', 'kAssetsList'].includes(queryKey[0])
      ? mockData.loaded
        ? mockAssets
        : mockEmpty
      : undefined,
    refetch: jest.fn(),
    // A list that is not there yet is a fetch in flight.
    isFetching:
      ['assetsList', 'kAssetsList'].includes(queryKey[0]) && !mockData.loaded,
  }),
}));
// zIndex tells the dropdowns apart: 3 is the asset, 4 the asset id.
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: ({ collection, selectedValue, zIndex }: any) => {
    const { createElement } = jest.requireActual('react');
    if (zIndex === 4)
      return createElement('span', {
        'data-pick-id': selectedValue?.value ?? '',
      });
    if (zIndex !== 3) return null;
    return createElement('span', { 'data-asset': collection?.value ?? '' });
  },
}));
jest.mock('@/components/TransactionForms/FormInput', () => {
  const { createElement } = jest.requireActual('react');
  const { useFormContext } = jest.requireActual('react-hook-form');
  return {
    __esModule: true,
    default: function MockComponent({ name, type }: any) {
      const { register } = useFormContext();
      if (!name) return null;
      return createElement('input', {
        ...register(name, {
          valueAsNumber: type === 'number' || type === 'dropdown',
        }),
      });
    },
    cleanEmptyValues: (values: unknown) => values,
  };
});
jest.mock('@/components/TransactionForms/CustomForms', () => {
  const { createElement } = jest.requireActual('react');
  const forms: Record<string, unknown> = {
    TransferContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Transfer',
    ).default,
    AssetTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/AssetTrigger',
    ).default,
    WithdrawContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Withdraw',
    ).default,
  };
  return {
    RenderContract: ({ contractName, contractProps }: any) =>
      forms[contractName]
        ? createElement(forms[contractName] as any, contractProps)
        : null,
  };
});
jest.mock(
  '@/components/TransactionForms/CustomForms/CreateAsset/RoyaltiesSection',
  () => ({ RoyaltiesSection: () => null }),
);
jest.mock(
  '@/components/TransactionForms/CustomForms/CreateAsset/StakingSection',
  () => ({ StakingSection: () => null }),
);
jest.mock(
  '@/components/TransactionForms/CustomForms/CreateAsset/URIsSection',
  () => ({ URIsSection: () => null }),
);
jest.mock('@/views/create-transaction', () => ({
  QueueItemContainer: ({ children }: any) => {
    const { createElement } = jest.requireActual('react');
    return createElement('div', { 'data-item': '' }, children);
  },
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
    getAssets: jest.fn(),
    getKAssets: jest.fn(),
    senderAccount: '',
  }),
}));
jest.mock('next/link', () => ({ __esModule: true, default: () => null }));
jest.mock('clipboard-polyfill', () => ({ writeText: jest.fn() }), {
  virtual: true,
});
jest.mock('react-toastify', () => ({
  toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() },
}));
jest.mock('@/components/Contract/FeeValue', () => ({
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
jest.mock('@/components/Form/AdvancedOptions', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Modals/Warning', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Modals/ConfirmPayload', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Loader', () => ({ InlineLoader: () => null }));
jest.mock('@/components/Loader/styles', () => ({ Loader: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/create-transaction', () => ({ warningMessage: '' }));
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ setOpenModal: jest.fn() }),
}));
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 1, bandwidthFeeMultiplier: 1 }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/mobile', () => ({
  useMobile: () => ({ isTablet: false }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: 'klv1wallet' }),
}));
jest.mock('@/services/requests/pool', () => ({
  getParsedAssetPool: jest.fn(),
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(async () => []),
}));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
}));
jest.mock('@/utils/contracts', () => ({
  assetTriggerTypes: [],
  withdrawTypes: [],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));

let context: ReturnType<typeof useMulticontract>;
let root: Root;
let host: HTMLDivElement;

const Page: React.FC = () => {
  context = useMulticontract();
  const { QueueItemContainer } = jest.requireMock('@/views/create-transaction');
  return (
    <>
      {context.queue.map(item => (
        <QueueItemContainer key={item.elementId}>{item.ref}</QueueItemContainer>
      ))}
    </>
  );
};

const render = async () => {
  await act(async () => {
    root.render(
      <ThemeProvider theme={theme}>
        <MulticontractProvider>
          <Page />
        </MulticontractProvider>
      </ThemeProvider>,
    );
  });
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};
// A link opened while the asset list is still empty.
const openLink = async (contract: string, details: Record<string, unknown>) => {
  mockStore.instance = mockMake('/create-transaction', {
    contract,
    contractDetails: JSON.stringify(details),
  });
  await render();
};
const assetsArrive = async () => {
  mockData.loaded = true;
  await render();
};

const shownAsset = () =>
  host.querySelector('[data-asset]')?.getAttribute('data-asset');
const idInput = () => host.querySelector('[data-pick-id]');
// What the form hands to the payload builder.
const submitted = async () => {
  mockHandleSubmit.mockClear();
  await act(async () => {
    host
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  return mockHandleSubmit.mock.calls[0]?.[0];
};

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.listeners.clear();
  mockData.loaded = false;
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

const NFT_ID = { collection: 'NFT-AB12', collectionAssetId: '7' };

describe('an asset id of a link, while the asset list is empty', () => {
  it.each([
    ['a Withdraw', 'WithdrawContract', { withdrawType: 0, ...NFT_ID }],
    ['a Pause trigger', 'AssetTriggerContract', { triggerType: 3, ...NFT_ID }],
  ])(
    'is not sent by %s: its type shows no Asset ID input',
    async (_label, contract, details) => {
      await openLink(contract, details);

      expect(shownAsset()).toBe('');
      expect(idInput()).toBeNull();
      const data = await submitted();
      expect(data.collection).toBe('NFT-AB12');
      expect(data.collectionAssetId || '').toBe('');
      expect(context.queue[0].collectionAssetId || '').toBe('');

      await assetsArrive();

      expect(shownAsset()).toBe('NFT-AB12');
      expect(idInput()).toBeNull();
      expect((await submitted()).collectionAssetId || '').toBe('');
    },
  );

  // Here the asset decides: an NFT shows the input, so its id has to wait.
  it.each([
    ['an NFT Transfer', 'TransferContract', NFT_ID],
    ['a Burn trigger', 'AssetTriggerContract', { triggerType: 1, ...NFT_ID }],
  ])(
    'is kept by %s, unsent, until the list tells the kind of asset',
    async (_label, contract, details) => {
      await openLink(contract, details);

      expect(idInput()).toBeNull();
      // The picker has not resolved the asset: nothing reaches the send step.
      expect(await submitted()).toBeUndefined();
      expect(host.textContent).toContain('This asset is not loaded yet');

      await assetsArrive();

      expect(idInput()).not.toBeNull();
      const data = await submitted();
      expect(data.collection).toBe('NFT-AB12');
      expect(data.collectionAssetId).toBe('7');
    },
  );
});
