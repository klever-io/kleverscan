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
    assetId: 'X-1234',
    value: 'X-1234',
    label: 'X-1234',
    isFungible: true,
    assetType: 'Fungible',
    balance: 10,
  },
  {
    assetId: 'Z-9999',
    value: 'Z-9999',
    label: 'Z-9999',
    isFungible: true,
    balance: 10,
  },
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
const mockHandleSubmit = jest.fn();
const mockBroadcasting = { current: false };

jest.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQuery: ({ queryKey }: any) => ({
    data: ['assetsList', 'kAssetsList'].includes(queryKey[0])
      ? mockAssets
      : undefined,
    refetch: jest.fn(),
    isFetching: false,
  }),
}));
// zIndex tells the dropdowns apart: 3 is the asset.
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: ({ collection, onChange, zIndex }: any) => {
    const { createElement } = jest.requireActual('react');
    if (zIndex !== 3) return null;
    return createElement(
      'span',
      { 'data-asset': collection?.value ?? '' },
      mockAssets.map((asset: any) =>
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
// The real input, but a plain one where the real one renders a dropdown.
jest.mock('@/components/TransactionForms/FormInput', () => {
  const { createElement } = jest.requireActual('react');
  const { useFormContext } = jest.requireActual('react-hook-form');
  const actual = jest.requireActual('@/components/TransactionForms/FormInput');
  const StandIn = ({ name }: any) => {
    const { register } = useFormContext();
    return createElement('input', {
      ...register(name, { valueAsNumber: true }),
    });
  };
  return {
    ...actual,
    __esModule: true,
    default: (props: any) =>
      props.type === 'dropdown' && props.name
        ? createElement(StandIn, props)
        : createElement(actual.default, props),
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
    getAssets: jest.fn(async () => []),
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
jest.mock('@/utils/create-transaction/fees-calculation.ts', () => ({
  calculateTransferFixedFee: () => 0,
  calculateTransterPercentageFee: () => 0,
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

const Capture: React.FC = () => {
  context = useMulticontract();
  return null;
};

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};
const open = async (query: Record<string, unknown>) => {
  mockStore.instance = mockMake('/create-transaction', query);
  await act(async () => {
    root.render(
      <ThemeProvider theme={theme}>
        <MulticontractProvider>
          <Page />
        </MulticontractProvider>
      </ThemeProvider>,
    );
  });
  await settle();
};
const run = async (action: () => void) => {
  await act(async () => action());
  await settle();
};

const items = () => Array.from(host.querySelectorAll('[data-item]'));
const ids = () => context.queue.map(item => item.elementId);
const types = () => context.queue.map(item => item.contractType);
const assets = () => context.queue.map(item => item.collection?.value);
const notes = () => context.queue.map(item => item.metadata);
const click = (element: Element | null) =>
  run(() => (element as HTMLElement).click());
const pick = (index: number, asset: string) =>
  click(items()[index].querySelector(`[data-pick="${asset}"]`));
const write = (
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) => {
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(element),
    'value',
  )?.set;
  return run(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const type = (index: number, name: string, value: string) =>
  write(
    items()[index].querySelector(`input[name="${name}"]`) as HTMLInputElement,
    value,
  );
// The metadata field of the form at that position, as the user fills it in.
const note = async (index: number, text: string) => {
  const item = items()[index];
  if (!item.querySelector('textarea'))
    await click(item.querySelector('button[aria-expanded]'));
  await write(item.querySelector('textarea') as HTMLTextAreaElement, text);
};
// What the form at that position hands to the payload builder.
const handed = async (index: number) => {
  mockHandleSubmit.mockClear();
  await run(() => {
    items()
      [index].querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  const [data, metadata, contractType, elementId] =
    mockHandleSubmit.mock.calls[0] ?? [];
  return { data, metadata, contractType, elementId };
};

const stop = { stopPropagation: () => undefined };
const multi = () => run(() => context.setIsMultiContract(true));
const select = (id: number) => run(() => context.editContract(id));
const remove = (id: number) => run(() => context.removeContractQueue(id, stop));
const retype = (contractType: string) =>
  run(() => context.setSelectedContractType(contractType));
const add = async (contractType: string) => {
  await run(() => context.addToQueue());
  await retype(contractType);
};
// A Transfer at the end of the queue, filled in far enough to tell it apart.
const addTransfer = async (asset: string, amount: string, receiver: string) => {
  await add('TransferContract');
  const index = context.queue.length - 1;
  await pick(index, asset);
  await type(index, 'amount', amount);
  await type(index, 'receiver', receiver);
};

const TRIGGER_LINK = {
  contract: 'AssetTriggerContract',
  contractDetails: JSON.stringify({ triggerType: 3, collection: 'NFT-AB12' }),
};
// Transfer, Asset Trigger, Transfer, Transfer: the last one is selected.
const triggerInTheMiddle = async () => {
  await open({ contract: 'TransferContract' });
  await multi();
  await pick(0, 'KLV');
  await add('AssetTriggerContract');
  await add('TransferContract');
  await pick(2, 'X-1234');
  await add('TransferContract');
  await pick(3, 'Z-9999');
  expect(ids()).toEqual([0, 1, 2, 3]);
  expect(context.selectedId).toBe(3);
};

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.listeners.clear();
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

describe('an Asset Trigger of a link, two Transfers added, the trigger removed', () => {
  beforeEach(async () => {
    await open(TRIGGER_LINK);
    await multi();
    await addTransfer('KLV', '1', 'klv1one');
    await note(1, 'one');
    await addTransfer('X-1234', '2', 'klv1two');
    await note(2, 'two');
    expect(types()).toEqual([
      'AssetTriggerContract',
      'TransferContract',
      'TransferContract',
    ]);

    await remove(0);
  });

  it('leaves the two Transfers in order, one of them selected', () => {
    expect(ids()).toEqual([1, 2]);
    expect(types()).toEqual(['TransferContract', 'TransferContract']);
    expect(assets()).toEqual(['KLV', 'X-1234']);
    expect(context.selectedId).toBe(2);
    expect(items()).toHaveLength(2);
  });

  it('hands over the two Transfers, each with its own metadata', async () => {
    const first = await handed(0);
    const second = await handed(1);

    expect(first).toMatchObject({
      contractType: 'TransferContract',
      elementId: 1,
      metadata: 'one',
      data: { collection: 'KLV', receiver: 'klv1one' },
    });
    expect(Number(first.data.amount)).toBe(1);
    expect(second).toMatchObject({
      contractType: 'TransferContract',
      elementId: 2,
      metadata: 'two',
      data: { collection: 'X-1234', receiver: 'klv1two' },
    });
    expect(Number(second.data.amount)).toBe(2);
  });
});

describe('an Asset Trigger in the middle of a queue', () => {
  it('keeps every other item when its type changes', async () => {
    await triggerInTheMiddle();
    await select(1);

    await retype('FreezeContract');

    expect(ids()).toEqual([0, 1, 2, 3]);
    expect(types()).toEqual([
      'TransferContract',
      'FreezeContract',
      'TransferContract',
      'TransferContract',
    ]);
    expect(assets()).toEqual(['KLV', undefined, 'X-1234', 'Z-9999']);
    expect(context.selectedId).toBe(1);
    expect(items()).toHaveLength(4);
  });

  // The cleanup of the removed form must not empty the item selected next.
  it.each([
    ['while another item is selected', false],
    ['while it is selected', true],
  ])('leaves the other items as they are when removed %s', async (_, own) => {
    await triggerInTheMiddle();
    await note(3, 'last');
    if (own) await select(1);

    await remove(1);

    expect(ids()).toEqual([0, 2, 3]);
    expect(types()).toEqual([
      'TransferContract',
      'TransferContract',
      'TransferContract',
    ]);
    expect(assets()).toEqual(['KLV', 'X-1234', 'Z-9999']);
    expect(notes()).toEqual(['', '', 'last']);
    expect(context.selectedId).toBe(3);
    expect(items()).toHaveLength(3);
  });
});

describe('a setter of an earlier render', () => {
  const twoTransfers = async () => {
    await open({ contract: 'TransferContract' });
    await multi();
    await pick(0, 'KLV');
    await add('TransferContract');
    await pick(1, 'X-1234');
  };

  it('changes nothing once its item is removed', async () => {
    await twoTransfers();
    // The setters of the render in which item 1 was the selected one.
    const held = context;
    await remove(1);
    const queue = context.queue;
    const fields = () =>
      JSON.stringify(context.queue.map(({ ref: _ref, ...rest }) => rest));
    const before = fields();

    await run(() => {
      held.setMetadata('late');
      held.setSelectedContractType('FreezeContract');
      held.setSelectedRoyaltiesFees(3);
      held.setCollection(undefined);
      held.setCollectionAssetId(7);
      held.setCollection(undefined, 1);
      held.setCollectionAssetId(7, 1);
    });

    expect(context.queue).toBe(queue);
    expect(fields()).toBe(before);
    expect(ids()).toEqual([0]);
    expect(context.selectedId).toBe(0);
  });

  it('writes to its own item and keeps an item added since', async () => {
    await open({ contract: 'TransferContract' });
    await multi();
    await pick(0, 'KLV');
    // The setters of the render in which item 0 was the selected one.
    const held = context;
    await add('TransferContract');
    await pick(1, 'X-1234');

    await run(() => held.setMetadata('first'));

    expect(ids()).toEqual([0, 1]);
    expect(assets()).toEqual(['KLV', 'X-1234']);
    expect(notes()).toEqual(['first', '']);
  });
});

describe('metadata', () => {
  it('typed in a single form is handed over on submit', async () => {
    await open({ contract: 'TransferContract' });
    await pick(0, 'KLV');
    await type(0, 'amount', '1');
    await type(0, 'receiver', 'klv1one');

    await note(0, 'hello');

    expect((await handed(0)).metadata).toBe('hello');
  });

  // A form that builds its metadata on submit hands it over in that tick.
  it('is on the item before the next render', async () => {
    await open({ contract: 'TransferContract' });
    const item = context.queue[0];
    let read: string | undefined;

    await run(() => {
      context.setSelectedRoyaltiesFees(0);
      context.setMetadata('call@01');
      read = item.metadata;
    });

    expect(read).toBe('call@01');
    expect(context.queue[0]).toBe(item);
    expect(notes()).toEqual(['call@01']);
  });
});

// Strict mode runs every state updater twice.
describe('the queue updaters, each run twice', () => {
  beforeEach(async () => {
    mockStore.instance = mockMake('/create-transaction', {
      contract: 'TransferContract',
    });
    await run(() =>
      root.render(
        <React.StrictMode>
          <MulticontractProvider>
            <Capture />
          </MulticontractProvider>
        </React.StrictMode>,
      ),
    );
    await multi();
  });

  it('add one item per call, remove one and write once', async () => {
    await run(() => context.addToQueue());
    await run(() => context.addToQueue());
    expect(ids()).toEqual([0, 1, 2]);

    await remove(1);
    expect(ids()).toEqual([0, 2]);
    expect(context.selectedId).toBe(2);

    await run(() => context.setMetadata('once'));
    expect(notes()).toEqual(['', 'once']);
  });

  it('keep one item, the selected one, when two are removed in one tick', async () => {
    await run(() => context.addToQueue());
    expect(ids()).toEqual([0, 1]);

    await run(() => {
      context.removeContractQueue(0, stop);
      context.removeContractQueue(1, stop);
    });

    expect(ids()).toEqual([1]);
    expect(context.selectedId).toBe(1);
  });

  it('keep the last item when the queue shrank behind a removal', async () => {
    await run(() => context.addToQueue());

    await run(() => {
      context.setQueue(items => items.slice(0, 1));
      context.removeContractQueue(0, stop);
    });

    expect(ids()).toEqual([0]);
  });
});
