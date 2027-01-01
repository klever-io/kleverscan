import {
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import { ContractProvider, useContract } from '@/contexts/contract';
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
const mockSent: { payloads: any[]; data: string[] }[] = [];
const mockWallet = { reject: false, signed: 0 };
const mockModal = { setWarningOpen: jest.fn(), setShowPayloadOpen: jest.fn() };
// The trigger type as the dropdown hands it over: a number, or text.
const mockDropdown = { asText: false };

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
  default: ({ collection, onChange, zIndex }: any) => {
    const { createElement } = jest.requireActual('react');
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
  // As the real input: its rule asks the one it was handed, and shows why.
  const StandIn = ({ name, propsValidate }: any) => {
    const { register, formState } = useFormContext();
    return createElement(
      'span',
      { 'data-error': formState.errors[name]?.message ?? '' },
      createElement('input', {
        ...register(name, {
          valueAsNumber: !mockDropdown.asText,
          validate: () => propsValidate?.() ?? true,
        }),
      }),
    );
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
  contractOptions: [],
}));
jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => value,
}));
jest.mock('@/utils/create-transaction/fees-calculation.ts', () => ({
  calculateTransferFixedFee: () => 0,
  calculateTransterPercentageFee: () => 0,
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    walletAddress: 'klv1wallet',
    extensionInstalled: true,
    setOpenDrawer: jest.fn(),
    wallet: {
      signTransaction: async (tx: any) => {
        mockWallet.signed++;
        if (mockWallet.reject) throw new Error('User rejected');
        return tx;
      },
      broadcastTransactions: async () => ['hash'],
    },
  }),
}));
jest.mock('@/contexts/contract/modals', () => ({ useModal: () => mockModal }));
jest.mock('@/contexts/contract/balanceCheck', () => ({
  accountBalances: () => new Map(),
  exceedsBalance: () => false,
  sumCosts: () => ({}),
}));
jest.mock('@/components/Contract/utils', () => ({
  ...jest.requireActual('@/components/Contract/utils'),
  precisionParse: async () => undefined,
  buildTransaction: async (payloads: any[], data: string[]) => {
    mockSent.push({
      payloads,
      data: data.map(d => Buffer.from(d, 'base64').toString('utf-8')),
    });
    return { result: {} };
  },
}));
jest.mock('@klever/connect', () => ({
  ...jest.requireActual('@klever/connect'),
  Transaction: { fromTransaction: (tx: any) => tx },
}));
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(async () => ({})) },
}));
jest.mock('@/utils/multisign/submit', () => ({ submitMultisignTx: jest.fn() }));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('next/dynamic', () => () => () => null);
let context: ReturnType<typeof useMulticontract>;
let contract: ReturnType<typeof useContract>;
let root: Root;
let host: HTMLDivElement;

// The queue as the create-transaction page renders it: every form mounted,
// keyed by element id.
const Page: React.FC = () => {
  context = useMulticontract();
  contract = useContract();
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
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};
const render = async (content: React.ReactNode = <Page />) => {
  const tree = (
    <ThemeProvider theme={theme}>
      <MulticontractProvider>
        <ContractProvider>{content}</ContractProvider>
      </MulticontractProvider>
    </ThemeProvider>
  );
  await act(async () => {
    root.render(tree);
  });
  await settle();
};
const open = async (query: Record<string, unknown>, loaded = true) => {
  mockData.loaded = loaded;
  mockStore.instance = mockMake('/create-transaction', query);
  await render();
};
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
const notes = () => context.queue.map(item => item.metadata);
const click = (element: Element | null) =>
  run(() => (element as HTMLElement).click());
const pick = (index: number, asset: string) =>
  click(items()[index].querySelector(`[data-pick="${asset}"]`));
const write = (
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  blur = true,
) => {
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(element),
    'value',
  )?.set;
  return run(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    if (blur)
      element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
};
const field = (index: number, name: string) =>
  items()[index].querySelector(`[name="${name}"]`) as HTMLInputElement;
const type = (index: number, name: string, value: string) =>
  write(field(index, name), value);
// Typed on, the cursor still in the field.
const typeOn = (index: number, name: string, value: string) =>
  write(field(index, name), value, false);
const noteArea = (index: number) =>
  items()[index].querySelector('textarea:not([name])') as HTMLTextAreaElement;
const note = async (index: number, text: string) => {
  const item = items()[index];
  if (!item.querySelector('textarea:not([name])'))
    await click(item.querySelector('button[aria-expanded]'));
  await write(noteArea(index), text);
};
const multi = (on = true) => run(() => context.setIsMultiContract(on));
const add = async (contractType: string) => {
  await run(() => context.addToQueue());
  await run(() => context.setSelectedContractType(contractType));
};
const addTransfer = async (text: string) => {
  await add('TransferContract');
  const index = context.queue.length - 1;
  await pick(index, 'KLV');
  await type(index, 'amount', '1');
  await type(index, 'receiver', 'klv1one');
  if (text) await note(index, text);
};
// The real send button of the queue. Returns what went to the builder.
const send = async () => {
  mockSent.length = 0;
  await run(() => {
    contract.submitForms();
  });
  await settle();
  return mockSent.map(s => ({
    types: s.payloads.map(p => p.type),
    data: s.data,
  }));
};
// One form submitted on its own, as the single-mode button does.
const sendOne = async (index = 0) => {
  mockSent.length = 0;
  await run(() => {
    (items()[index].querySelector('form') as HTMLFormElement).requestSubmit();
  });
  await settle();
  return mockSent.map(s => ({
    types: s.payloads.map(p => p.type),
    data: s.data,
  }));
};
const hex = (text: string) => Buffer.from(text).toString('hex');
const linkOf = (details: Record<string, unknown>) => ({
  contract: 'AssetTriggerContract',
  contractDetails: JSON.stringify({ triggerType: 8, ...details }),
});
const shownText = (index: number) => field(index, 'metadata')?.value;

beforeEach(() => {
  jest.useFakeTimers();
  window.scrollTo = jest.fn();
  mockStore.listeners.clear();
  mockSent.length = 0;
  mockWallet.reject = false;
  mockWallet.signed = 0;
  mockDropdown.asText = false;
  mockData.assets = mockMakeAssets();
  mockData.loaded = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
});

describe.each([
  ['an NFT', 'NFT-AB12', ''],
  ['an SFT', 'SFT-CD34', 'sub'],
])('Update Metadata of %s', (_label, asset, name) => {
  const link = linkOf({
    collection: asset,
    ...(name ? { name } : {}),
    metadata: 'link text',
  });
  // The node stores the text of an NFT, and name and text of an SFT as hex.
  const dataOf = (text: string) =>
    asset === 'NFT-AB12' ? text : `${hex(name)}@${hex(text)}`;

  it('hands over the text of a link after the mode is switched on, without retyping', async () => {
    await open(link);
    await multi();

    expect(notes()).toEqual(['']);
    expect(shownText(0)).toBe('link text');
    expect(await send()).toEqual([
      { types: [11], data: [dataOf('link text')] },
    ]);
  });

  it('hands over what its field shows after text typed over a link and the mode switch', async () => {
    await open(link);
    await type(0, 'metadata', 'typed text');
    await multi();

    // The switch rebuilds the form from the link: the field shows its text.
    const text = shownText(0);
    expect(text).toBe('link text');
    expect(await send()).toEqual([{ types: [11], data: [dataOf(text)] }]);
  });

  it('is refused by its emptied text field when the mode switch dropped a text typed without a link', async () => {
    await open({ contract: 'AssetTriggerContract' });
    await type(0, 'triggerType', '8');
    await pick(0, asset);
    await type(0, 'metadata', 'hello');
    await multi();

    expect(shownText(0)).toBe('');
    expect(await send()).toEqual([]);
    expect(items()[0].textContent).toMatch(
      /Metadata \(required\).{0,20}This field is required/,
    );
  });

  it('hands over the text typed in a single form', async () => {
    await open({ contract: 'AssetTriggerContract' });
    await type(0, 'triggerType', '8');
    await pick(0, asset);
    if (name) await type(0, 'name', name);
    await type(0, 'metadata', 'hello');

    expect(await sendOne()).toEqual([{ types: [11], data: [dataOf('hello')] }]);
  });

  it('hands over what its fields show when the text was typed on without leaving the field', async () => {
    await open({ contract: 'AssetTriggerContract' });
    await type(0, 'triggerType', '8');
    await pick(0, asset);
    if (name) await type(0, 'name', 'su');
    await type(0, 'metadata', 'hel');
    if (name) await typeOn(0, 'name', name);
    await typeOn(0, 'metadata', 'hello');

    expect(shownText(0)).toBe('hello');
    expect(await sendOne()).toEqual([{ types: [11], data: [dataOf('hello')] }]);
  });

  it('hands over a text the field was never left with', async () => {
    await open({ contract: 'AssetTriggerContract' });
    await type(0, 'triggerType', '8');
    await pick(0, asset);
    if (name) await typeOn(0, 'name', name);
    await typeOn(0, 'metadata', 'hello');

    expect(await sendOne()).toEqual([{ types: [11], data: [dataOf('hello')] }]);
  });

  it('hands over what its fields show when the text was typed on after the mode switch', async () => {
    await open(link);
    await multi();
    if (name) await type(0, 'name', 'su');
    await type(0, 'metadata', 'hel');
    if (name) await typeOn(0, 'name', name);
    await typeOn(0, 'metadata', 'hello');

    expect(shownText(0)).toBe('hello');
    expect(await send()).toEqual([{ types: [11], data: [dataOf('hello')] }]);
  });

  it('shows its fields and builds the data for a trigger type handed over as the text "8"', async () => {
    mockDropdown.asText = true;
    await open({ contract: 'AssetTriggerContract' });
    await type(0, 'triggerType', '8');
    await pick(0, asset);

    expect(field(0, 'metadata')).not.toBeNull();
    expect(items()[0].textContent).toContain('Asset ID');
    if (name) await type(0, 'name', name);
    await type(0, 'metadata', 'hello');
    expect(await sendOne()).toEqual([{ types: [11], data: [dataOf('hello')] }]);
    expect(mockSent[0].payloads[0].payload.triggerType).toBe(8);
  });
});

describe('an Asset Trigger without a trigger type', () => {
  const typeError = () =>
    items()[0].querySelector('[data-error]')?.getAttribute('data-error');

  it.each([
    ['an empty text', ''],
    ['a text that is no number', 'abc'],
  ])(
    'is refused at its trigger type for %s, and hands nothing over',
    async (_label, value) => {
      mockDropdown.asText = true;
      await open(linkOf({ collection: 'NFT-AB12', metadata: 'link text' }));
      await type(0, 'triggerType', value);

      expect(await sendOne()).toEqual([]);
      expect(typeError()).toBe('This field is required');
      expect(mockWallet.signed).toBe(0);
    },
  );

  it('is not refused at its trigger type for a number', async () => {
    await open(linkOf({ collection: 'NFT-AB12', metadata: 'link text' }));

    expect(await sendOne()).toHaveLength(1);
    expect(typeError()).toBe('');
  });
});

describe('Update Metadata of an SFT without a sub-collection name', () => {
  it('keeps the empty name in front of the text', async () => {
    await open(linkOf({ collection: 'SFT-CD34', metadata: 'link text' }));
    await multi();

    expect(await send()).toEqual([
      { types: [11], data: [`@${hex('link text')}`] },
    ]);
  });
});

describe('Update Metadata in a queue', () => {
  const link = linkOf({ collection: 'NFT-AB12', metadata: 'link text' });

  it('writes the text of a hidden form to its own item only', async () => {
    await open(link);
    await multi();
    await addTransfer('transfer note');

    expect(context.selectedId).toBe(1);
    expect(await send()).toEqual([
      { types: [11, 0], data: ['link text', 'transfer note'] },
    ]);
    expect(notes()).toEqual(['link text', 'transfer note']);
  });

  it('leaves the Metadata note of another trigger type as it was typed', async () => {
    await open(link);
    await multi();
    await add('AssetTriggerContract');
    await type(1, 'triggerType', '3');
    await pick(1, 'NFT-AB12');
    await note(1, 'pause note');

    expect(await send()).toEqual([
      { types: [11, 11], data: ['link text', 'pause note'] },
    ]);
  });
});
