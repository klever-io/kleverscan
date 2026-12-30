import ModalContract, {
  IModalContract,
} from '@/components/Contract/ModalContract';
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
jest.mock('@/utils/contracts', () => ({ assetTriggerTypes: [] }));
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
const Capture: React.FC = () => {
  context = useMulticontract();
  return null;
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
const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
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
const linkOf = (contract: string, details: Record<string, unknown>) => ({
  contract,
  contractDetails: JSON.stringify(details),
});
const navigate = async (query: Record<string, unknown>) => {
  await act(async () => {
    mockStore.instance = mockMake(mockStore.instance.pathname, query);
    mockStore.listeners.forEach(listener => listener());
  });
  await settle();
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

const twoTransfers = async () => {
  await open({ contract: 'TransferContract' });
  await act(async () => context.setIsMultiContract(true));
  await settle();
  await pick(0, 'KLV');
  await act(async () => context.addToQueue());
  await settle();
  await pick(1, 'X-1234');
  expect(context.selectedId).toBe(context.queue[1].elementId);
  expect(queued()).toEqual(['KLV', 'X-1234']);
};

beforeEach(() => {
  jest.useFakeTimers();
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
  jest.useRealTimers();
});

describe('two queue forms with different assets', () => {
  it('each keeps its asset when the asset list comes back as a new array', async () => {
    await twoTransfers();

    mockData.assets = mockMakeAssets(9);
    await render();
    await settle();

    expect(queued()).toEqual(['KLV', 'X-1234']);
    expect(shown()).toEqual(['KLV', 'X-1234']);
    expect((await submitted(0)).collection).toBe('KLV');
    expect((await submitted(1)).collection).toBe('X-1234');
  });

  it('a pick lands in the item of the form it was made in', async () => {
    await twoTransfers();

    await pick(1, 'Z-9999');
    expect(queued()).toEqual(['KLV', 'Z-9999']);

    // Form 0 is the hidden one here.
    await pick(0, 'X-1234');
    expect(queued()).toEqual(['X-1234', 'Z-9999']);
    expect(shown()).toEqual(['X-1234', 'Z-9999']);
    expect((await submitted(0)).collection).toBe('X-1234');
    expect((await submitted(1)).collection).toBe('Z-9999');
  });

  it('only the visible form takes the asset of a link', async () => {
    await twoTransfers();

    await navigate(linkOf('TransferContract', { collection: 'Z-9999' }));

    expect(queued()).toEqual(['KLV', 'Z-9999']);
    expect(shown()).toEqual(['KLV', 'Z-9999']);
    expect((await submitted(0)).collection).toBe('KLV');
    expect((await submitted(1)).collection).toBe('Z-9999');
  });

  // The UI adds a second item only in multi mode, which writes no link at
  // all: here the queue grows outside it, so only the guard stops the write.
  it('a hidden form does not write the URL', async () => {
    await open({ contract: 'TransferContract' });
    await pick(0, 'KLV');
    await act(async () => context.addToQueue());
    await settle();
    const writes = mockStore.log.length;
    expect(writes).toBeGreaterThan(0);

    await pick(0, 'X-1234');

    expect(queued()[0]).toBe('X-1234');
    expect(mockStore.log).toHaveLength(writes);
  });
});

describe('a single form', () => {
  it('holds a pick in its item, its picker, its form and the link', async () => {
    await open({ contract: 'TransferContract' });

    await pick(0, 'X-1234');

    expect(queued()).toEqual(['X-1234']);
    expect(shown()).toEqual(['X-1234']);
    expect(JSON.parse(mockStore.instance.query.contractDetails)).toEqual({
      collection: 'X-1234',
    });
    expect((await submitted()).collection).toBe('X-1234');
  });
});

describe('an asset id the form shows no input for', () => {
  it.each([
    [
      'a Pause trigger on an NFT collection',
      'AssetTriggerContract',
      { triggerType: 3, collection: 'NFT-AB12', collectionAssetId: '7' },
      true,
    ],
    [
      'a Burn trigger on a fungible asset',
      'AssetTriggerContract',
      { triggerType: 1, collection: 'X-1234', collectionAssetId: '7' },
      true,
    ],
    [
      'a Transfer of a fungible asset',
      'TransferContract',
      { collection: 'KLV', collectionAssetId: '5' },
      true,
    ],
    [
      'a Transfer of a fungible asset, assets already loaded',
      'TransferContract',
      { collection: 'KLV', collectionAssetId: '5' },
      false,
    ],
  ])('is not sent by %s', async (_label, contract, details, late) => {
    await open(linkOf(contract, details), { late });

    expect(shown()).toEqual([details.collection]);
    expect(idInput()).toBeNull();
    const data = await submitted();
    expect(data.collection).toBe(details.collection);
    expect(data.collectionAssetId || '').toBe('');
    expect(context.queue[0].collectionAssetId || '').toBe('');
  });

  it('is not sent for a link asset the loaded list does not hold', async () => {
    await open(
      linkOf('TransferContract', {
        collection: 'NOPE-0000',
        collectionAssetId: '7',
      }),
    );

    expect(shown()).toEqual(['']);
    expect(idInput()).toBeNull();
    // An asset the list does not hold is refused as a whole now.
    expect(await submitted()).toBeUndefined();
  });

  it('goes when a link switches the form from an NFT to a fungible asset', async () => {
    const nft = { collection: 'NFT-AB12', collectionAssetId: '7' };
    await open(linkOf('TransferContract', nft));
    expect((await submitted()).collectionAssetId).toBe('7');

    await navigate(linkOf('TransferContract', { collection: 'KLV' }));

    expect(shown()).toEqual(['KLV']);
    const data = await submitted();
    expect(data.collection).toBe('KLV');
    expect(data.collectionAssetId || '').toBe('');
    expect(context.queue[0].collectionAssetId || '').toBe('');
  });

  it('goes from the item on a switch to a trigger type without one', async () => {
    const burn = { triggerType: 1, collection: 'NFT-AB12' };
    await open(
      linkOf('AssetTriggerContract', { ...burn, collectionAssetId: '7' }),
      { late: true },
    );
    expect(idInput()).not.toBeNull();
    expect(String(context.queue[0].collectionAssetId)).toBe('7');

    await type(0, 'triggerType', '3');

    expect(idInput()).toBeNull();
    expect(context.queue[0].collectionAssetId || '').toBe('');
  });
});

describe('an asset id the form shows its input for', () => {
  it.each([
    ['assets already loaded', false],
    ['assets that load later', true],
  ])('is sent by an NFT Transfer of a link, %s', async (_label, late) => {
    await open(
      linkOf('TransferContract', {
        collection: 'NFT-AB12',
        collectionAssetId: '7',
      }),
      { late },
    );

    expect(idInput()).not.toBeNull();
    const data = await submitted();
    expect(data.collection).toBe('NFT-AB12');
    expect(data.collectionAssetId).toBe('7');
  });

  // A trigger form resets itself on mount: here only the link brings the id.
  it('is sent by a Burn trigger on an NFT of a link', async () => {
    await open(
      linkOf('AssetTriggerContract', {
        triggerType: 1,
        collection: 'NFT-AB12',
        collectionAssetId: '7',
      }),
      { late: true },
    );

    expect(idInput()).not.toBeNull();
    const data = await submitted();
    expect(data.collection).toBe('NFT-AB12');
    expect(data.collectionAssetId).toBe('7');
  });

  it('is taken from a link the open page navigates to', async () => {
    await open({ contract: 'TransferContract' });

    await navigate(
      linkOf('TransferContract', {
        collection: 'NFT-AB12',
        collectionAssetId: '7',
      }),
    );

    expect(idInput()).not.toBeNull();
    const data = await submitted();
    expect(data.collection).toBe('NFT-AB12');
    expect(data.collectionAssetId).toBe('7');
  });

  it('is sent when the user picks the collection and the id', async () => {
    await open({ contract: 'TransferContract' });

    await pick(0, 'NFT-AB12');
    await click(idInput());

    const data = await submitted();
    expect(data.collection).toBe('NFT-AB12');
    expect(data.collectionAssetId).toBe('7');
  });

  // No link to read it back from: the id must outlive the wait for the list.
  it('is kept from the defaults of a popup while the assets still load', async () => {
    const modal: IModalContract = {
      title: 'Transfer',
      contractType: 'TransferContract',
      defaultValues: { collection: 'NFT-AB12', collectionAssetId: '7' },
    };
    await open(
      { account: 'klv1abc' },
      { pathname: '/account/[account]', content: <Capture /> },
    );
    mockData.loaded = false;
    await render(<ModalContract {...modal} />);
    await settle();
    expect(shown()).toEqual(['']);
    mockData.loaded = true;
    await render(<ModalContract {...modal} />);
    await settle();

    expect(idInput()).not.toBeNull();
    const data = await submitted();
    expect(data.collection).toBe('NFT-AB12');
    expect(data.collectionAssetId).toBe('7');
  });
});

describe('a popup opened again with the same button', () => {
  const FREEZE_KLV: IModalContract = {
    title: 'Freeze',
    contractType: 'FreezeContract',
    defaultValues: { collection: 'KLV' },
  };
  const popup = (
    <>
      <Capture />
      <ModalContract {...FREEZE_KLV} />
    </>
  );
  const closed = <Capture />;

  it('shows the asset its form holds', async () => {
    await open(
      { account: 'klv1abc' },
      { pathname: '/account/[account]', content: closed },
    );
    await render(popup);
    await settle();
    expect(shown()).toEqual(['KLV']);
    expect(queued()).toEqual(['KLV']);

    await render(closed);
    await settle();
    await render(popup);
    await settle();

    expect(shown()).toEqual(['KLV']);
    expect(queued()).toEqual(['KLV']);
    expect((await submitted()).collection).toBe('KLV');
  });
});
