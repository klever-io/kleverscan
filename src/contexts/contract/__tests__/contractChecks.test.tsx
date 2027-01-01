import { ContractProvider, IContractContext, useContract } from '..';
import {
  buildTransaction,
  getType,
  precisionParse,
} from '@/components/Contract/utils';
import api from '@/services/api';
import { mapTransactionError } from '@/utils/transactionError';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockAssets: any[] = [];
let mockTotalFees = 0;
let mockRoyalties: Record<string, any> = {};
// The fee in the fee asset once its pool is loaded; null while it is not.
let mockPoolFees: { totalFees: number; kda: string; precision: number } | null =
  null;
const mockSetWarningOpen = jest.fn();

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
  getType: jest.fn(),
  precisionParse: jest.fn(),
}));

jest.mock('@/components/Contract/MultiContract', () => ({
  sumAllRoyaltiesFees: jest.fn(() => mockRoyalties),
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
// refetch runs the query function, as react-query does.
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryFn }: { queryFn: () => Promise<unknown> }) => ({
    data: mockAssets,
    refetch: async () => ({ data: await queryFn() }),
  }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    extensionInstalled: true,
    walletAddress: 'klv1wallet',
    setOpenDrawer: jest.fn(),
    wallet: { signTransaction: jest.fn(), broadcastTransactions: jest.fn() },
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
    queue: mockQueue,
    totalFees: mockTotalFees,
    selectedContractType: 'TransferContract',
    // Without a pool the real one answers with the KLV figures.
    getEstimatedFees: () =>
      mockPoolFees ?? { totalFees: mockTotalFees, kda: 'KLV', precision: 6 },
  }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedBuild = buildTransaction as jest.Mock;
const mockedGetType = getType as jest.Mock;
const mockedPrecisionParse = precisionParse as jest.Mock;
const mockedGet = api.get as jest.Mock;
const mockedMapError = mapTransactionError as jest.Mock;
const mockedToastError = toast.error as jest.Mock;

// TXType numbers of @klever/connect, for the tests that depend on the type.
const WITHDRAW = 8;
const ASSET_TRIGGER = 11;
const VOTE = 14;
const BUY = 17;
const DEPOSIT = 23;
const SMART_CONTRACT = 63;

let context: IContractContext;
let root: Root;
let mockQueue: { elementId: number }[] = [];
let submitted = 0;

const Capture: React.FC = () => {
  context = useContract();
  return null;
};

const mountProvider = () =>
  act(() => {
    root.render(
      <ContractProvider>
        <Capture />
      </ContractProvider>,
    );
  });

// Each call is the next form of a queue of queueLength items.
const submit = async (
  values: any,
  contractType = 'TransferContract',
  queueLength = 1,
) => {
  mockQueue = Array.from({ length: queueLength }, (_, elementId) => ({
    elementId,
  }));
  mountProvider(); // re-render to pick up the mocks
  await act(async () => {
    await context.handleSubmit(
      values,
      '',
      contractType,
      submitted++ % queueLength,
    );
  });
};

const warned = () => mockSetWarningOpen.mock.calls.length > 0;

// What the API answers for the wallet from now on, without fetching it yet.
const serveAccount = (getAccount: () => any, response?: any) =>
  mockedGet.mockImplementation(async ({ route }: { route: string }) => {
    if (route === 'address/klv1wallet') {
      return response || { data: { account: getAccount() }, error: '' };
    }
    if (route === 'assets/list') {
      const assets = Object.keys(getAccount()?.assets ?? {});
      return { data: { assets: assets.map(assetId => ({ assetId })) } };
    }
    return { data: { account: { Nonce: 0 }, assets: [] }, error: '' };
  });

// The account as the list on screen shows it: a refetch confirms the list.
const listedAccount = () => ({
  balance: mockAssets.find(item => item.assetId === 'KLV')?.balance ?? 0,
  assets: Object.fromEntries(mockAssets.map(item => [item.assetId, item])),
});

const accountFetches = () =>
  mockedGet.mock.calls.filter(([{ route }]) => route.startsWith('address/'))
    .length;

// Loads an account through getAssets, as the page does before a submit.
const fetchAccount = async (account: any, response?: any) => {
  serveAccount(() => account, response);
  mountProvider();
  await act(async () => {
    await context.getAssets();
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  mockAssets = [];
  mockTotalFees = 0;
  mockRoyalties = {};
  mockPoolFees = null;
  mockSetWarningOpen.mockReset();
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedGetType.mockReset().mockReturnValue(0);
  mockedPrecisionParse.mockReset();
  mockedGet.mockReset();
  mockedMapError.mockClear();
  mockedToastError.mockClear();
  const container = document.createElement('div');
  root = createRoot(container);
  mockQueue = [];
  submitted = 0;
  mountProvider();
  act(() => context.setSenderAccount('klv1wallet'));
  serveAccount(listedAccount);
});

afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

const parsedPayload = () => mockedPrecisionParse.mock.calls[0][0];

describe('parseKda (through handleSubmit)', () => {
  it('moves collection to kda', async () => {
    await submit({ collection: 'TKN', amount: 1 });
    expect(parsedPayload()).toEqual({ kda: 'TKN', amount: 1 });
  });

  it('appends collectionAssetId to kda and drops the field', async () => {
    await submit({ collection: 'NFT-1', collectionAssetId: 5 });
    expect(parsedPayload()).toEqual({ kda: 'NFT-1/5' });
  });

  it('drops a falsy collectionAssetId without appending it', async () => {
    await submit({ collection: 'NFT-1', collectionAssetId: 0 });
    expect(parsedPayload()).toEqual({ kda: 'NFT-1' });
  });

  it('turns kda into assetId for AssetTrigger and Sell only', async () => {
    await submit({ collection: 'TKN' }, 'AssetTriggerContract');
    await submit({ collection: 'TKN' }, 'SellContract');
    await submit({ collection: 'TKN' }, 'FreezeContract');
    expect(mockedPrecisionParse.mock.calls[0][0]).toEqual({ assetId: 'TKN' });
    expect(mockedPrecisionParse.mock.calls[1][0]).toEqual({ assetId: 'TKN' });
    expect(mockedPrecisionParse.mock.calls[2][0]).toEqual({ kda: 'TKN' });
  });

  it('passes the contract type to precisionParse', async () => {
    await submit({ amount: 1 }, 'VoteContract');
    expect(mockedPrecisionParse.mock.calls[0][1]).toBe('VoteContract');
  });

  it('reports an asset ID without a collection and builds nothing', async () => {
    await submit({ collectionAssetId: 5, amount: 1 });
    expect(mockedMapError.mock.calls[0][0]).toEqual(
      new Error('Select a collection before entering an asset ID'),
    );
    expect(mockedToastError).toHaveBeenCalledWith('mapped error');
    expect(mockedPrecisionParse).not.toHaveBeenCalled();
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('builds COLL/5 when the asset ID comes with its collection', async () => {
    await submit({ collection: 'COLL', collectionAssetId: 5 });
    expect(mockedBuild.mock.calls[0][0][0].payload).toEqual({ kda: 'COLL/5' });
    expect(mockedPrecisionParse).toHaveBeenCalledTimes(1);
  });
});

describe('a payload precisionParse refuses (through handleSubmit)', () => {
  it('toasts the reason, builds nothing and lifts the loading overlay', async () => {
    const refusal = new Error('Pack price 1.123 has too many decimals');
    mockedPrecisionParse.mockRejectedValueOnce(refusal);
    await submit({ collection: 'TKN' }, 'ConfigITOContract');
    expect(mockedMapError.mock.calls[0][0]).toBe(refusal);
    expect(mockedToastError).toHaveBeenCalledWith('mapped error');
    expect(mockedBuild).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });
});

describe('amountAndFeesGreaterThanBalance (through formSend)', () => {
  it('sends when the KLV amount is within the balance', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 1000000 }];
    await submit({ amount: 900000 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns and does not build when the KLV amount exceeds the balance', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 1000000 }];
    await submit({ amount: 2000000 });
    expect(mockSetWarningOpen).toHaveBeenCalledWith(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('adds the total fees to the KLV cost', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 1000000 }];
    mockTotalFees = 0.2;
    await submit({ amount: 900000 });
    expect(warned()).toBe(true);
  });

  it('adds amounts of items without kda together under KLV', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 1000000 }];
    await submit({ amount: 600000 }, 'TransferContract', 2);
    await submit({ amount: 600000 }, 'TransferContract', 2);
    expect(warned()).toBe(true);
  });

  it('adds the amounts of two items with the same KDA together', async () => {
    mockAssets = [{ assetId: 'TKN', balance: 1000 }];
    await submit({ collection: 'TKN', amount: 600 }, 'TransferContract', 2);
    await submit({ collection: 'TKN', amount: 600 }, 'TransferContract', 2);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends a single KDA item that is within the balance', async () => {
    mockAssets = [{ assetId: 'TKN', balance: 1000 }];
    await submit({ collection: 'TKN', amount: 600 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns when the fetched balance is 0 and an amount is needed', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 0 } } });
    mockAssets = [{ assetId: 'TKN', balance: 0 }];
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('does not warn on a balance of 0 when the amount is 0', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 0 } } });
    mockAssets = [{ assetId: 'TKN', balance: 0 }];
    await submit({ collection: 'TKN', amount: 0 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns for an asset missing from the fetched account', async () => {
    await fetchAccount({ balance: 1000000, assets: {} });
    mockAssets = [{ assetId: 'KLV', balance: 1000000 }];
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('does not warn for a missing asset before the account is fetched', async () => {
    mockAssets = [];
    await submit({ amount: 5 });
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(2);
  });

  it('does not take a failed account fetch for an empty account', async () => {
    await fetchAccount(null, { data: null, error: 'request failed' });
    mockAssets = [];
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('does not judge a sender by the account of another sender', async () => {
    await fetchAccount({ balance: 1000000, assets: {} });
    mockAssets = [];
    act(() => context.setSenderAccount('klv1other'));
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(false);
  });

  it('judges the wallet account when no sender account is set', async () => {
    await fetchAccount({ balance: 0, assets: {} });
    mockAssets = [];
    mockTotalFees = 0.2;
    act(() => context.setSenderAccount(''));
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('warns for a fee when the fetched KLV balance is exactly 0', async () => {
    await fetchAccount({ balance: 0, assets: {} });
    mockAssets = [];
    mockTotalFees = 0.2;
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  const payFeeIn = async (assetId: string, balance: number) => {
    await fetchAccount({ balance: 0, assets: { [assetId]: { balance } } });
    mockAssets = [];
    mockTotalFees = 0.2;
    context.kdaFee.current = { value: assetId, precision: 2 } as any;
  };

  it('does not charge the fee to KLV when another asset pays it', async () => {
    // 0.07 * 10 ** 2 is 7.000000000000001 as a float
    await payFeeIn('TKN', 7);
    mockPoolFees = { totalFees: 0.07, kda: 'TKN', precision: 2 };
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns when the fee is one unit above the balance of the asset that pays it', async () => {
    await payFeeIn('TKN', 6);
    mockPoolFees = { totalFees: 0.07, kda: 'TKN', precision: 2 };
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('adds the fee to an amount of the asset that pays it', async () => {
    await payFeeIn('TKN', 51);
    mockPoolFees = { totalFees: 0.07, kda: 'TKN', precision: 2 };
    await submit({ collection: 'TKN', amount: 45 });
    expect(warned()).toBe(true);
  });

  it.each([
    ['is not loaded yet', null],
    [
      'is the pool of another asset',
      { totalFees: 9, kda: 'OTHER', precision: 2 },
    ],
  ])(
    'counts no fee for the fee asset while its pool %s',
    async (_label, poolFees) => {
      await payFeeIn('TKN', 1);
      mockPoolFees = poolFees;
      await submit({ receiver: 'klv1other' });
      expect(warned()).toBe(false);
      expect(mockedBuild).toHaveBeenCalledTimes(1);
    },
  );

  it('leaves a fee asset that is a single NFT unchecked', async () => {
    await payFeeIn('COLL/5', 1);
    mockPoolFees = { totalFees: 9, kda: 'COLL/5', precision: 2 };
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(false);
  });

  it('does not let a rounding hair in the fee exceed an equal balance', async () => {
    // 2.007 * 10 ** 6 is 2007000.0000000002 as a float
    mockAssets = [{ assetId: 'KLV', balance: 2007000 }];
    mockTotalFees = 2.007;
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(false);
  });

  it('warns when the fee is one unit above the balance', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 2006999 }];
    mockTotalFees = 2.007;
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(true);
  });

  it('does not count the amount of a Mint as KLV', async () => {
    mockedGetType.mockReturnValue(ASSET_TRIGGER);
    await fetchAccount({ balance: 1000, assets: {} });
    mockAssets = [{ assetId: 'KLV', balance: 1000 }];
    await submit(
      { collection: 'TKN', triggerType: 0, amount: 5000 },
      'AssetTriggerContract',
    );
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('does not count a later Vote in the queue as KLV', async () => {
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'KFI', buckets: [{ balance: 5000 }] },
    ];
    await submit({ amount: 1 }, 'TransferContract', 2);
    mockedGetType.mockReturnValue(VOTE);
    await submit({ amount: 5000 }, 'VoteContract', 2);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('counts a Deposit under its currency, not under the pool asset', async () => {
    mockedGetType.mockReturnValue(DEPOSIT);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'POOL', balance: 100 },
    ];
    await submit(
      { collection: 'POOL', currencyId: 'KLV', amount: 500 },
      'DepositContract',
    );
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns when a Deposit exceeds the balance of its currency', async () => {
    mockedGetType.mockReturnValue(DEPOSIT);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'POOL', balance: 5000 },
    ];
    await submit(
      { collection: 'POOL', currencyId: 'KLV', amount: 2000 },
      'DepositContract',
    );
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('does not count a Withdraw, which pays the sender', async () => {
    mockedGetType.mockReturnValue(WITHDRAW);
    await fetchAccount({ balance: 100, assets: { POOL: { balance: 100 } } });
    mockAssets = [
      { assetId: 'KLV', balance: 100 },
      { assetId: 'POOL', balance: 100 },
    ];
    await submit(
      { collection: 'POOL', currencyId: 'KLV', amount: 500, withdrawType: 1 },
      'WithdrawContract',
    );
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('counts the price of a market Buy under its currency', async () => {
    mockedGetType.mockReturnValue(BUY);
    mockAssets = [
      { assetId: 'KLV', balance: 100 },
      { assetId: 'TKN', balance: 1000 },
    ];
    await submit({ buyType: 1, currencyId: 'TKN', amount: 500 }, 'BuyContract');
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns when the price of a market Buy exceeds its currency', async () => {
    mockedGetType.mockReturnValue(BUY);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'TKN', balance: 400 },
    ];
    await submit({ buyType: 1, currencyId: 'TKN', amount: 500 }, 'BuyContract');
    expect(warned()).toBe(true);
  });

  const itoBuy = async (currencyAmount: unknown, currencyId = 'TKN') => {
    mockedGetType.mockReturnValue(BUY);
    await fetchAccount({ balance: 100, assets: { TKN: { balance: 40 } } });
    mockAssets = [{ assetId: 'KLV', balance: 100 }];
    await submit(
      { buyType: 0, currencyId, amount: 500, currencyAmount },
      'BuyContract',
    );
  };

  it('does not count the amount of an ITO Buy, which is what is bought', async () => {
    await itoBuy(40);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns when an ITO Buy pays more than the balance of its currency', async () => {
    await itoBuy(41);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it.each([[undefined], [0], [-5], [NaN], [Infinity], ['41']])(
    'does not guess the price of an ITO Buy with currency amount %p',
    async currencyAmount => {
      await itoBuy(currencyAmount);
      expect(warned()).toBe(false);
      expect(mockedBuild).toHaveBeenCalledTimes(1);
    },
  );

  it('leaves an ITO Buy paid in a single NFT unchecked', async () => {
    await itoBuy(41, 'COLL/5');
    expect(warned()).toBe(false);
  });

  it('leaves the transfer of a single NFT unchecked', async () => {
    await fetchAccount({ balance: 1000, assets: { 'NFT-1': { balance: 3 } } });
    mockAssets = [{ assetId: 'NFT-1', balance: 3 }];
    await submit({ collection: 'NFT-1', collectionAssetId: 5, amount: 1 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, false],
    [-5, false],
    [NaN, false],
    [Infinity, false],
    [2 ** 53 + 2, true],
  ])('amount %p from a form: warning %p, no throw', async (amount, warns) => {
    await fetchAccount({ balance: 1000, assets: {} });
    mockAssets = [{ assetId: 'KLV', balance: 1000 }];
    await submit({ amount });
    expect(warned()).toBe(warns);
    expect(mockedBuild).toHaveBeenCalledTimes(warns ? 0 : 1);
  });

  it('adds royalty fees on top of the amount of the same asset', async () => {
    mockAssets = [{ assetId: 'TKN', balance: 1000 }];
    mockRoyalties = { TKN: { totalFee: '0.5', precision: 2 } };
    await submit({ collection: 'TKN', amount: 980 });
    expect(warned()).toBe(true);
  });

  it('does not let a rounding hair in a royalty exceed an equal balance', async () => {
    // Number('0.07') * 10 ** 2 is 7.000000000000001 as a float
    mockAssets = [
      { assetId: 'KLV', balance: 5000000 },
      { assetId: 'TKN', balance: 7 },
    ];
    mockRoyalties = { TKN: { totalFee: '0.07', precision: 2 } };
    await submit({ amount: 1 });
    expect(warned()).toBe(false);
  });

  it('warns when a royalty is one unit above the balance', async () => {
    mockAssets = [
      { assetId: 'KLV', balance: 5000000 },
      { assetId: 'TKN', balance: 7 },
    ];
    mockRoyalties = { TKN: { totalFee: '0.08', precision: 2 } };
    await submit({ amount: 1 });
    expect(warned()).toBe(true);
  });

  it('checks a royalty fee for an asset that has no amount of its own', async () => {
    mockAssets = [
      { assetId: 'KLV', balance: 5000000 },
      { assetId: 'TKN', balance: 40 },
    ];
    mockRoyalties = { TKN: { totalFee: '0.5', precision: 2 } };
    await submit({ amount: 1 });
    expect(warned()).toBe(true);
  });

  it('for type 14 compares the KFI amount with the summed bucket balances', async () => {
    mockedGetType.mockReturnValue(14);
    mockAssets = [
      { assetId: 'KFI', buckets: [{ balance: 60 }, { balance: 30 }] },
    ];
    await submit({ amount: 90 }, 'DelegateContract');
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('for type 14 warns when the buckets hold less than the amount', async () => {
    mockedGetType.mockReturnValue(14);
    mockAssets = [
      { assetId: 'KFI', buckets: [{ balance: 60 }, { balance: 30 }] },
    ];
    await submit({ amount: 91 }, 'DelegateContract');
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('for type 14 warns when there is no KFI asset at all', async () => {
    mockedGetType.mockReturnValue(14);
    mockAssets = [];
    await submit({ amount: 1 }, 'DelegateContract');
    expect(warned()).toBe(true);
  });
});

describe('a second look before the balance warning', () => {
  it('does not warn when the asset was funded since the last fetch', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 0 } } });
    mockAssets = [{ assetId: 'TKN', balance: 0 }];
    serveAccount(() => ({ balance: 1000000, assets: { TKN: { balance: 9 } } }));
    const before = accountFetches();
    await submit({ collection: 'TKN', amount: 5 });
    expect(accountFetches() - before).toBe(1);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('does not warn when the asset arrived in the wallet since the last fetch', async () => {
    await fetchAccount({ balance: 1000000, assets: {} });
    serveAccount(() => ({ balance: 1000000, assets: { TKN: { balance: 5 } } }));
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('refetches once and warns when the balance is still too low', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 0 } } });
    serveAccount(() => ({ balance: 1000000, assets: { TKN: { balance: 4 } } }));
    const before = accountFetches();
    await submit({ collection: 'TKN', amount: 5 });
    expect(accountFetches() - before).toBe(1);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('does not refetch when the amount is within the balance', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 9 } } });
    const before = accountFetches();
    await submit({ collection: 'TKN', amount: 5 });
    expect(accountFetches() - before).toBe(0);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns on the fetched balance when the refetch answers without an account', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 0 } } });
    serveAccount(() => null, { data: null, error: 'request failed' });
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('warns on the fetched balance when the refetch request throws', async () => {
    await fetchAccount({ balance: 1000000, assets: { TKN: { balance: 0 } } });
    mockedGet.mockRejectedValue(new Error('network down'));
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });

  it('sends without a warning when a listed balance cannot be confirmed', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 1000000 }];
    serveAccount(() => null, { data: null, error: 'request failed' });
    await submit({ amount: 2000000 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('for type 14 does not warn when KFI was frozen since the last fetch', async () => {
    mockedGetType.mockReturnValue(VOTE);
    mockAssets = [];
    serveAccount(() => ({
      balance: 1000,
      assets: { KFI: { balance: 0, buckets: [{ balance: 5 }] } },
    }));
    await submit({ amount: 5 }, 'VoteContract');
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('keeps a queue locked while the balances are refetched', async () => {
    mockAssets = [{ assetId: 'KLV', balance: 1000 }];
    let answer: () => void = () => undefined;
    const held = new Promise<void>(resolve => (answer = resolve));
    mockedGet.mockImplementation(async () => {
      await held;
      return { data: { account: { balance: 1000, assets: {} } }, error: '' };
    });
    await submit({ amount: 600 }, 'TransferContract', 2);
    await submit({ amount: 600 }, 'TransferContract', 2);
    expect(context.txLoading).toBe(true);
    expect(warned()).toBe(false);

    await act(async () => {
      answer();
      jest.advanceTimersByTime(0);
    });
    expect(warned()).toBe(true);
    expect(context.txLoading).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });
});

describe('balances per sender', () => {
  it('judges by the fetched balance, not by a higher balance in a list of another account', async () => {
    await fetchAccount({ balance: 1000, assets: { TKN: { balance: 0 } } });
    mockAssets = [{ assetId: 'TKN', balance: 1000 }];
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('does not warn off a lower balance in a list of another account', async () => {
    await fetchAccount({ balance: 1000, assets: { TKN: { balance: 1000 } } });
    mockAssets = [{ assetId: 'TKN', balance: 3 }];
    const before = accountFetches();
    await submit({ collection: 'TKN', amount: 5 });
    expect(accountFetches() - before).toBe(0);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('keeps the balances of the sender when an answer for the previous sender arrives late', async () => {
    const accounts: Record<string, any> = {
      klv1wallet: { balance: 1000, assets: { TKN: { balance: 1000 } } },
      klv1other: { balance: 1000, assets: { TKN: { balance: 0 } } },
    };
    mockedGet.mockImplementation(async ({ route }: { route: string }) =>
      route.startsWith('address/')
        ? { data: { account: accounts[route.slice(8)] }, error: '' }
        : { data: { assets: [] }, error: '' },
    );
    mountProvider();
    const getAssetsOfWallet = context.getAssets;
    act(() => context.setSenderAccount('klv1other'));
    await act(async () => {
      await context.getAssets();
      await getAssetsOfWallet();
    });
    await submit({ collection: 'TKN', amount: 5 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });
});

describe('amounts a smart contract call or a burn takes from the sender', () => {
  const invoke = (callValue: any) => {
    mockedGetType.mockReturnValue(SMART_CONTRACT);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'TKN', balance: 50 },
    ];
    return submit({ scType: 0, callValue }, 'SmartContract');
  };

  const trigger = (triggerType: number, amount: unknown) => {
    mockedGetType.mockReturnValue(ASSET_TRIGGER);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'TKN', balance: 50 },
    ];
    return submit(
      { collection: 'TKN', triggerType, amount },
      'AssetTriggerContract',
    );
  };

  it('warns when a call value exceeds the balance of its asset', async () => {
    await invoke({ KLV: 1001 });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends a call value that is within the balance', async () => {
    await invoke({ KLV: 1000 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('warns when the second of two call values exceeds its balance', async () => {
    await invoke({ KLV: 1000, TKN: 51 });
    expect(warned()).toBe(true);
  });

  it('sends two call values that are each within their balance', async () => {
    await invoke({ KLV: 1000, TKN: 50 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('adds the fee to a KLV call value', async () => {
    mockTotalFees = 0.000001;
    await invoke({ KLV: 1000 });
    expect(warned()).toBe(true);
  });

  it.each([
    [0, false],
    [-5, false],
    [NaN, false],
    [Infinity, false],
    ['5000', false],
    [2 ** 53 + 2, true],
  ])('call value %p: warning %p, no throw', async (units, warns) => {
    await invoke({ KLV: units });
    expect(warned()).toBe(warns);
    expect(mockedBuild).toHaveBeenCalledTimes(warns ? 0 : 1);
  });

  it('warns when a Burn exceeds the balance the sender holds', async () => {
    await trigger(1, 51);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends a Burn that is within the balance the sender holds', async () => {
    await trigger(1, 50);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Mint', 0],
    ['Wipe', 2],
  ])('does not count the amount of a %s', async (_name, triggerType) => {
    await trigger(triggerType, 5000);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, false],
    [-5, false],
    [NaN, false],
    [Infinity, false],
    ['5000', false],
    [2 ** 53 + 2, true],
  ])('Burn amount %p: warning %p, no throw', async (amount, warns) => {
    await trigger(1, amount);
    expect(warned()).toBe(warns);
    expect(mockedBuild).toHaveBeenCalledTimes(warns ? 0 : 1);
  });
});

describe('a queue with a Vote', () => {
  const queueOf = async (vote: number, transfer: number, voteFirst = true) => {
    const sendVote = async () => {
      mockedGetType.mockReturnValue(VOTE);
      await submit({ amount: vote }, 'VoteContract', 2);
    };
    const sendTransfer = async () => {
      mockedGetType.mockReturnValue(0);
      await submit({ amount: transfer }, 'TransferContract', 2);
    };
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'KFI', buckets: [{ balance: 60 }] },
    ];
    await (voteFirst ? sendVote() : sendTransfer());
    await (voteFirst ? sendTransfer() : sendVote());
  };

  it('warns for [Vote, KLV transfer above the balance]', async () => {
    await queueOf(10, 5000);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('warns for [KLV transfer above the balance, Vote]', async () => {
    await queueOf(10, 5000, false);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends [Vote, KLV transfer] when both are within reach', async () => {
    await queueOf(60, 1000);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('still warns for a Vote above its buckets when the rest is affordable', async () => {
    await queueOf(61, 1);
    expect(warned()).toBe(true);
  });

  it('warns for a Vote second in the queue that is above its buckets', async () => {
    await queueOf(61, 1, false);
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends a Vote second in the queue that its buckets cover exactly', async () => {
    await queueOf(60, 1, false);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  const twoVotes = async (first: number, second: number) => {
    mockedGetType.mockReturnValue(VOTE);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'KFI', buckets: [{ balance: 60 }] },
    ];
    await submit({ amount: first }, 'VoteContract', 2);
    await submit({ amount: second }, 'VoteContract', 2);
  };

  it('warns when the second of two Votes is above the buckets', async () => {
    await twoVotes(10, 61);
    expect(warned()).toBe(true);
  });

  it('judges each Vote on its own and does not add the votes up', async () => {
    await twoVotes(40, 40);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('counts the fee for a Vote alone', async () => {
    mockedGetType.mockReturnValue(VOTE);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'KFI', buckets: [{ balance: 60 }] },
    ];
    mockTotalFees = 0.002;
    await submit({ amount: 10 }, 'VoteContract');
    expect(warned()).toBe(true);
  });

  it('does not warn for a Vote alone within its buckets and its fee', async () => {
    mockedGetType.mockReturnValue(VOTE);
    mockAssets = [
      { assetId: 'KLV', balance: 1000 },
      { assetId: 'KFI', buckets: [{ balance: 60 }] },
    ];
    mockTotalFees = 0.001;
    await submit({ amount: 60 }, 'VoteContract');
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });
});
