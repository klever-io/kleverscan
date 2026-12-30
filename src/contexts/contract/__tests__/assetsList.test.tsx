import { ContractProvider, IContractContext, useContract } from '..';
import { buildTransaction } from '@/components/Contract/utils';
import api from '@/services/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockSetWarningOpen = jest.fn();

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
  getType: jest.fn(() => 0),
  precisionParse: jest.fn(),
}));
jest.mock('@/components/Contract/MultiContract', () => ({
  sumAllRoyaltiesFees: jest.fn(() => ({})),
}));
jest.mock('@/utils/contracts', () => ({ contractOptions: [] }));
jest.mock('@/utils/transactionError', () => ({
  mapTransactionError: jest.fn(() => 'mapped error'),
}));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('@/utils/multisign/submit', () => ({ submitMultisignTx: jest.fn() }));
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn() },
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ pathname: '/create-transaction' }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    extensionInstalled: true,
    walletAddress: 'klv1wallet',
    setOpenDrawer: jest.fn(),
    wallet: {
      signTransaction: jest.fn(async () => ({})),
      broadcastTransactions: jest.fn(async () => ['hash']),
    },
  }),
}));
jest.mock('@/contexts/contract/modals', () => ({
  useModal: () => ({
    setWarningOpen: mockSetWarningOpen,
    setShowPayloadOpen: jest.fn(),
  }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: [{ elementId: 0 }],
    totalFees: 0,
    selectedContractType: 'TransferContract',
  }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedBuild = buildTransaction as jest.Mock;
const mockedGet = api.get as jest.Mock;

const FAILED = { data: null, error: 'request failed' };

// What the API answers per route from now on; the real react-query stores it.
let accounts: Record<string, any> = {};
let assetInfo: any = null;

let context: IContractContext;
let client: QueryClient;
let root: Root;

const Capture: React.FC = () => {
  context = useContract();
  return null;
};

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};

const mount = async () => {
  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <ContractProvider>
          <Capture />
        </ContractProvider>
      </QueryClientProvider>,
    );
  });
  await settle();
};

const refetch = async () => {
  await act(async () => {
    await client.refetchQueries({ queryKey: ['assetsList'] });
  });
  await settle();
};

// The asset ids every picker on the page reads.
const listed = () =>
  (client.getQueryData(['assetsList']) as { assetId: string }[]).map(
    item => item.assetId,
  );

const holding = (...ids: string[]) => ({
  data: {
    account: {
      balance: 1000,
      assets: Object.fromEntries(ids.map(id => [id, { balance: 5 }])),
    },
  },
  error: '',
});

beforeEach(() => {
  jest.useFakeTimers();
  mockSetWarningOpen.mockReset();
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  accounts = { klv1wallet: holding('TKN') };
  assetInfo = null;
  mockedGet
    .mockReset()
    .mockImplementation(
      async ({ route, query }: { route: string; query?: any }) => {
        if (route.startsWith('address/')) {
          return accounts[route.slice(8)] ?? FAILED;
        }
        if (route === 'assets/list') {
          const ids: string[] = query.asset.split(',');
          return (
            assetInfo ?? {
              data: { assets: ids.map(assetId => ({ assetId })) },
              error: '',
            }
          );
        }
        return { data: { asset: {} }, error: '' };
      },
    );
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the asset list after a failed load', () => {
  it('keeps the loaded list when the account request of a refetch fails', async () => {
    await mount();
    expect(listed()).toEqual(['KLV', 'TKN']);

    accounts.klv1wallet = FAILED;
    await refetch();

    expect(listed()).toEqual(['KLV', 'TKN']);
  });

  it('keeps the loaded list when the asset request of a refetch fails', async () => {
    await mount();
    expect(listed()).toEqual(['KLV', 'TKN']);

    assetInfo = FAILED;
    await refetch();

    expect(listed()).toEqual(['KLV', 'TKN']);
  });

  it('keeps the list and warns on the loaded balance when the refetch of the send fails', async () => {
    await mount();
    accounts.klv1wallet = FAILED;

    await act(async () => {
      await context.handleSubmit(
        { collection: 'TKN', amount: 9, receiver: 'klv1other' },
        '',
        'TransferContract',
        0,
      );
    });
    await settle();

    expect(listed()).toEqual(['KLV', 'TKN']);
    expect(mockSetWarningOpen).toHaveBeenCalledWith(true);
    expect(mockedBuild).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });

  it('replaces the list when a refetch loads other holdings', async () => {
    await mount();
    expect(listed()).toEqual(['KLV', 'TKN']);

    accounts.klv1wallet = holding('NEW');
    await refetch();

    expect(listed()).toEqual(['KLV', 'NEW']);
  });

  it('does not answer with the list of another account', async () => {
    await mount();
    expect(listed()).toEqual(['KLV', 'TKN']);

    act(() => context.setSenderAccount('klv1other'));
    await settle();

    expect(listed()).toEqual([]);
  });

  it('lists what a first load could read when its asset request fails', async () => {
    assetInfo = FAILED;
    await mount();

    expect(listed()).toEqual(['KLV']);
  });

  it('answers with an empty list when the first account request fails', async () => {
    accounts.klv1wallet = FAILED;
    await mount();

    expect(listed()).toEqual([]);
    expect(await context.getAssets()).toEqual([]);
  });
});
