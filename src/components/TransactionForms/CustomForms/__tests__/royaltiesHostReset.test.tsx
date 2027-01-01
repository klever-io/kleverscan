import {
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import theme from '@/styles/theme';
import React, { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';
import { ROYALTIES_ROWS_CHANGED } from '../AssetTrigger';

// The real queue, form host, picker and form. Switching on "Multiple
// transactions in one" resets the mounted form to the values of its link.
type Query = Record<string, string>;
type Royalties = Record<string, unknown>;

const mockSend = jest.fn();
const mockLists: { owned: unknown[] } = { owned: [] };
const mockPage: {
  router?: unknown;
  force: () => void;
  pick?: (asset: unknown) => void;
} = { force: () => undefined };
const mockRouter = (query: Query) => ({
  query,
  pathname: '/create-transaction',
  isReady: true,
  push(next: { query: Query }) {
    mockPage.router = mockRouter(next.query);
    mockPage.force();
  },
});

jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    getAssets: jest.fn(),
    getKAssets: jest.fn(),
    senderAccount: 'klv1wallet',
    txLoading: false,
    txHash: null,
    setTxHash: jest.fn(),
    handleSubmit: mockSend,
    isMultisig: { current: false },
    broadcasting: { current: false },
    contractOptions: [],
    payload: null,
  }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 1, bandwidthFeeMultiplier: 1 }),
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
jest.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQuery: () => ({
    data: mockLists.owned,
    refetch: jest.fn(async () => ({})),
    isFetching: false,
  }),
}));
jest.mock('@/components/Contract/utils', () => ({
  ...jest.requireActual('@/components/Contract/utils'),
  getAssetsList: (list: unknown[]) => list,
}));
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: (props: {
    'aria-label'?: string;
    onChange: (asset: unknown) => void;
  }) => {
    if (props['aria-label'] === 'Select an asset/collection') {
      mockPage.pick = props.onChange;
    }
    return null;
  },
}));
// Every styled part of the host as a plain element, whatever its name.
jest.mock('@/components/Contract/styles', () => {
  const parts: Record<string, unknown> = {};
  const { createElement } = jest.requireActual('react');
  return new Proxy(
    {},
    {
      get: (_target, name: string) => {
        if (name === '__esModule') return true;
        parts[name] ??= (props: { children?: unknown; onClick?: () => void }) =>
          createElement(
            name === 'ActionButton' ? 'button' : 'div',
            { onClick: props.onClick },
            props.children,
          );
        return parts[name];
      },
    },
  );
});
jest.mock('@/contexts/contract/styles', () => ({ ReloadWrapper: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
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
jest.mock('@/components/Loader', () => ({ InlineLoader: () => null }));
jest.mock('@/components/Loader/styles', () => ({ Loader: () => null }));
jest.mock('@/components/Modals/ConfirmPayload', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/TransactionForms/CustomForms', () => {
  const { createElement } = jest.requireActual('react');
  const forms: Record<string, unknown> = {
    AssetTriggerContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/AssetTrigger',
    ).default,
    CreateAssetContract: jest.requireActual(
      '@/components/TransactionForms/CustomForms/CreateAsset',
    ).CreateAsset,
  };
  function MockRenderContract(props: {
    contractName: string;
    contractProps: Record<string, unknown>;
  }) {
    const form = forms[props.contractName];
    return form ? createElement(form, props.contractProps) : null;
  }
  return { RenderContract: MockRenderContract };
});
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('next/router', () => ({ useRouter: () => mockPage.router }));
jest.mock('@/utils', () => ({
  setQueryAndRouter: (
    query: Record<string, string>,
    router: { query: unknown; push: (next: unknown) => void },
  ) => {
    router.query = { ...query };
    router.push({ query: router.query });
  },
}));
jest.mock('@/utils/hooks/contract', () => ({ setQuery: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/contracts', () => ({
  assetTriggerTypes: [
    { label: 'Update Royalties (14)', value: 14 },
    { label: 'Add Role (6)', value: 6 },
  ],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('react-toastify', () => ({
  toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() },
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let queue: ReturnType<typeof useMulticontract>;
const Page = () => {
  queue = useMulticontract();
  return (
    <>
      {queue.queue.map(item => (
        <div key={item.elementId}>{item.ref}</div>
      ))}
    </>
  );
};
const App = () => {
  const [, force] = useState(0);
  mockPage.force = () => force(count => count + 1);
  return (
    <ThemeProvider theme={theme}>
      <MulticontractProvider>
        <Page />
      </MulticontractProvider>
    </ThemeProvider>
  );
};

const owned = (id: string, royalties: Royalties) => ({
  label: id,
  value: id,
  assetId: id,
  assetType: 'Fungible',
  isFungible: true,
  isNFT: false,
  precision: 3,
  balance: 10,
  royalties,
});
const A = owned('TST-AAAA', {
  address: 'klv1ownerA',
  transferFixed: 1000000,
  itoPercentage: 1000,
  transferPercentage: [
    { amount: 100000, percentage: 500 },
    { amount: 200000, percentage: 600 },
  ],
  splitRoyalties: [{ address: 'klv1splitA', percentITOPercentage: 10000 }],
});
const B = owned('TST-BBBB', {
  address: 'klv1ownerB',
  transferFixed: 9000000,
  itoPercentage: 2000,
  transferPercentage: [{ amount: 700000, percentage: 900 }],
  splitRoyalties: [{ address: 'klv1splitB', percentITOPercentage: 5000 }],
});
const OTHER_RECEIVER = [
  { address: 'klv1splitNEW', percentITOPercentage: 10000 },
];

let root: Root;
let host: HTMLDivElement;

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};
const input = (name: string) =>
  host.querySelector(`[name="${name}"]`) as HTMLInputElement | null;
const field = (name: string) => input(name)?.value;
const type = async (name: string, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    setter.call(input(name), value);
    input(name)!.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
};
const open = async (query: Query) => {
  mockPage.router = mockRouter(query);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<App />));
  await settle();
};
const pick = async (asset: unknown) => {
  await act(async () => mockPage.pick!(asset));
  await settle();
};
const switchOnSeveral = async () => {
  await act(async () => queue.setIsMultiContract(true));
  await settle();
};
// The list as a refetch hands it over, with other royalties for the first.
const reload = async (royalties: Royalties) => {
  mockLists.owned = [owned('TST-AAAA', royalties), B];
  await act(async () => mockPage.force());
  await settle();
};
const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};
const sent = async () => {
  mockSend.mockClear();
  await submit();
  expect(mockSend).toHaveBeenCalledTimes(1);
  return mockSend.mock.calls[0][0].royalties;
};

beforeEach(() => {
  mockSend.mockClear();
  (toast.error as jest.Mock).mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockLists.owned = [A, B];
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});

describe('Update Royalties when several transactions are switched on', () => {
  const LINK = {
    contract: 'AssetTriggerContract',
    contractDetails: JSON.stringify({
      triggerType: 14,
      collection: 'TST-AAAA',
    }),
  };

  it('sends the royalties of the asset on screen, not those typed in for another', async () => {
    await open(LINK);
    await type('royalties.transferFixed', '3');
    await pick(B);
    expect(field('royalties.address')).toBe('klv1ownerB');

    await switchOnSeveral();

    expect(field('royalties.address')).toBe('klv1ownerB');
    const royalties = await sent();
    expect(royalties).toMatchObject({
      address: 'klv1ownerB',
      transferFixed: 9,
      itoPercentage: 20,
      transferPercentage: [{ amount: 700, percentage: 9 }],
    });
    expect(Object.keys(royalties.splitRoyalties)).toEqual(['klv1splitB']);
  });

  it('keeps a reload it took in, and what was typed, through the switch', async () => {
    await open(LINK);
    await type('royalties.transferFixed', '3');
    await reload({
      ...A.royalties,
      itoPercentage: 4000,
      splitRoyalties: OTHER_RECEIVER,
    });
    expect(field('royalties.itoPercentage')).toBe('40');

    await switchOnSeveral();

    const royalties = await sent();
    expect(royalties).toMatchObject({ transferFixed: 3, itoPercentage: 40 });
    expect(Object.keys(royalties.splitRoyalties)).toEqual(['klv1splitNEW']);
  });

  it('keeps the rows of the asset it loaded again through the switch', async () => {
    await open(LINK);
    await type('royalties.splitRoyalties[0].percentITOPercentage', '40');
    await reload({ ...A.royalties, splitRoyalties: OTHER_RECEIVER });
    await submit();
    expect(mockSend).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(ROYALTIES_ROWS_CHANGED);
    expect(field('royalties.splitRoyalties[0].address')).toBe('klv1splitNEW');

    await switchOnSeveral();

    const royalties = await sent();
    expect(Object.keys(royalties.splitRoyalties)).toEqual(['klv1splitNEW']);
  });

  it('sends the lists empty after every row was removed, as it does without the switch', async () => {
    const remove = async (label: string) => {
      await act(async () =>
        (
          host.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement
        ).click(),
      );
      await settle();
    };
    await open(LINK);
    await remove('Remove split royalty 1');
    await remove('Remove Transfer percentage 2');
    await remove('Remove Transfer percentage 1');

    await switchOnSeveral();

    const royalties = await sent();
    expect(royalties.splitRoyalties).toEqual({});
    expect(royalties.transferPercentage).toEqual([]);
  });

  it('lets a list nobody touched follow a reload after the switch', async () => {
    await open(LINK);
    await switchOnSeveral();

    await reload({ ...A.royalties, splitRoyalties: OTHER_RECEIVER });

    expect(field('royalties.splitRoyalties[0].address')).toBe('klv1splitNEW');
    const royalties = await sent();
    expect(toast.error).not.toHaveBeenCalled();
    expect(Object.keys(royalties.splitRoyalties)).toEqual(['klv1splitNEW']);
  });
});

describe('Create Asset when several transactions are switched on', () => {
  const amount = (row: number) => `royalties.transferPercentage[${row}].amount`;
  // The Add button of the list a row input belongs to.
  const addRow = async (rowInput?: string) => {
    let section = rowInput ? input(rowInput)?.parentElement : null;
    const adds = (within: Element) =>
      Array.from(within.querySelectorAll('button')).filter(
        button => button.textContent?.trim() === 'Add',
      );
    while (section && adds(section).length === 0) {
      section = section.parentElement;
    }
    const button = section ? adds(section)[0] : adds(host)[0];
    await act(async () => button.click());
    await settle();
  };

  it('keeps its typed transfer rows, and adds one below them', async () => {
    await open({
      contract: 'CreateAssetContract',
      contractDetails: JSON.stringify({ type: 0 }),
    });
    await addRow();
    await addRow(amount(0));
    await type(amount(0), '5');
    await type(amount(1), '6');

    await switchOnSeveral();
    expect(field(amount(0))).toBe('5');
    expect(field(amount(1))).toBe('6');

    await addRow(amount(0));

    expect(field(amount(0))).toBe('5');
    expect(field(amount(1))).toBe('6');
    expect(input(amount(2))).not.toBeNull();
  });
});
