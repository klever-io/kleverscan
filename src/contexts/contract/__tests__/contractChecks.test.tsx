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
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockAssets, refetch: jest.fn() }),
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
    queue: [],
    totalFees: mockTotalFees,
    selectedContractType: 'TransferContract',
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

let context: IContractContext;
let root: Root;

const Capture: React.FC = () => {
  context = useContract();
  return null;
};

const submit = async (
  values: any,
  contractType = 'TransferContract',
  queueLength = 1,
) => {
  act(() => context.setShowAdvancedOpts(v => !v)); // re-render to pick up the mocks
  await act(async () => {
    await context.handleSubmit(values, '', contractType, queueLength);
  });
};

const warned = () => mockSetWarningOpen.mock.calls.length > 0;

// Loads an account through getAssets, as the page does before a submit.
const fetchAccount = async (account: any, response?: any) => {
  mockedGet.mockImplementation(async ({ route }: { route: string }) =>
    route === 'address/klv1wallet'
      ? response || { data: { account }, error: '' }
      : { data: { account: { Nonce: 0 }, assets: [] }, error: '' },
  );
  act(() => context.setShowAdvancedOpts(v => !v));
  await act(async () => {
    await context.getAssets();
  });
};

beforeEach(() => {
  mockAssets = [];
  mockTotalFees = 0;
  mockRoyalties = {};
  mockSetWarningOpen.mockReset();
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedGetType.mockReset().mockReturnValue(0);
  mockedPrecisionParse.mockReset();
  mockedGet.mockReset();
  mockedMapError.mockClear();
  mockedToastError.mockClear();
  const container = document.createElement('div');
  root = createRoot(container);
  act(() => {
    root.render(
      <ContractProvider>
        <Capture />
      </ContractProvider>,
    );
  });
  act(() => context.setSenderAccount('klv1wallet'));
});

afterEach(() => {
  act(() => root.unmount());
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

  it('warns for a fee when the fetched KLV balance is exactly 0', async () => {
    await fetchAccount({ balance: 0, assets: {} });
    mockAssets = [];
    mockTotalFees = 0.2;
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('does not charge the fee to KLV when another asset pays it', async () => {
    await fetchAccount({ balance: 0, assets: {} });
    mockAssets = [];
    mockTotalFees = 0.2;
    context.kdaFee.current = { value: 'TKN' } as any;
    await submit({ receiver: 'klv1other' });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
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
    mockAssets = [{ assetId: 'KLV', balance: 1000 }];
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

  it('does not count the amount of an ITO Buy, which is what is bought', async () => {
    mockedGetType.mockReturnValue(BUY);
    await fetchAccount({ balance: 100, assets: {} });
    mockAssets = [{ assetId: 'KLV', balance: 100 }];
    await submit({ buyType: 0, currencyId: 'TKN', amount: 500 }, 'BuyContract');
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
