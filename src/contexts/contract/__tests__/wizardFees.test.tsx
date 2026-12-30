import { ContractProvider, IContractContext, useContract } from '..';
import {
  buildTransaction,
  getType,
  precisionParse,
} from '@/components/Contract/utils';
import api from '@/services/api';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockAssets: any[] = [];
// What the app-wide queue holds while a wizard sends: not the wizard's.
let mockTotalFees = 0;
let mockRoyalties: Record<string, any> = {};
let mockPoolFees: { totalFees: number; kda: string; precision: number } | null =
  null;
// KApp fee per contract type in whole KLV; a type without one is not known.
let mockKappFees: Record<string, number> = {};
let mockFeePerByte = 0;
const mockSetWarningOpen = jest.fn();
import { toast } from 'react-toastify';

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
  useRouter: () => ({ pathname: '/create-asset' }),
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
    wallet: {
      signTransaction: jest.fn(),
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
    totalFees: mockTotalFees,
    selectedContractType: 'TransferContract',
    getEstimatedFees: () =>
      mockPoolFees ?? { totalFees: mockTotalFees, kda: 'KLV', precision: 6 },
  }),
}));
// As the real one: a type without a fee parameter gives NaN.
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({
    getKappFee: (contractType: string) => mockKappFees[contractType] ?? NaN,
    bandwidthFeeMultiplier: mockFeePerByte,
  }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedBuild = buildTransaction as jest.Mock;
const mockedGetType = getType as jest.Mock;
const mockedPrecisionParse = precisionParse as jest.Mock;
const mockedGet = api.get as jest.Mock;

// A type whose payload spends no amount of its own.
const NOT_SPENDING = 1;
const KLV = 10 ** 6;

let context: IContractContext;
let root: Root;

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

// A wizard names no queue item.
const wizardSubmit = async (contractType: string, metadata = '') => {
  mountProvider(); // re-render to pick up the mocks
  await act(async () => {
    await context.handleSubmit({ name: 'Invented' }, metadata, contractType);
  });
};

const queueSubmit = async (contractType = 'TransferContract') => {
  mountProvider();
  await act(async () => {
    await context.handleSubmit({ name: 'Invented' }, '', contractType, 0);
  });
};

const dialogOpened = () => mockSetWarningOpen.mock.calls.length > 0;
const toldTooLittle = () =>
  (toast.error as jest.Mock).mock.calls.some(([text]) =>
    /not have enough balance/.test(String(text)),
  );
// A queue form warns in its dialog; a wizard has none and says it in a toast.
const warned = () => dialogOpened() || toldTooLittle();

const holding = (klv: number, other: Record<string, number> = {}) => {
  mockAssets = [
    { assetId: 'KLV', balance: klv },
    ...Object.entries(other).map(([assetId, balance]) => ({
      assetId,
      balance,
    })),
  ];
};

// The account as the list on screen shows it: a refetch confirms the list.
const listedAccount = () => ({
  balance: mockAssets.find(item => item.assetId === 'KLV')?.balance ?? 0,
  assets: Object.fromEntries(mockAssets.map(item => [item.assetId, item])),
});

beforeEach(() => {
  mockAssets = [];
  mockTotalFees = 0;
  mockRoyalties = {};
  mockPoolFees = null;
  mockKappFees = { TransferContract: 2, CreateAssetContract: 20000 };
  mockFeePerByte = 0;
  mockSetWarningOpen.mockReset();
  (toast.error as jest.Mock).mockReset();
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedGetType.mockReset().mockReturnValue(NOT_SPENDING);
  mockedPrecisionParse.mockReset();
  mockedGet.mockReset();
  root = createRoot(document.createElement('div'));
  mountProvider();
  act(() => context.setSenderAccount('klv1wallet'));
  mockedGet.mockImplementation(async ({ route }: { route: string }) => {
    if (route === 'address/klv1wallet') {
      return { data: { account: listedAccount() }, error: '' };
    }
    if (route === 'assets/list') {
      return {
        data: { assets: mockAssets.map(({ assetId }) => ({ assetId })) },
      };
    }
    return { data: { account: { Nonce: 0 }, assets: [] }, error: '' };
  });
});

afterEach(() => {
  act(() => root.unmount());
});

describe('the balance check of a wizard, which sends outside the queue', () => {
  it('warns below the fee of its own contract, whatever the queue would cost', async () => {
    mockTotalFees = 2.001;
    holding(5000 * KLV);

    await wizardSubmit('CreateAssetContract');

    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('says so at once and leaves nothing behind for a later form to send', async () => {
    holding(5000 * KLV);

    await wizardSubmit('CreateAssetContract');

    expect(toldTooLittle()).toBe(true);
    expect(dialogOpened()).toBe(false);
    await act(async () => {
      await context.formSend();
    });
    expect(JSON.stringify(mockedBuild.mock.calls)).not.toContain('Invented');
  });

  it('does not warn for a cheap contract while the queue holds a dear one', async () => {
    mockKappFees = { ConfigITOContract: 2, CreateAssetContract: 20000 };
    mockTotalFees = 20000.001;
    holding(100 * KLV);

    await wizardSubmit('ConfigITOContract');

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['warns one unit below', 1001015, true],
    ['does not warn at exactly', 1001016, false],
  ])(
    '%s its KApp fee plus the bandwidth of its own data',
    async (_label, balance, expected) => {
      // 1 KLV + (4 bytes + the 250 of a transaction) at 0.000004 KLV a byte.
      mockKappFees = { CreateAssetContract: 1 };
      mockFeePerByte = 0.000004;
      holding(balance);

      await wizardSubmit('CreateAssetContract', 'abcd');

      expect(warned()).toBe(expected);
    },
  );

  it('does not add a royalty the queue still holds', async () => {
    mockKappFees = { ConfigITOContract: 2 };
    mockRoyalties = { KLV: { totalFee: '9000', precision: 6 } };
    holding(100 * KLV);

    await wizardSubmit('ConfigITOContract');

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('claims no fee while the fee of its type is not known', async () => {
    mockKappFees = {};
    mockFeePerByte = NaN;
    mockTotalFees = 200;
    holding(100 * KLV);

    await wizardSubmit('CreateAssetContract');

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('leaves the fee out when it is paid in another asset, where only the queue has a figure', async () => {
    context.kdaFee.current = { value: 'TST-AAAA', precision: 2 } as any;
    mockPoolFees = { totalFees: 50, kda: 'TST-AAAA', precision: 2 };
    holding(1, { 'TST-AAAA': 100 });

    await wizardSubmit('CreateAssetContract');

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });
});

describe('the balance check of a form of the queue', () => {
  it('still adds the fee of the queue', async () => {
    mockTotalFees = 200;
    holding(100 * KLV);

    await queueSubmit();

    expect(warned()).toBe(true);
  });

  it('still adds the fee of the queue in another asset', async () => {
    context.kdaFee.current = { value: 'TST-AAAA', precision: 2 } as any;
    mockPoolFees = { totalFees: 50, kda: 'TST-AAAA', precision: 2 };
    holding(100 * KLV, { 'TST-AAAA': 100 });

    await queueSubmit();

    expect(warned()).toBe(true);
  });

  it('opens no warning when its popup closed while the balance was looked up again', async () => {
    mockTotalFees = 9000;
    holding(100 * KLV);
    let answer: (value: unknown) => void = () => {};
    const held = new Promise(resolve => {
      answer = resolve;
    });
    let hold = false;
    const listed = { data: { account: listedAccount() }, error: '' };
    mockedGet.mockImplementation(async ({ route }: { route: string }) => {
      if (route !== 'address/klv1wallet') {
        return { data: { account: { Nonce: 0 }, assets: [] }, error: '' };
      }
      // Held: the fresh lookup the check waits for.
      return hold ? held.then(() => listed) : listed;
    });

    mountProvider();
    let sending: Promise<void> = Promise.resolve();
    await act(async () => {
      hold = true;
      sending = context.handleSubmit(
        { name: 'Invented' },
        '',
        'TransferContract',
        0,
      );
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    act(() => context.resetFormsData());
    await act(async () => {
      answer(undefined);
      await sending;
    });

    expect(dialogOpened()).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  const account = (klv: number) => ({
    data: {
      account: {
        balance: klv,
        assets: { KLV: { assetId: 'KLV', balance: klv } },
      },
    },
    error: '',
  });
  // An answer the account cannot be read from: the list on screen is all
  // there is, before the lookup and after it.
  const NOT_LOADED = { data: { account: {} }, error: '' };

  // Too little is listed; the lookup the check waits for is held, then
  // answers with `after`.
  const submitWhileLookedUp = async (
    closePopup: boolean,
    before: unknown = account(100 * KLV),
    after: unknown = account(10000 * KLV),
  ) => {
    mockTotalFees = 9000;
    holding(100 * KLV);
    let answer: (value: unknown) => void = () => {};
    const held = new Promise(resolve => {
      answer = resolve;
    });
    let hold = false;
    mockedGet.mockImplementation(async ({ route }: { route: string }) => {
      if (route === 'assets/list') {
        return { data: { assets: [{ assetId: 'KLV' }] } };
      }
      if (route !== 'address/klv1wallet') {
        return { data: { account: { Nonce: 0 }, assets: [] }, error: '' };
      }
      return hold ? held.then(() => after) : before;
    });

    // A new sender: nothing an earlier test fetched is known for it.
    act(() => context.setSenderAccount(''));
    mountProvider();
    act(() => context.setSenderAccount('klv1wallet'));
    await act(async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    mountProvider();
    let sending: Promise<void> = Promise.resolve();
    await act(async () => {
      hold = true;
      sending = context.handleSubmit(
        { name: 'Invented' },
        '',
        'TransferContract',
        0,
      );
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    if (closePopup) act(() => context.resetFormsData());
    await act(async () => {
      answer(undefined);
      await sending;
    });
  };

  it('sends nothing when its popup closed while the balance was looked up again and found enough', async () => {
    await submitWhileLookedUp(true);

    expect(warned()).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends nothing when its popup closed while a lookup ran that could not read the account', async () => {
    await submitWhileLookedUp(true, NOT_LOADED, NOT_LOADED);

    expect(warned()).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends a form that is still open when the lookup could not read the account', async () => {
    await submitWhileLookedUp(false, NOT_LOADED, NOT_LOADED);

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('sends a form that is still open when the balance looked up again is enough', async () => {
    await submitWhileLookedUp(false);

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mockedBuild.mock.calls)).toContain('Invented');
  });

  it('adds the royalties of the queue again after a wizard sent', async () => {
    mockKappFees = { ConfigITOContract: 2 };
    mockRoyalties = { KLV: { totalFee: '9000', precision: 6 } };
    holding(100 * KLV);
    await wizardSubmit('ConfigITOContract');
    expect(warned()).toBe(false);

    await queueSubmit();

    expect(warned()).toBe(true);
  });
});
