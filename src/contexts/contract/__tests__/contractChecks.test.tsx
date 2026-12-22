import { ContractProvider, IContractContext, useContract } from '..';
import {
  buildTransaction,
  getType,
  precisionParse,
} from '@/components/Contract/utils';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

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

beforeEach(() => {
  mockAssets = [];
  mockTotalFees = 0;
  mockRoyalties = {};
  mockSetWarningOpen.mockReset();
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedGetType.mockReset().mockReturnValue(0);
  mockedPrecisionParse.mockReset();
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

  it('lets the second item with the same KDA overwrite the first', async () => {
    // current behaviour, see F2
    mockAssets = [{ assetId: 'TKN', balance: 1000 }];
    await submit({ collection: 'TKN', amount: 600 }, 'TransferContract', 2);
    await submit({ collection: 'TKN', amount: 600 }, 'TransferContract', 2);
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('does not warn when the balance is 0', async () => {
    // current behaviour, see F3
    mockAssets = [{ assetId: 'KLV', balance: 0 }];
    await submit({ amount: 5 });
    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('does not warn for an asset missing from the list', async () => {
    mockAssets = [];
    await submit({ amount: 5 });
    expect(warned()).toBe(false);
  });

  it('adds royalty fees on top of the amount of the same asset', async () => {
    mockAssets = [{ assetId: 'TKN', balance: 1000 }];
    mockRoyalties = { TKN: { totalFee: '0.5', precision: 2 } };
    await submit({ collection: 'TKN', amount: 980 });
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
