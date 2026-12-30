import {
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import { ContractProvider, useContract } from '@/contexts/contract';
import ModalContract from '@/components/Contract/ModalContract';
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
const mockData: any = {
  assets: mockMakeAssets(),
  loaded: true,
  owned: null,
  ownedLoaded: true,
  params: undefined,
  proposals: undefined,
  validators: undefined,
  currencies: [],
  fetching: false,
  ownedFetching: false,
};
const mockEmpty: unknown[] = [];
const mockSent: { payloads: any[]; data: string[] }[] = [];
const mockWallet = { reject: false, signed: 0 };
const mockModal = { setWarningOpen: jest.fn(), setShowPayloadOpen: jest.fn() };
const mockBroadcasting = { current: false };

jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: any) => ({
    data:
      queryKey[0] === 'assetsList'
        ? mockData.loaded
          ? mockData.assets
          : mockEmpty
        : queryKey[0] === 'kAssetsList'
          ? mockData.ownedLoaded && mockData.loaded
            ? (mockData.owned ?? mockData.assets)
            : mockEmpty
          : queryKey[0] === 'paramsList'
            ? mockData.params
            : queryKey[0] === 'proposals'
              ? mockData.proposals
              : undefined,
    refetch: jest.fn(),
    isFetching:
      queryKey[0] === 'assetsList'
        ? !!mockData.fetching
        : queryKey[0] === 'kAssetsList'
          ? !!mockData.ownedFetching
          : false,
    isLoading: false,
  }),
  useInfiniteQuery: () => ({
    data: mockData.validators
      ? { pages: [{ data: { validators: mockData.validators } }] }
      : undefined,
    fetchNextPage: jest.fn(),
  }),
}));
// zIndex tells the dropdowns apart: 3 is the asset.
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: ({ collection, onChange, zIndex }: any) => {
    const { createElement } = jest.requireActual('react');
    if (zIndex === 5)
      return createElement(
        'span',
        { 'data-types': '' },
        [
          'SmartContract',
          'AssetTriggerContract',
          'ClaimContract',
          'WithdrawContract',
          'ITOTriggerContract',
          'TransferContract',
        ].map((value: string) =>
          createElement('button', {
            key: value,
            type: 'button',
            'data-type': value,
            onClick: () => onChange({ value }),
          }),
        ),
      );
    if (zIndex !== 3) return null;
    return createElement(
      'span',
      { 'data-asset': collection?.value ?? '' },
      ['KLV', 'NFT-AB12', 'SFT-CD34', 'TOK-AAAA'].map(value =>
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
jest.mock('@/components/TransactionForms/CustomForms', () => {
  const { createElement } = jest.requireActual('react');
  const forms: Record<string, unknown> = {
    TransferContract:
      require('@/components/TransactionForms/CustomForms/Transfer').default,
    AssetTriggerContract:
      require('@/components/TransactionForms/CustomForms/AssetTrigger').default,
    SmartContract:
      require('@/components/TransactionForms/CustomForms/SmartContract')
        .default,
    FreezeContract: require('@/components/TransactionForms/CustomForms/Freeze')
      .default,
    UnfreezeContract:
      require('@/components/TransactionForms/CustomForms/Unfreeze').default,
    SellContract: require('@/components/TransactionForms/CustomForms/Sell')
      .default,
    ITOTriggerContract:
      require('@/components/TransactionForms/CustomForms/ITOTrigger').default,
    ConfigITOContract:
      require('@/components/TransactionForms/CustomForms/ConfigITO').default,
    ProposalContract:
      require('@/components/TransactionForms/CustomForms/Proposal').default,
    UpdateAccountPermissionContract:
      require('@/components/TransactionForms/CustomForms/UpdateAccountPermission')
        .default,
    WithdrawContract:
      require('@/components/TransactionForms/CustomForms/Withdraw').default,
    DepositContract:
      require('@/components/TransactionForms/CustomForms/Deposit').default,
    ClaimContract: require('@/components/TransactionForms/CustomForms/Claim')
      .default,
    VoteContract: require('@/components/TransactionForms/CustomForms/Vote')
      .default,
    CreateAssetContract:
      require('@/components/TransactionForms/CustomForms/CreateAsset').default,
    DelegateContract:
      require('@/components/TransactionForms/CustomForms/Delegate').default,
    UndelegateContract:
      require('@/components/TransactionForms/CustomForms/Undelegate').default,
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
  default: ({ options, onChange, value }: any) => {
    const { createElement } = jest.requireActual('react');
    return createElement(
      'span',
      {
        'data-select': '',
        'data-shown':
          value === undefined
            ? 'uncontrolled'
            : value === null
              ? 'nothing'
              : String(value.label),
      },
      (options || []).map((o: any) =>
        createElement('button', {
          key: String(o.value),
          type: 'button',
          'data-option': String(o.value),
          onClick: () => onChange(o),
        }),
      ),
    );
  },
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
jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(async () => 2),
}));
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
  formatAmount: (value: number) => String(value),
}));
jest.mock('@/utils/contracts', () => {
  const list = (n: number) =>
    Array.from({ length: n }, (_, value) => ({ label: `t${value}`, value }));
  return {
    assetTriggerTypes: list(18),
    ITOTriggerTypes: list(10),
    claimTypes: list(3),
    withdrawTypes: list(2),
    depositTypes: list(2),
    contractOptions: [],
    contractsIndexMap: { 0: 'Transfer', 1: 'CreateAsset' },
    contractIndices: [0, 1],
  };
});
jest.mock('@/services/requests/proposals', () => ({
  getParamsList: jest.fn(),
}));
jest.mock('@/services/requests/validators', () => ({
  validatorsCall: jest.fn(),
}));
jest.mock('@/services/requests/account', () => ({
  myAccountCall: jest.fn(async () => ({})),
}));
jest.mock('@/services/requests/asset', () => ({
  getAsset: jest.fn(async () => ({
    data: { asset: { assetType: 'Fungible' } },
  })),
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
  default: {
    get: jest.fn(async ({ route, query }: any) =>
      route === 'assets/list'
        ? query?.asset !== undefined
          ? { data: { assets: mockData.assetInfo || [] } }
          : { data: { assets: mockData.currencies } }
        : route.startsWith('address/') && mockData.account
          ? { data: { account: mockData.account } }
          : {},
    ),
  },
}));
jest.mock('@/utils/multisign/submit', () => ({ submitMultisignTx: jest.fn() }));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('next/dynamic', () => (loader: any) => {
  const R = jest.requireActual('react');
  let Loaded: any = null;
  let pending: any = null;
  return (props: any) => {
    const [, force] = R.useState(0);
    R.useEffect(() => {
      if (Loaded) return;
      pending =
        pending ||
        loader().then((m: any) => {
          Loaded = m.default || m;
        });
      let live = true;
      pending.then(() => live && force((n: number) => n + 1));
      return () => {
        live = false;
      };
    }, []);
    return Loaded ? R.createElement(Loaded, props) : null;
  };
});
jest.mock('react-select', () => ({ __esModule: true, default: () => null }));

let context: ReturnType<typeof useMulticontract>;
let root: Root;
let host: HTMLDivElement;

// The queue as the create-transaction page renders it.
const Page: React.FC = () => {
  context = useMulticontract();
  useContract();
  const { QueueItemContainer } = jest.requireMock('@/views/create-transaction');
  return (
    <>
      {context.queue.map(item => (
        <QueueItemContainer key={item.elementId}>{item.ref}</QueueItemContainer>
      ))}
    </>
  );
};
// A popup as a button on another page opens it, with a preset.
const Popup: React.FC<{ popup: any }> = ({ popup }) =>
  popup ? (
    <ModalContract
      key="a"
      title="t"
      contractType={popup.type}
      defaultValues={popup.defaults}
      fromLink={false}
    />
  ) : null;

const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};
const render = async (content: React.ReactNode) => {
  await act(async () => {
    root.render(
      <ThemeProvider theme={theme}>
        <MulticontractProvider>
          <ContractProvider>{content}</ContractProvider>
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
const linkOf = (contractName: string, details: Record<string, unknown>) => ({
  contract: contractName,
  contractDetails: JSON.stringify(details),
});
const openPage = async (query: Record<string, unknown>) => {
  mockStore.instance = mockMake('/create-transaction', query);
  await render(<Page />);
};
const openPopup = async (type: string, defaults: unknown) => {
  mockStore.instance = mockMake('/account/[account]', {});
  await render(<Popup popup={null} />);
  await render(<Popup popup={{ type, defaults }} />);
};

const form = () => host.querySelector('[data-item]') as HTMLElement;
const field = (name: string) =>
  form().querySelector(`[name="${name}"]`) as HTMLInputElement | null;
const val = (name: string) => field(name)?.value ?? '(none)';
// A dropdown: the label it shows and what its hidden input holds.
const dd = (name: string) => {
  const input = field(name);
  const select = input?.parentElement?.querySelector('[data-select]');
  return input
    ? `${select?.getAttribute('data-shown')}|${input.value}`
    : '(none)';
};
const picker = () =>
  form().querySelector('[data-asset]')?.getAttribute('data-asset') ??
  '(no picker)';
const type = (name: string, value: string) => {
  const input = field(name) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value',
  )?.set;
  return run(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
};
// The form submitted as its own button does. Returns what went to the builder.
const send = async () => {
  mockSent.length = 0;
  await run(() => {
    (form().querySelector('form') as HTMLFormElement).requestSubmit();
  });
  await settle();
  return mockSent.flatMap(sent => sent.payloads.map(item => item.payload));
};
const titles = () =>
  Array.from(form().querySelectorAll('label, span')).map(e => e.textContent);

const TOK = {
  assetId: 'TOK-AAAA',
  value: 'TOK-AAAA',
  label: 'TOK-AAAA',
  isFungible: true,
  isNFT: false,
  assetType: 'Fungible',
  precision: 2,
  balance: 1000,
};
const PARAMS = [0, 1, 2, 3].map(value => ({
  value,
  label: `p${value}`,
  currentValue: 1,
  parameterLabel: `P${value}`,
}));

const mountRoot = () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
};
const unmountRoot = () => {
  act(() => root.unmount());
  host.remove();
};

beforeEach(async () => {
  jest.useFakeTimers();
  mockStore.listeners.clear();
  mockSent.length = 0;
  mockData.assets = [...mockMakeAssets(), TOK];
  mockData.params = PARAMS;
  // The dropdown code loads on first use, and a row that mounts before it
  // loses its value either way: every case starts with that code loaded.
  mountRoot();
  await openPage({ contract: 'ClaimContract' });
  unmountRoot();
  mockStore.listeners.clear();
  mountRoot();
});

afterEach(() => {
  unmountRoot();
  jest.useRealTimers();
});

describe('a dropdown in a row that a preset or a link fills', () => {
  it('shows the parameter of the Propose Change popup and sends it', async () => {
    await openPopup('ProposalContract', {
      parameters: [{ label: 2, value: '' }],
    });
    expect(dd('parameters[0].label')).toBe('p2|2');

    await type('epochsDuration', '4');
    await type('parameters[0].value', '9');

    expect(await send()).toEqual([
      { description: '', epochsDuration: 4, parameters: { 2: '9' } },
    ]);
  });

  it('does not send a Proposal whose parameter was never chosen', async () => {
    await openPopup('ProposalContract', {
      parameters: [{ label: '', value: '' }],
    });
    expect(dd('parameters[0].label')).toBe('nothing|');

    await type('epochsDuration', '4');
    await type('parameters[0].value', '9');

    expect(await send()).toEqual([]);
  });

  it('shows both parameters of a Proposal link and sends them', async () => {
    await openPage(
      linkOf('ProposalContract', {
        epochsDuration: 4,
        parameters: [
          { label: 0, value: 'a' },
          { label: 3, value: 'b' },
        ],
      }),
    );

    expect(dd('parameters[0].label')).toBe('p0|0');
    expect(dd('parameters[1].label')).toBe('p3|3');
    expect(await send()).toEqual([
      { description: '', epochsDuration: 4, parameters: { 0: 'a', 3: 'b' } },
    ]);
  });

  it('shows both types of a permissions link and sends them as numbers', async () => {
    await openPage(
      linkOf('UpdateAccountPermissionContract', {
        permissions: [
          {
            permissionName: 'a',
            threshold: 1,
            type: 1,
            signers: [{ address: 'klv1s', weight: 1 }],
          },
          { permissionName: 'b', threshold: 2, type: 0, signers: [] },
        ],
      }),
    );

    expect(dd('permissions[0].type')).toBe('User (1)|1');
    expect(dd('permissions[1].type')).toBe('Owner (0)|0');
    const [sent] = await send();
    expect(sent.permissions.map((item: any) => item.type)).toStrictEqual([
      1, 0,
    ]);
  });
});

describe('a link that holds the choice of a dropdown as text', () => {
  const withdraw = (withdrawType: string) =>
    openPage(
      linkOf('WithdrawContract', {
        withdrawType,
        collection: 'TOK-AAAA',
        amount: 5,
        currencyId: 'KLV',
      }),
    );

  it('shows the pool fields of a Withdraw from a KDA pool and sends them', async () => {
    await withdraw('1');

    expect(dd('withdrawType')).toBe('t1|1');
    expect(picker()).toBe('TOK-AAAA');
    expect(val('amount')).toBe('5');
    expect(val('currencyId')).toBe('KLV');
    expect(await send()).toEqual([
      { withdrawType: 1, amount: 5, currencyId: 'KLV', kda: 'TOK-AAAA' },
    ]);
  });

  it('shows no pool field of a Withdraw of staking rewards and sends none', async () => {
    await withdraw('0');

    expect(dd('withdrawType')).toBe('t0|0');
    expect(picker()).toBe('TOK-AAAA');
    expect(field('amount')).toBeNull();
    expect(field('currencyId')).toBeNull();
    expect(await send()).toEqual([{ withdrawType: 0, kda: 'TOK-AAAA' }]);
  });

  it('shows the label of the id that belongs to the Claim type', async () => {
    await openPage(linkOf('ClaimContract', { claimType: '2', id: 'ord1' }));

    expect(dd('claimType')).toBe('t2|2');
    expect(titles()).toContain('Order ID (required)');
    expect(titles()).not.toContain('Asset ID (required)');
    expect(await send()).toEqual([{ claimType: 2, id: 'ord1' }]);
  });
});

describe('a Smart Contract link with an operation the form does not have', () => {
  const REQUIRED = 'This field is required';
  // The field a message stands under: the nearest one up from it.
  const fieldOf = (message: Element) => {
    let node: Element | null = message;
    while (node && !node.querySelector('[name]')) node = node.parentElement;
    return node?.querySelector('[name]')?.getAttribute('name');
  };

  it.each([
    ['a number', 3],
    ['a text', 'abc'],
    ['a number after a space', ' 1'],
  ])(
    'is refused with a message on the Operation field: %s',
    async (_label, scType) => {
      await openPage(
        linkOf('SmartContract', {
          scType,
          address: 'klv1contract',
          function: 'doIt',
        }),
      );

      expect(await send()).toEqual([]);
      const messages = Array.from(form().querySelectorAll('*')).filter(
        e => e.children.length === 0 && e.textContent === REQUIRED,
      );
      expect(messages.map(fieldOf)).toEqual(['scType']);

      await run(() =>
        (
          field('scType')!.parentElement!.querySelector(
            '[data-option="0"]',
          ) as HTMLElement
        ).click(),
      );
      expect(form().textContent).not.toContain(REQUIRED);
      expect(await send()).toMatchObject([
        { scType: 0, address: 'klv1contract' },
      ]);
    },
  );
});
