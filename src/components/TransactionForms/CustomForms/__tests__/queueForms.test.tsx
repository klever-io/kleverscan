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
const mockStore: { instance: any; listeners: Set<() => void>; log: string[] } =
  { instance: null, listeners: new Set(), log: [] };
const mockMake = (pathname: string, query: Record<string, unknown>) => {
  const go = (url: any) =>
    new Promise(resolve =>
      setTimeout(() => {
        mockStore.log.push(JSON.stringify(url.query));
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

const mockMakeAssets = (balance: number) => [
  { assetId: 'KLV', value: 'KLV', label: 'KLV', isFungible: true, balance },
  {
    assetId: 'X-1234',
    value: 'X-1234',
    label: 'X-1234',
    isFungible: true,
    assetType: 'Fungible',
    balance,
  },
  {
    assetId: 'Z-9999',
    value: 'Z-9999',
    label: 'Z-9999',
    isFungible: true,
    balance,
  },
  {
    assetId: 'NFT-AB12',
    value: 'NFT-AB12',
    label: 'NFT-AB12',
    isNFT: true,
    isFungible: false,
    assetType: 'NonFungible',
    balance,
  },
];
const mockData = { assets: mockMakeAssets(10), loaded: true };
const mockEmpty: unknown[] = [];
const mockHandleSubmit = jest.fn();
const mockBroadcasting = { current: false };

jest.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQuery: ({ queryKey }: any) => ({
    data: ['assetsList', 'kAssetsList'].includes(queryKey[0])
      ? mockData.loaded
        ? mockData.assets
        : mockEmpty
      : undefined,
    refetch: jest.fn(),
    isFetching: false,
  }),
}));
// zIndex tells the dropdowns apart: 3 is the asset, 4 the asset id.
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: ({ collection, selectedValue, onChange, zIndex }: any) => {
    const { createElement } = jest.requireActual('react');
    if (zIndex === 4)
      return createElement('button', {
        type: 'button',
        'data-pick-id': selectedValue?.value ?? '',
        onClick: () => onChange({ label: '7', value: '7' }),
      });
    if (zIndex !== 3) return null;
    return createElement(
      'span',
      { 'data-asset': collection?.value ?? '' },
      mockData.assets.map((asset: any) =>
        createElement('button', {
          key: asset.value,
          type: 'button',
          'data-pick': asset.value,
          onClick: () => onChange(asset),
        }),
      ),
    );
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
    FreezeContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Freeze',
    ).default,
    TransferContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Transfer',
    ).default,
    AssetTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/AssetTrigger',
    ).default,
    ITOTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/ITOTrigger',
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
    broadcasting: mockBroadcasting,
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
  ITOTriggerTypes: [],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));

let context: ReturnType<typeof useMulticontract>;
let root: Root;
let host: HTMLDivElement;

// The queue as the create-transaction page renders it: every form mounted.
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
const render = async (content: React.ReactNode = <Page />) => {
  await act(async () => {
    root.render(
      <ThemeProvider theme={theme}>
        <MulticontractProvider>{content}</MulticontractProvider>
      </ThemeProvider>,
    );
  });
};
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
    });
  }
};

interface IOpen {
  // The wallet's assets arrive after the form is on screen.
  late?: boolean;
  pathname?: string;
  content?: React.ReactNode;
}

const open = async (
  query: Record<string, unknown>,
  { late, pathname = '/create-transaction', content }: IOpen = {},
) => {
  mockData.loaded = !late;
  mockStore.instance = mockMake(pathname, query);
  await render(content);
  await settle();
  if (late) {
    mockData.loaded = true;
    await render(content);
    await settle();
  }
};
const items = () => Array.from(host.querySelectorAll('[data-item]'));
const queued = () => context.queue.map(item => item.collection?.value);
const shown = () =>
  items().map(item =>
    item.querySelector('[data-asset]')?.getAttribute('data-asset'),
  );
const idInput = (index = 0) => items()[index].querySelector('[data-pick-id]');
const click = async (element: Element | null) => {
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
};
const pick = (index: number, asset: string) =>
  click(items()[index].querySelector(`[data-pick="${asset}"]`));
const type = async (index: number, name: string, value: string) => {
  const input = items()[index].querySelector(
    `input[name="${name}"]`,
  ) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
};
// What the form at that position hands to the payload builder.
const submitted = async (index = 0) => {
  mockHandleSubmit.mockClear();
  await act(async () => {
    items()
      [index].querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
  return mockHandleSubmit.mock.calls[0]?.[0];
};

beforeEach(() => {
  mockStore.log = [];
  mockStore.listeners.clear();
  mockData.assets = mockMakeAssets(10);
  mockData.loaded = true;
  mockHandleSubmit.mockClear();
  // A queue of several is only sent as a whole: this lets one form through.
  mockBroadcasting.current = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// A queue of two forms of one type, the second one selected.
const queueOfTwo = async (contract: string) => {
  await open({ contract });
  await act(async () => context.setIsMultiContract(true));
  await settle();
  await act(async () => context.addToQueue());
  await settle();
  expect(context.queue).toHaveLength(2);
  expect(context.selectedId).toBe(context.queue[1].elementId);
};
const button = (index: number, text: string) =>
  Array.from(items()[index].querySelectorAll('button')).find(
    item =>
      item.textContent === text || item.getAttribute('aria-label') === text,
  ) ?? null;
const linkDetails = () =>
  JSON.parse(mockStore.instance.query.contractDetails ?? '{}');

describe('a trigger type change in a queue form', () => {
  it('leaves an Asset Trigger form the asset its picker shows', async () => {
    await queueOfTwo('AssetTriggerContract');
    await type(0, 'triggerType', '3');
    await pick(0, 'KLV');
    await type(1, 'triggerType', '3');
    await pick(1, 'X-1234');

    await type(1, 'triggerType', '4');

    expect(shown()).toEqual(['KLV', 'X-1234']);
    expect(queued()).toEqual(['KLV', 'X-1234']);
    expect(await submitted(1)).toMatchObject({
      triggerType: 4,
      collection: 'X-1234',
    });
    expect(await submitted(0)).toMatchObject({
      triggerType: 3,
      collection: 'KLV',
    });
  });

  it('leaves an Asset Trigger form the asset id of an NFT as well', async () => {
    await queueOfTwo('AssetTriggerContract');
    await type(1, 'triggerType', '1');
    await pick(1, 'NFT-AB12');
    await click(idInput(1));
    expect((await submitted(1)).collectionAssetId).toBe('7');

    await type(1, 'triggerType', '2');

    expect(idInput(1)?.getAttribute('data-pick-id')).toBe('7');
    expect(await submitted(1)).toMatchObject({
      triggerType: 2,
      collection: 'NFT-AB12',
      collectionAssetId: '7',
    });
  });

  it('leaves an ITO Trigger form the asset its picker shows', async () => {
    await queueOfTwo('ITOTriggerContract');
    await type(0, 'triggerType', '1');
    await pick(0, 'KLV');
    await type(1, 'triggerType', '1');
    await pick(1, 'X-1234');

    await type(1, 'triggerType', '2');

    expect(shown()).toEqual(['KLV', 'X-1234']);
    expect(await submitted(1)).toMatchObject({
      triggerType: 2,
      collection: 'X-1234',
    });
    expect(await submitted(0)).toMatchObject({
      triggerType: 1,
      collection: 'KLV',
    });
  });

  it('still empties the other fields of the form', async () => {
    await queueOfTwo('AssetTriggerContract');
    await type(1, 'triggerType', '2');
    await pick(1, 'X-1234');
    await type(1, 'amount', '5');

    await type(1, 'triggerType', '3');

    const data = await submitted(1);
    expect(data.collection).toBe('X-1234');
    expect('amount' in data).toBe(false);
  });
});

describe('removing a list row', () => {
  // Update URIs with one row, in the form at that position.
  const withUriRow = async (index: number, asset: string) => {
    await type(index, 'triggerType', '11');
    await pick(index, asset);
    await click(button(index, 'Add URI'));
    expect(button(index, 'Remove URI 1')).not.toBeNull();
  };

  it('in a queue writes no link, so no other form takes its asset', async () => {
    await queueOfTwo('AssetTriggerContract');
    await withUriRow(0, 'X-1234');
    await type(1, 'triggerType', '3');
    await pick(1, 'KLV');
    const writes = mockStore.log.length;

    await click(button(0, 'Remove URI 1'));

    expect(button(0, 'Remove URI 1')).toBeNull();
    expect(queued()).toEqual(['X-1234', 'KLV']);
    expect(shown()).toEqual(['X-1234', 'KLV']);
    expect((await submitted(1)).collection).toBe('KLV');
    expect(mockStore.log).toHaveLength(writes);
  });

  it('in the visible form of a queue writes no link either', async () => {
    await queueOfTwo('AssetTriggerContract');
    await withUriRow(1, 'X-1234');
    const writes = mockStore.log.length;

    await click(button(1, 'Remove URI 1'));

    expect(button(1, 'Remove URI 1')).toBeNull();
    expect(mockStore.log).toHaveLength(writes);
  });

  // As in the picker's own test: the queue grows outside several contracts,
  // so only the form being hidden stops the write.
  it('in a hidden form writes no link', async () => {
    await open({ contract: 'AssetTriggerContract' });
    await withUriRow(0, 'X-1234');
    await act(async () => context.addToQueue());
    await settle();
    const writes = mockStore.log.length;

    await click(button(0, 'Remove URI 1'));

    expect(button(0, 'Remove URI 1')).toBeNull();
    expect(mockStore.log).toHaveLength(writes);
  });

  it('in a single form still writes the link, without the row', async () => {
    await open({ contract: 'AssetTriggerContract' });
    await withUriRow(0, 'X-1234');
    await type(0, 'uris[0].label', 'site');
    expect(linkDetails().uris).toBeUndefined();
    const writes = mockStore.log.length;

    await click(button(0, 'Remove URI 1'));

    expect(mockStore.log.length).toBeGreaterThan(writes);
    expect(linkDetails().uris).toEqual([]);
    expect(linkDetails().collection).toBe('X-1234');
    expect(queued()).toEqual(['X-1234']);
  });
});
