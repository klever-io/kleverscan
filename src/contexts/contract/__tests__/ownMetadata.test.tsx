import {
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import theme from '@/styles/theme';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import { TextDecoder, TextEncoder } from 'util';

Object.assign(global, { TextEncoder, TextDecoder });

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
jest.mock('@/utils', () => ({
  setQueryAndRouter: (query: any, router: any) => {
    router.query = { ...query };
    router.push({ pathname: router.pathname, query: router.query });
  },
}));

const mockMakeAssets = () => [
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
  {
    assetId: 'SFT-CD34',
    value: 'SFT-CD34',
    label: 'SFT-CD34',
    isNFT: false,
    isFungible: false,
    assetType: 'SemiFungible',
    balance: 10,
  },
];
// The wallet's assets: not there yet, or a new list after a refetch.
const mockData = { assets: mockMakeAssets(), loaded: true };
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
// zIndex tells the dropdowns apart: 3 is the asset.
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: ({ collection, onChange, zIndex, title }: any) => {
    const { createElement } = jest.requireActual('react');
    // The type picker of a form: one button, for the switch to a Transfer.
    if (title === 'Contract')
      return createElement('button', {
        type: 'button',
        'data-type': 'TransferContract',
        onClick: () => onChange({ value: 'TransferContract' }),
      });
    if (zIndex !== 3) return null;
    return createElement(
      'span',
      { 'data-asset': collection?.value ?? '' },
      ['KLV', 'NFT-AB12', 'SFT-CD34'].map(value =>
        createElement('button', {
          key: value,
          type: 'button',
          'data-pick': value,
          onClick: () =>
            onChange(mockData.assets.find(asset => asset.value === value)),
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
    TransferContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/Transfer',
    ).default,
    AssetTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/AssetTrigger',
    ).default,
    SmartContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/SmartContract',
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
  '@/components/TransactionForms/CustomForms/SmartContract/CallValueSection',
  () => ({ CallValueSection: () => null }),
);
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
jest.mock('react-syntax-highlighter', () => ({}), { virtual: true });
jest.mock('react-syntax-highlighter/dist/cjs/prism-light', () => ({}), {
  virtual: true,
});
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

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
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
  await settle();
};
const open = async (query: Record<string, unknown>, loaded = true) => {
  mockData.loaded = loaded;
  mockStore.instance = mockMake('/create-transaction', query);
  await render();
};
// The asset list lands, or lands again as a new list of new objects.
const loadAssets = async () => {
  mockData.assets = mockMakeAssets();
  mockData.loaded = true;
  await render();
};
const run = async (action: () => void) => {
  await act(async () => action());
  await settle();
};

const items = () => Array.from(host.querySelectorAll('[data-item]'));
const ids = () => context.queue.map(item => item.elementId);
const notes = () => context.queue.map(item => item.metadata);
const click = (element: Element | null) =>
  run(() => (element as HTMLElement).click());
const pick = (index: number, asset: string) =>
  click(items()[index].querySelector(`[data-pick="${asset}"]`));
// Types as a user does: a change event and then leaving the field.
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
    element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
};
const type = (index: number, name: string, value: string) =>
  write(
    items()[index].querySelector(`[name="${name}"]`) as HTMLInputElement,
    value,
  );
// The general Metadata field of the form at that position.
const note = async (index: number, text: string) => {
  const item = items()[index];
  if (!item.querySelector('textarea:not([name])'))
    await click(item.querySelector('button[aria-expanded]'));
  await write(
    item.querySelector('textarea:not([name])') as HTMLTextAreaElement,
    text,
  );
};

const multi = () => run(() => context.setIsMultiContract(true));
const select = (id: number) => run(() => context.editContract(id));
const stop = { stopPropagation: () => undefined };
const remove = (id: number) => run(() => context.removeContractQueue(id, stop));
const add = async (contractType: string) => {
  await run(() => context.addToQueue());
  await run(() => context.setSelectedContractType(contractType));
};
// A Transfer at the end of the queue, selected, with its own Metadata text.
const addTransfer = async (text: string) => {
  await add('TransferContract');
  const index = context.queue.length - 1;
  await pick(index, 'KLV');
  await type(index, 'amount', '1');
  await type(index, 'receiver', 'klv1one');
  await note(index, text);
  expect(context.selectedId).toBe(context.queue[index].elementId);
};

// The send button of the queue: every form in the document is submitted.
// Returns what each queue item handed to the send step, in queue order.
const send = async () => {
  mockHandleSubmit.mockClear();
  await run(() => {
    document.querySelectorAll('form').forEach(form => form.requestSubmit());
  });
  return ids().map(id => {
    const call = mockHandleSubmit.mock.calls.find(
      ([, , , elementId]) => elementId === id,
    );
    if (!call) return undefined;
    const [payload, metadata, contractType] = call;
    return { type: contractType, payload, metadata };
  });
};

const hex = (text: string) => Buffer.from(text).toString('hex');
const linkOf = (contract: string, details: Record<string, unknown>) => ({
  contract,
  contractDetails: JSON.stringify(details),
});
const invoke = (name: string, argument: number) =>
  linkOf('SmartContract', {
    scType: 0,
    address: 'klv1contract',
    function: name,
    arguments: [
      { value: argument, type: 'number', raw_type: 'u32', required: true },
    ],
  });
const UPDATE_NFT = linkOf('AssetTriggerContract', {
  triggerType: 8,
  collection: 'NFT-AB12',
  metadata: 'nft text',
});
const UPDATE_SFT = linkOf('AssetTriggerContract', {
  triggerType: 8,
  collection: 'SFT-CD34',
  name: 'sub',
  metadata: 'sft text',
});
const SFT_DATA = `${hex('sub')}@${hex('sft text')}`;
const SFT_TYPED = `${hex('sub')}@${hex('typed text')}`;
const TRANSFER = {
  type: 'TransferContract',
  payload: { collection: 'KLV', receiver: 'klv1one' },
};

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.listeners.clear();
  mockHandleSubmit.mockClear();
  mockData.assets = mockMakeAssets();
  mockData.loaded = true;
  // A queue of several is only sent as a whole: this lets the forms through.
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

describe('a hidden Smart Contract form, the queue sent', () => {
  it('keeps the function data of an invoke off the selected Transfer', async () => {
    await open(invoke('funcA', 5));
    await multi();
    await addTransfer('transfer note');

    const sent = await send();

    expect(sent).toMatchObject([
      {
        type: 'SmartContract',
        payload: { scType: 0, address: 'klv1contract' },
        metadata: 'funcA@05',
      },
      { ...TRANSFER, metadata: 'transfer note' },
    ]);
    expect(notes()).toEqual(['funcA@05', 'transfer note']);
  });

  it('hands over two invokes, each with its own function data', async () => {
    await open(invoke('funcA', 5));
    await multi();
    await add('SmartContract');
    await type(1, 'scType', '0');
    await type(1, 'address', 'klv1other');
    await type(1, 'function', 'funcB');
    expect(context.selectedId).toBe(1);

    const sent = await send();

    expect(sent).toMatchObject([
      {
        type: 'SmartContract',
        payload: { scType: 0, address: 'klv1contract' },
        metadata: 'funcA@05',
      },
      {
        type: 'SmartContract',
        payload: { scType: 0, address: 'klv1other' },
        metadata: 'funcB',
      },
    ]);
  });

  it('builds the data of a deploy from its own item', async () => {
    await open({ contract: 'SmartContract' });
    await multi();
    await type(0, 'scType', '1');
    // The binary goes in through the input itself: change event and reader.
    const input = host.querySelector(
      'input[type="file"][accept=".wasm"]',
    ) as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File([new Uint8Array([0xaa, 0xbb])], 'contract.wasm')],
      configurable: true,
    });
    await run(() =>
      input.dispatchEvent(new Event('change', { bubbles: true })),
    );
    await settle();
    await settle();
    await addTransfer('memo@a@b@c');

    const sent = await send();

    expect(sent).toMatchObject([
      { type: 'SmartContract', metadata: 'aabb@0500@0506' },
      { ...TRANSFER, metadata: 'memo@a@b@c' },
    ]);
  });
});

describe.each([
  ['an NFT', UPDATE_NFT, 'NFT-AB12', 'nft text', 'typed text'],
  ['an SFT', UPDATE_SFT, 'SFT-CD34', SFT_DATA, SFT_TYPED],
])('a hidden Update Metadata trigger of %s', (_, link, asset, data, typed) => {
  const trigger = {
    type: 'AssetTriggerContract',
    payload: { triggerType: 8, collection: asset },
    metadata: data,
  };

  it('writes its text to its own item when its asset resolves late', async () => {
    await open(link, false);
    await multi();
    await addTransfer('transfer note');

    await loadAssets();

    expect(context.queue[0].collection?.value).toBe(asset);
    expect(notes()).toEqual([data, 'transfer note']);
    expect(await send()).toMatchObject([
      trigger,
      { ...TRANSFER, metadata: 'transfer note' },
    ]);
  });

  it('keeps its text through a refetch of the assets and the send', async () => {
    await open(link);
    await multi();
    await type(0, 'metadata', 'typed text');
    await addTransfer('transfer note');
    expect(notes()).toEqual([typed, 'transfer note']);

    await loadAssets();

    expect(notes()).toEqual([typed, 'transfer note']);
    expect(await send()).toMatchObject([
      { ...trigger, metadata: typed },
      { ...TRANSFER, metadata: 'transfer note' },
    ]);
  });

  it('empties no other item when it is removed or changes type', async () => {
    await open(link);
    await multi();
    await type(0, 'metadata', 'own');
    // The setters of the render in which the trigger was the selected item.
    const held = context;
    await addTransfer('transfer note');
    await addTransfer('second note');
    expect(notes()[0]).not.toBe('');

    await run(() => held.setSelectedContractType('TransferContract'));
    expect(notes()).toEqual(['', 'transfer note', 'second note']);

    await select(1);
    await run(() => held.setSelectedContractType('AssetTriggerContract'));
    await remove(0);
    expect(ids()).toEqual([1, 2]);
    expect(notes()).toEqual(['transfer note', 'second note']);
  });
});

describe('a single form', () => {
  it('hands over the function data of an invoke', async () => {
    await open(invoke('funcA', 5));

    expect(await send()).toMatchObject([
      {
        type: 'SmartContract',
        payload: { scType: 0, address: 'klv1contract' },
        metadata: 'funcA@05',
      },
    ]);
  });

  it.each([
    ['an NFT', UPDATE_NFT, 'NFT-AB12', 'nft text'],
    ['an SFT', UPDATE_SFT, 'SFT-CD34', SFT_DATA],
  ])(
    'hands over the Update Metadata text of %s',
    async (_, link, asset, data) => {
      await open(link);

      expect(notes()).toEqual([data]);
      expect(await send()).toMatchObject([
        {
          type: 'AssetTriggerContract',
          payload: { triggerType: 8, collection: asset },
          metadata: data,
        },
      ]);
    },
  );

  it('hands over the text typed in the Metadata field', async () => {
    await open({ contract: 'TransferContract' });
    await pick(0, 'KLV');
    await type(0, 'amount', '1');
    await type(0, 'receiver', 'klv1one');
    await note(0, 'hello');

    expect(await send()).toMatchObject([{ ...TRANSFER, metadata: 'hello' }]);
  });
});

describe('a form that is emptied', () => {
  const switchToTransfer = () =>
    click(items()[0].querySelector('[data-type="TransferContract"]'));
  const clearForm = () =>
    click(
      Array.from(items()[0].querySelectorAll('button')).find(
        button => button.textContent === 'Clear form',
      ) ?? null,
    );
  const fillTransfer = async () => {
    await pick(0, 'KLV');
    await type(0, 'amount', '1');
    await type(0, 'receiver', 'klv1one');
  };
  // What the Metadata field of the form shows.
  const shownNote = async () => {
    const item = items()[0];
    if (!item.querySelector('textarea:not([name])'))
      await click(item.querySelector('button[aria-expanded]'));
    return (item.querySelector('textarea:not([name])') as HTMLTextAreaElement)
      .value;
  };

  // A submit of the invoke writes its call data to the queue item, and the
  // form stays on screen after it.
  const openInvoke = async () => {
    await open(invoke('funcA', 5));
    await send();
    expect(notes()).toEqual(['funcA@05']);
  };

  it('does not carry the call data of an invoke into the Transfer it becomes', async () => {
    await openInvoke();

    await switchToTransfer();
    expect(context.queue[0].contractType).toBe('TransferContract');
    expect(notes()).toEqual(['']);
    await fillTransfer();

    expect(await shownNote()).toBe('');
    expect(await send()).toMatchObject([{ ...TRANSFER, metadata: '' }]);
  });

  it('sends the text typed in the Metadata field after the switch', async () => {
    await openInvoke();

    await switchToTransfer();
    await fillTransfer();
    await note(0, 'after the switch');

    expect(await send()).toMatchObject([
      { ...TRANSFER, metadata: 'after the switch' },
    ]);
  });

  it('Clear form empties the Metadata field and what is sent', async () => {
    await open({ contract: 'TransferContract' });
    await fillTransfer();
    await note(0, 'hello');

    await clearForm();
    expect(notes()).toEqual(['']);
    expect(await shownNote()).toBe('');
    await fillTransfer();

    expect(await send()).toMatchObject([{ ...TRANSFER, metadata: '' }]);
  });

  it('sends the text typed in the Metadata field after Clear form', async () => {
    await open({ contract: 'TransferContract' });
    await note(0, 'hello');

    await clearForm();
    await fillTransfer();
    await note(0, 'after the clear');

    expect(await send()).toMatchObject([
      { ...TRANSFER, metadata: 'after the clear' },
    ]);
  });
});
