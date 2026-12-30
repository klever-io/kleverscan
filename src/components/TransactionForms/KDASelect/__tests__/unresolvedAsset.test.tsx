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
// owned: the assets the wallet owns, when that list differs from its account.
const mockData = {
  assets: mockMakeAssets(10) as unknown[],
  owned: null as unknown[] | null,
  loaded: true,
  ownedLoaded: true,
  // A refetch of a list that is there: its fetch runs, its data stays.
  fetching: false,
  ownedFetching: false,
};
const mockEmpty: unknown[] = [];
const mockHandleSubmit = jest.fn();
const mockBroadcasting = { current: false };

// A list that is not there yet is a fetch in flight.
jest.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQuery: ({ queryKey }: any) => {
    const isList = ['assetsList', 'kAssetsList'].includes(queryKey[0]);
    const isOwned = queryKey[0] === 'kAssetsList';
    const loaded = mockData.loaded && (!isOwned || mockData.ownedLoaded);
    const list = isOwned
      ? (mockData.owned ?? mockData.assets)
      : mockData.assets;
    const fetching = isOwned ? mockData.ownedFetching : mockData.fetching;
    return {
      data: isList ? (loaded ? list : mockEmpty) : undefined,
      refetch: jest.fn(),
      isFetching: isList && (!loaded || fetching),
    };
  },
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
    UnfreezeContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Unfreeze',
    ).default,
    SellContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Sell',
    ).default,
    DepositContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Deposit',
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
jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => value,
}));
jest.mock('@/services/requests/asset', () => ({ getAsset: jest.fn() }));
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

const NOT_LOADED = 'This asset is not loaded yet';
const NOT_LISTED = 'This asset is not in the list';
const REQUIRED = 'This field is required';
const page = () => host.textContent || '';
// The form of a link on screen, the asset list empty or as given.
const openOn = async (
  query: Record<string, unknown>,
  assets: unknown[] | null,
) => {
  mockData.loaded = assets !== null;
  if (assets) mockData.assets = assets;
  mockStore.instance = mockMake('/create-transaction', query);
  await render();
  await settle();
};
const listArrives = async (content?: React.ReactNode) => {
  mockData.loaded = true;
  await render(content);
  await settle();
};

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.log = [];
  mockStore.listeners.clear();
  mockData.assets = mockMakeAssets(10);
  mockData.owned = null;
  mockData.loaded = true;
  mockData.ownedLoaded = true;
  mockData.fetching = false;
  mockData.ownedFetching = false;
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

const NFT = { collection: 'NFT-AB12', collectionAssetId: '7' };
const SELL = { currencyId: 'KLV', price: 1, endTime: '2030-01-01T00:00' };

describe('an asset of a link while the asset list is empty', () => {
  it.each([
    ['a Transfer', 'TransferContract', NFT],
    ['a Freeze', 'FreezeContract', NFT],
    ['an Unfreeze', 'UnfreezeContract', NFT],
    ['a Sell', 'SellContract', { ...SELL, ...NFT }],
    ['a Deposit', 'DepositContract', { depositType: 0, ...NFT }],
    ['a Mint trigger', 'AssetTriggerContract', { triggerType: 0, ...NFT }],
    ['a Burn trigger', 'AssetTriggerContract', { triggerType: 1, ...NFT }],
    ['a Wipe trigger', 'AssetTriggerContract', { triggerType: 2, ...NFT }],
    [
      'an Update Metadata trigger',
      'AssetTriggerContract',
      { triggerType: 8, ...NFT },
    ],
  ])(
    'is not sent by %s, and is sent once the list brings it',
    async (_label, contract, details) => {
      await openOn(linkOf(contract, details), null);

      expect(shown()).toEqual(['']);
      expect(await submitted()).toBeUndefined();
      expect(page()).toContain(NOT_LOADED);
      expect(page()).not.toContain(REQUIRED);

      await listArrives();

      expect(shown()).toEqual([details.collection]);
      expect(page()).not.toContain(NOT_LOADED);
      expect((await submitted()).collection).toBe(details.collection);
    },
  );

  it('keeps the id of an NFT Transfer for the send after the list', async () => {
    await openOn(linkOf('TransferContract', NFT), null);
    expect(await submitted()).toBeUndefined();

    await listArrives();

    expect(idInput()).not.toBeNull();
    expect(await submitted()).toMatchObject(NFT);
  });

  it('is not sent with KLV and an asset id either', async () => {
    await openOn(
      linkOf('TransferContract', { collection: 'KLV', collectionAssetId: '5' }),
      null,
    );

    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LOADED);
  });

  // A wallet without assets has no KLV in its list.
  it('is sent when it is KLV alone', async () => {
    await openOn(linkOf('TransferContract', { collection: 'KLV' }), null);

    expect(shown()).toEqual(['']);
    expect((await submitted()).collection).toBe('KLV');
    expect(page()).not.toContain(NOT_LOADED);
  });
});

describe('an asset the loaded list does not hold', () => {
  const NOPE = { collection: 'NOPE-0000', collectionAssetId: '7' };

  it('is not sent by a Transfer of a link opened on that list', async () => {
    await openOn(linkOf('TransferContract', NOPE), mockMakeAssets(10));

    expect(shown()).toEqual(['']);
    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LISTED);
    expect(page()).not.toContain(REQUIRED);
  });

  it('leaves a Transfer of a link with the one message of an empty picker when the list comes late', async () => {
    await openOn(linkOf('TransferContract', NOPE), null);
    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LOADED);

    await listArrives();

    expect(page()).toContain(REQUIRED);
    expect(page()).not.toContain(NOT_LOADED);
    expect(page()).not.toContain(NOT_LISTED);
    expect(await submitted()).toBeUndefined();
  });

  it('is refused with the message of a loaded list when that list is empty', async () => {
    await openOn(linkOf('TransferContract', NFT), []);

    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LISTED);
    expect(page()).not.toContain(NOT_LOADED);
  });

  // The message follows the list the form reads, not the other one.
  it('is refused as not in the list while only the other list still loads', async () => {
    mockData.ownedLoaded = false;
    await openOn(linkOf('TransferContract', NFT), []);

    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LISTED);
  });

  it('is refused as not loaded yet by a Wipe while its own list still loads', async () => {
    mockData.ownedLoaded = false;
    await openOn(
      linkOf('AssetTriggerContract', { triggerType: 2, ...NFT }),
      mockMakeAssets(10),
    );

    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LOADED);
  });

  it('is not sent by a popup whose preset carries an id', async () => {
    const modal: IModalContract = {
      title: 'Transfer',
      contractType: 'TransferContract',
      defaultValues: { collection: 'NOPE-0000/7' },
    };
    await open(
      { account: 'klv1abc' },
      { pathname: '/account/[account]', content: <Capture /> },
    );
    await render(<ModalContract {...modal} />);
    await settle();

    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LISTED);
  });
});

describe('an asset refused while its list is fetched again', () => {
  // The list in use keeps its identity: only its fetch ends.
  it.each([
    ['a Transfer', 'TransferContract', {}, 'fetching' as const],
    [
      'a Wipe trigger',
      'AssetTriggerContract',
      { triggerType: 2 },
      'ownedFetching' as const,
    ],
  ])(
    'is told to be not in the list once the refetch of %s ends on the same list',
    async (_label, contract, more, flag) => {
      const details = {
        ...more,
        collection: 'NOPE-0000',
        collectionAssetId: '7',
      };
      mockData[flag] = true;
      await openOn(linkOf(contract, details), mockMakeAssets(10));
      expect(await submitted()).toBeUndefined();
      expect(page()).toContain(NOT_LOADED);

      mockData[flag] = false;
      await render();
      await settle();

      expect(page()).toContain(NOT_LISTED);
      expect(page()).not.toContain(NOT_LOADED);
    },
  );
});

describe('the asset of a popup while the assets still load', () => {
  const popup = async (collection: string) => {
    const modal: IModalContract = {
      title: 'Transfer',
      contractType: 'TransferContract',
      defaultValues: { collection },
    };
    await open(
      { account: 'klv1abc' },
      { pathname: '/account/[account]', content: <Capture /> },
    );
    mockData.loaded = false;
    await render(<ModalContract {...modal} />);
    await settle();
    return modal;
  };

  it('is sent without an id, before the list and after it, without a pick', async () => {
    const modal = await popup('NFT-AB12');

    expect((await submitted()).collection).toBe('NFT-AB12');
    expect(page()).not.toContain(NOT_LOADED);

    await listArrives(<ModalContract {...modal} />);

    expect((await submitted()).collection).toBe('NFT-AB12');
  });

  it('is refused with an id', async () => {
    await popup('NFT-AB12/7');

    expect(await submitted()).toBeUndefined();
    expect(page()).toContain(NOT_LOADED);
  });
});

// The lists miss assets a sender may use: one of another owner or sender,
// and any asset past the first 100 of an account.
describe('an asset without an id that the list has not confirmed', () => {
  const OWNED = {
    assetId: 'OWN-1111',
    value: 'OWN-1111',
    label: 'OWN-1111',
    isFungible: true,
    assetType: 'Fungible',
  };
  const MINT = { triggerType: 0, collection: 'X-1234', receiver: 'klv1one' };

  it.each([
    ['a Freeze', 'FreezeContract', { collection: 'X-1234' }],
    ['an Unfreeze', 'UnfreezeContract', { collection: 'X-1234' }],
    ['a Deposit', 'DepositContract', { depositType: 0, collection: 'X-1234' }],
    ['a Mint trigger', 'AssetTriggerContract', MINT],
    ['an NFT Transfer', 'TransferContract', { collection: 'NFT-AB12' }],
  ])(
    'is sent by %s of a link while the list still loads',
    async (_label, contract, details) => {
      await openOn(linkOf(contract, details), null);

      expect((await submitted()).collection).toBe(details.collection);
      expect(page()).not.toContain(NOT_LOADED);
    },
  );

  it.each([
    ['is empty', [] as unknown[]],
    ['does not hold it', [OWNED]],
  ])(
    'is sent by a Mint of a link when the list of owned assets %s',
    async (_label, owned) => {
      mockData.owned = owned;
      await openOn(linkOf('AssetTriggerContract', MINT), mockMakeAssets(10));

      expect((await submitted()).collection).toBe('X-1234');
      expect(page()).not.toContain(NOT_LOADED);
      expect(page()).not.toContain(NOT_LISTED);
    },
  );

  it('is sent by the Unfreeze popup of a bucket', async () => {
    const modal: IModalContract = {
      title: 'Unfreeze',
      contractType: 'UnfreezeContract',
      defaultValues: { collection: 'FAR-0000', bucketId: 'b1' },
    };
    await open(
      { account: 'klv1abc' },
      { pathname: '/account/[account]', content: <Capture /> },
    );
    await render(<ModalContract {...modal} />);
    await settle();

    expect((await submitted()).collection).toBe('FAR-0000');
    expect(page()).not.toContain(NOT_LISTED);
  });
});

describe('an asset the user picks', () => {
  it('is sent at once, without a message', async () => {
    await openOn({ contract: 'TransferContract' }, mockMakeAssets(10));

    await pick(0, 'NFT-AB12');

    expect(page()).not.toContain(NOT_LISTED);
    expect((await submitted()).collection).toBe('NFT-AB12');
    expect(page()).not.toContain(NOT_LISTED);
  });
});

describe('a form whose asset is optional', () => {
  it.each([
    ['an Unfreeze', 'UnfreezeContract', { bucketId: 'b1' }],
    ['a Sell', 'SellContract', SELL],
  ])(
    'is sent by %s without one, the list empty',
    async (_label, contract, details) => {
      await openOn(linkOf(contract, details), null);

      expect(await submitted()).toBeDefined();
      expect(page()).not.toContain(NOT_LOADED);
    },
  );

  // The link effect empties the picker: the form goes without that asset.
  it('is sent by an Unfreeze without the link asset a late list does not bring', async () => {
    await openOn(linkOf('UnfreezeContract', { collection: 'NOPE-0000' }), null);
    expect((await submitted()).collection).toBe('NOPE-0000');

    await listArrives();

    expect(page()).not.toContain(NOT_LISTED);
    expect((await submitted()).collection || '').toBe('');
  });
});
