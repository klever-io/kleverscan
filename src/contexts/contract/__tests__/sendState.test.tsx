import { ContractProvider, IContractContext, useContract } from '..';
import {
  buildTransaction,
  getType,
  precisionParse,
} from '@/components/Contract/utils';
import api from '@/services/api';
import getTransaction from '@/services/requests/transaction';
import { submitMultisignTx } from '@/utils/multisign/submit';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The list on screen, as react-query holds it.
let mockAssets: any[] = [];
let mockPathname = '/create-transaction';
let mockQueue: { elementId: number }[] = [{ elementId: 0 }];
const mockSetWarningOpen = jest.fn();
const mockSetShowPayloadOpen = jest.fn();
const mockSetKdaFeeAsset = jest.fn();
const mockWallet = {
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
  getType: jest.fn(),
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
jest.mock('@/services/requests/transaction', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn() },
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ pathname: mockPathname }),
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
    wallet: mockWallet,
  }),
}));
jest.mock('@/contexts/contract/modals', () => ({
  useModal: () => ({
    setWarningOpen: mockSetWarningOpen,
    setShowPayloadOpen: mockSetShowPayloadOpen,
  }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: mockQueue,
    totalFees: 0,
    selectedContractType: 'TransferContract',
    getEstimatedFees: () => ({ totalFees: 0, kda: 'KLV', precision: 6 }),
    setKdaFeeAsset: mockSetKdaFeeAsset,
  }),
}));
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => NaN, bandwidthFeeMultiplier: 0 }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedBuild = buildTransaction as jest.Mock;
const mockedGetType = getType as jest.Mock;
const mockedPrecisionParse = precisionParse as jest.Mock;
const mockedGet = api.get as jest.Mock;
const mockedLookup = getTransaction as unknown as jest.Mock;
const mockedMultisign = submitMultisignTx as jest.Mock;
const toastError = toast.error as jest.Mock;
const toastSuccess = toast.success as jest.Mock;

const TRANSFER = 0;
const WAITING = 'A transaction is still waiting in your wallet';
const MAYBE_SENT =
  'The transaction may have been sent. Check your account before sending it again.';
const FAILED = { data: null, error: 'request failed' };
const FEE_ASSET = { value: 'TST-AAAA', label: 'TST-AAAA', precision: 2 };

let context: IContractContext;
let root: Root;
// What the API answers for the wallet's account from now on.
let served: () => unknown = () => FAILED;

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

// A link inside the site: the provider stays mounted.
const navigate = (pathname: string) => {
  mockPathname = pathname;
  mountProvider();
};

const later = async () => {
  jest.advanceTimersByTime(0);
};

const hold = () => {
  let resolve: (value: unknown) => void = () => undefined;
  const promise = new Promise(done => (resolve = done));
  return { promise, resolve };
};

const account = (klv: number) => ({
  data: { account: { balance: klv, assets: {} } },
  error: '',
});

// The list on screen and the account behind it hold this much KLV.
const holding = (klv: number) => {
  mockAssets = [{ assetId: 'KLV', balance: klv }];
  served = () => account(klv);
  mountProvider();
};

// Loads the account through getAssets, as the page does before a submit.
const loadAccount = async () => {
  await act(async () => {
    await context.getAssets();
  });
};

const submit = async (values: any = { amount: 1 }, elementId?: number) => {
  await act(async () => {
    await context.handleSubmit(
      values,
      '',
      'TransferContract',
      elementId === undefined ? 0 : elementId,
    );
  });
};

// Starts a submit and returns once it waits for the network or the wallet.
const startSubmit = async (values: any) => {
  let pending: Promise<void> = Promise.resolve();
  await act(async () => {
    pending = context.handleSubmit(values, '', 'TransferContract', 0);
    await later();
  });
  return pending;
};

const finish = (pending: Promise<void>, release: () => void) =>
  act(async () => {
    release();
    await pending;
  });

const warned = () =>
  mockSetWarningOpen.mock.calls.some(([open]) => open === true);
const sentContracts = () =>
  mockedBuild.mock.calls.flatMap(([contracts]) => contracts);

beforeEach(() => {
  jest.useFakeTimers();
  mockAssets = [];
  mockPathname = '/create-transaction';
  mockQueue = [{ elementId: 0 }];
  served = () => FAILED;
  mockSetWarningOpen.mockReset();
  mockSetShowPayloadOpen.mockReset();
  mockSetKdaFeeAsset.mockReset();
  mockWallet.signTransaction.mockReset().mockResolvedValue({});
  mockWallet.broadcastTransactions.mockReset().mockResolvedValue(['sent']);
  toastError.mockReset();
  toastSuccess.mockReset();
  // As the real one: an empty list of contracts builds nothing.
  mockedBuild.mockReset().mockImplementation(async (contracts: unknown[]) => {
    if (!contracts.length) throw 'empty contracts';
    return { txHash: 'h', result: {} };
  });
  mockedGetType.mockReset().mockReturnValue(TRANSFER);
  mockedPrecisionParse.mockReset();
  mockedMultisign
    .mockReset()
    .mockResolvedValue({ ok: true, message: 'handed over' });
  mockedLookup.mockReset().mockResolvedValue({
    data: null,
    error: 'cannot find transaction in database',
    code: 'not_found',
  });
  mockedGet
    .mockReset()
    .mockImplementation(
      async ({ route, service }: { route: string; service?: unknown }) => {
        // The node's account of another sender, read for its nonce.
        if (service !== undefined) {
          return { data: { account: { Nonce: 4 } }, error: '' };
        }
        if (route === 'address/klv1wallet') return served();
        if (route.startsWith('address/')) return FAILED;
        if (route === 'assets/list') return { data: { assets: [] } };
        return { data: { asset: {} }, error: '' };
      },
    );
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  root = createRoot(document.createElement('div'));
  mountProvider();
});

afterEach(() => {
  act(() => root.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('a submit while a send is in flight', () => {
  it('says so and still warns when Enter comes again during the balance reload', async () => {
    holding(1000);
    const reload = hold();
    served = () => reload.promise;
    const first = await startSubmit({ amount: 2000 });
    expect(context.txLoading).toBe(true);

    await submit({ amount: 2000 });
    expect(toastError).toHaveBeenCalledWith(WAITING);

    await finish(first, () => reload.resolve(account(1000)));
    expect(warned()).toBe(true);
    expect(context.txLoading).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('says so and keeps what was collected when the send button comes again during the reload', async () => {
    holding(1000);
    const reload = hold();
    served = () => reload.promise;
    const first = await startSubmit({ amount: 2000 });

    await act(async () => {
      await context.submitForms();
    });
    expect(toastError).toHaveBeenCalledWith(WAITING);
    expect(toastError).toHaveBeenCalledTimes(1);

    await finish(first, () => reload.resolve(account(1000)));
    expect(warned()).toBe(true);
    expect(context.txLoading).toBe(false);
  });

  it('refuses a submit with a message while the wallet signs, after Escape lowered the overlay', async () => {
    holding(10 ** 9);
    const signing = hold();
    mockWallet.signTransaction.mockReturnValueOnce(signing.promise);
    const first = await startSubmit({ amount: 1, receiver: 'klv1first' });
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
    // Escape in a dialog of the form: the overlay goes, the wallet still signs.
    act(() => context.resetFormsData());
    expect(context.txLoading).toBe(false);

    await submit({ amount: 2, receiver: 'klv1second' });

    expect(toastError).toHaveBeenCalledWith(WAITING);
    expect(context.txLoading).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);

    await finish(first, () => signing.resolve({}));
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);
  });

  it('sends the next submit without that message once the earlier send has finished', async () => {
    holding(10 ** 9);
    await submit({ amount: 1, receiver: 'klv1first' });

    await submit({ amount: 2, receiver: 'klv1second' });

    expect(toastError).not.toHaveBeenCalled();
    expect(mockedBuild).toHaveBeenCalledTimes(2);
    expect(mockedBuild.mock.calls[1][0]).toEqual([
      { type: TRANSFER, payload: { amount: 2, receiver: 'klv1second' } },
    ]);
  });

  it('lowers the overlay when the form that asked is gone after the reload', async () => {
    holding(1000);
    const reload = hold();
    served = () => reload.promise;
    const first = await startSubmit({ amount: 2000 });
    // Its popup closed; the overlay is up again when the reload answers.
    act(() => context.resetFormsData());
    act(() => context.setTxLoading(true));

    await finish(first, () => reload.resolve(account(1000)));

    expect(context.txLoading).toBe(false);
    expect(warned()).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });
});

describe('a form that closes while its transaction is prepared', () => {
  const FIRST = { amount: 1, receiver: 'klv1first' };

  const holdBuild = () => {
    const building = hold();
    mockedBuild.mockReturnValueOnce(building.promise);
    return () => building.resolve({ txHash: 'h', result: {} });
  };

  const holdNonce = () => {
    act(() => context.setSenderAccount('klv1other'));
    const nonce = hold();
    const answer = mockedGet.getMockImplementation() as (
      request: unknown,
    ) => Promise<unknown>;
    mockedGet.mockImplementation(async (request: { service?: unknown }) =>
      request.service === undefined ? answer(request) : nonce.promise,
    );
    return () => nonce.resolve({ data: { account: { Nonce: 4 } }, error: '' });
  };

  const STEPS: [string, () => () => void][] = [
    ['the transaction was built', holdBuild],
    ['the nonce of another sender was read', holdNonce],
  ];

  // Its popup closed; the overlay is up again when the held step answers.
  const close = () => {
    act(() => context.resetFormsData());
    act(() => context.setTxLoading(true));
  };

  it.each(STEPS)(
    'asks the wallet for nothing when it closed while %s',
    async (_label, holdStep) => {
      holding(10 ** 9);
      const release = holdStep();
      const first = await startSubmit(FIRST);
      close();

      await finish(first, release);

      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
      expect(context.txLoading).toBe(false);
    },
  );

  it.each(STEPS)(
    'signs and broadcasts once when it is still open after %s',
    async (_label, holdStep) => {
      holding(10 ** 9);
      const release = holdStep();
      const first = await startSubmit(FIRST);
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();

      await finish(first, release);

      expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
      expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);
      expect(context.txLoading).toBe(false);
    },
  );

  it('hands nothing to the multisig submit when it closed while the transaction was built', async () => {
    holding(10 ** 9);
    context.isMultisig.current = true;
    const release = holdBuild();
    const first = await startSubmit(FIRST);
    close();

    await finish(first, release);

    expect(mockedMultisign).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });

  it('hands it to the multisig submit when it is still open once the transaction is built', async () => {
    holding(10 ** 9);
    context.isMultisig.current = true;
    const release = holdBuild();
    const first = await startSubmit(FIRST);
    expect(mockedMultisign).not.toHaveBeenCalled();

    await finish(first, release);

    expect(mockedMultisign).toHaveBeenCalledTimes(1);
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
  });
});

describe('a submit whose values are still parsed', () => {
  const FIRST = { amount: 1, receiver: 'klv1first' };
  const SECOND = { amount: 2, receiver: 'klv1second' };

  // The pending submit is wrapped: returned bare, the caller would wait for it.
  const submitWithHeldParse = async (values: any, elementId = 0) => {
    const parsing = hold();
    mockedPrecisionParse.mockReturnValueOnce(parsing.promise);
    const submit = { pending: Promise.resolve() };
    await act(async () => {
      submit.pending = context.handleSubmit(
        values,
        '',
        'TransferContract',
        elementId,
      );
      await later();
    });
    return { submit, parsed: () => parsing.resolve(undefined) };
  };

  it('builds nothing when its form closed before the values were parsed', async () => {
    holding(10 ** 9);
    const { submit, parsed } = await submitWithHeldParse(FIRST);
    expect(mockedPrecisionParse).toHaveBeenCalledTimes(1);
    act(() => context.resetFormsData());

    await finish(submit.pending, parsed);

    expect(mockedBuild).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });

  it('sends a form that is still open once its values are parsed', async () => {
    holding(10 ** 9);
    const { submit, parsed } = await submitWithHeldParse(FIRST);
    expect(mockedBuild).not.toHaveBeenCalled();

    await finish(submit.pending, parsed);

    expect(sentContracts()).toEqual([{ type: TRANSFER, payload: FIRST }]);
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
  });

  it('opens no payload dialog when its form closed before the values were parsed', async () => {
    holding(10 ** 9);
    context.showPayload.current = true;
    const { submit, parsed } = await submitWithHeldParse(FIRST);
    act(() => context.resetFormsData());

    await finish(submit.pending, parsed);

    expect(mockSetShowPayloadOpen).not.toHaveBeenCalled();
    expect(context.payload).toEqual({});
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('opens the payload dialog for a form that is still open once its values are parsed', async () => {
    holding(10 ** 9);
    context.showPayload.current = true;
    const { submit, parsed } = await submitWithHeldParse(FIRST);
    expect(mockSetShowPayloadOpen).not.toHaveBeenCalled();

    await finish(submit.pending, parsed);

    expect(mockSetShowPayloadOpen).toHaveBeenCalledWith(true);
    expect(context.payload).toEqual([
      { type: TRANSFER, payload: FIRST, metadata: '' },
    ]);
  });

  it('is not sent a second time when the send of an earlier submit of the same form ended first', async () => {
    holding(10 ** 9);
    const slow = hold();
    mockedPrecisionParse
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(slow.promise);
    const second = { pending: Promise.resolve() };
    await act(async () => {
      void context.handleSubmit(FIRST, '', 'TransferContract', 0);
      second.pending = context.handleSubmit(FIRST, '', 'TransferContract', 0);
      await later();
    });
    await act(later);
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);

    await finish(second.pending, () => slow.resolve(undefined));

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);
    expect(context.txLoading).toBe(false);
  });

  it('builds one transaction for a queue of two whose values were parsed at the same time', async () => {
    mockQueue = [{ elementId: 0 }, { elementId: 1 }];
    holding(10 ** 9);
    const first = await submitWithHeldParse(FIRST, 0);
    const second = await submitWithHeldParse(SECOND, 1);
    expect(mockedPrecisionParse).toHaveBeenCalledTimes(2);

    await finish(second.submit.pending, second.parsed);
    expect(mockedBuild).not.toHaveBeenCalled();
    await finish(first.submit.pending, first.parsed);

    expect(sentContracts()).toEqual([
      { type: TRANSFER, payload: FIRST },
      { type: TRANSFER, payload: SECOND },
    ]);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
  });
});

describe('a balance reload that does not load the account', () => {
  it('warns on the balance it knew when the reload answers without an account', async () => {
    holding(1000);
    await loadAccount();
    served = () => FAILED;

    await submit({ amount: 2000 });

    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });

  it('warns on the balance it knew when the reload request throws', async () => {
    holding(1000);
    await loadAccount();
    served = () => {
      throw new Error('network down');
    };

    await submit({ amount: 2000 });

    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('tells a wizard there is not enough on the balance it knew', async () => {
    holding(1000);
    await loadAccount();
    served = () => FAILED;

    await act(async () => {
      await context.handleSubmit({ amount: 2000 }, '', 'TransferContract');
    });

    expect(toastError).toHaveBeenCalledWith(
      'You do not have enough balance for this transaction and its fee.',
    );
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends without a warning when no balance of the sender was ever loaded', async () => {
    holding(1000);
    served = () => FAILED;

    await submit({ amount: 2000 });

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('sends without a warning when the reload shows the balance is enough now', async () => {
    holding(1000);
    await loadAccount();
    served = () => account(5000);

    await submit({ amount: 2000 });

    expect(warned()).toBe(false);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });
});

describe('a balance warning left open on the create-transaction page', () => {
  const OLD = { amount: 2000, receiver: 'klv1old' };

  const warnOnPage = async () => {
    holding(1000);
    await submit(OLD);
    expect(warned()).toBe(true);
    mockSetWarningOpen.mockClear();
  };

  const continueAnyway = () =>
    act(async () => {
      context.ignoreCheckAmount.current = true;
      await context.formSend();
    });

  it('is closed and holds nothing to send once the page is left', async () => {
    await warnOnPage();

    navigate('/account/[account]');
    expect(mockSetWarningOpen).toHaveBeenCalledWith(false);
    // The payload dialog would send the same old transaction on Confirm.
    expect(mockSetShowPayloadOpen).toHaveBeenCalledWith(false);
    await continueAnyway();

    expect(sentContracts()).toEqual([]);
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
  });

  it('stays armed while the page stays: Continue anyway sends it', async () => {
    await warnOnPage();

    // A query change renders the page again.
    mountProvider();
    expect(mockSetWarningOpen).not.toHaveBeenCalled();
    await continueAnyway();

    expect(sentContracts()).toEqual([{ type: TRANSFER, payload: OLD }]);
  });
});

describe('the options an earlier form set in Advanced options', () => {
  const FRESH = {
    sender: 'klv1wallet',
    permID: 0,
    kdaFee: undefined,
    showPayload: false,
    isMultisig: false,
    downloadJSON: false,
    signTxMultiSign: false,
  };
  const CHOSEN = {
    sender: 'klv1other',
    permID: 3,
    kdaFee: 'TST-AAAA',
    showPayload: true,
    isMultisig: true,
    downloadJSON: true,
    signTxMultiSign: true,
  };

  const choose = () => {
    act(() => {
      context.setSenderAccount('klv1other');
      context.setPermID(3);
    });
    context.kdaFee.current = FEE_ASSET as any;
    context.showPayload.current = true;
    context.isMultisig.current = true;
    context.downloadJSON.current = true;
    context.signTxMultiSign.current = true;
  };

  const options = () => ({
    sender: context.senderAccount,
    permID: context.permID,
    kdaFee: context.kdaFee.current?.value,
    showPayload: context.showPayload.current,
    isMultisig: context.isMultisig.current,
    downloadJSON: context.downloadJSON.current,
    signTxMultiSign: context.signTxMultiSign.current,
  });

  const start = () => act(() => (context as any).resetSendOptions());

  it('are all back at their start after a reset, the fee estimate too', () => {
    choose();
    expect(options()).toEqual(CHOSEN);

    start();

    expect(options()).toEqual(FRESH);
    expect(mockSetKdaFeeAsset).toHaveBeenCalledWith(null);
  });

  it('do not reach the send of the form that starts after them', async () => {
    holding(10 ** 9);
    choose();

    start();
    await submit({ amount: 1 });

    expect(mockSetShowPayloadOpen).not.toHaveBeenCalled();
    expect(mockedBuild.mock.calls[0][2]).toEqual({
      kdaFee: undefined,
      permID: 0,
      nonce: undefined,
      sender: 'klv1wallet',
    });
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);
  });

  it('apply to the send when they are chosen after the start', async () => {
    holding(10 ** 9);
    start();
    act(() => {
      context.setSenderAccount('klv1other');
      context.setPermID(3);
    });
    context.kdaFee.current = FEE_ASSET as any;

    await submit({ amount: 1 });

    expect(mockedBuild.mock.calls[0][2]).toEqual({
      kdaFee: 'TST-AAAA',
      permID: 3,
      nonce: 4,
      sender: 'klv1other',
    });
  });

  it('show the payload when that is switched on after the start', async () => {
    holding(10 ** 9);
    start();
    context.showPayload.current = true;

    await submit({ amount: 1 });

    expect(mockSetShowPayloadOpen).toHaveBeenCalledWith(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('are reset when the create-transaction page is entered', () => {
    navigate('/assets');
    choose();

    navigate('/create-transaction');

    expect(options()).toEqual(FRESH);
  });

  it('stay while the page they were chosen on renders again', () => {
    choose();

    mountProvider();

    expect(options()).toEqual(CHOSEN);
    expect(mockSetKdaFeeAsset).not.toHaveBeenCalled();
  });
});

describe('a broadcast that fails', () => {
  const failBroadcast = (reason: string) =>
    mockWallet.broadcastTransactions.mockRejectedValueOnce(
      new Error(`Failed to broadcast transactions: ${reason}`),
    );

  beforeEach(() => holding(10 ** 9));

  it.each([
    'Failed to fetch',
    'NetworkError when attempting to fetch resource.',
    'Load failed',
    'timeout of 30000ms exceeded',
    'Unexpected token < in JSON at position 0',
    'Unknown error',
  ])(
    'without an answer of the node (%s) says it may have been sent',
    async reason => {
      failBroadcast(reason);

      await submit();

      expect(mockedLookup).toHaveBeenCalledWith('h');
      expect(toastError).toHaveBeenCalledTimes(1);
      expect(toastError).toHaveBeenCalledWith(MAYBE_SENT);
      expect(toastSuccess).not.toHaveBeenCalled();
      expect(context.txHash).toBeNull();
      expect(context.txLoading).toBe(false);
    },
  );

  it('reports success when the transaction is found on the chain after all', async () => {
    failBroadcast('Failed to fetch');
    mockedLookup.mockResolvedValue({
      data: { transaction: { hash: 'h' } },
      error: '',
    });

    await submit();

    expect(context.txHash).toBe('h');
    expect(toastSuccess).toHaveBeenCalledWith(
      'Transaction broadcast successfully',
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it('does not take another transaction in the answer for this one', async () => {
    failBroadcast('Failed to fetch');
    mockedLookup.mockResolvedValue({
      data: { transaction: { hash: 'another' } },
      error: '',
    });

    await submit();

    expect(context.txHash).toBeNull();
    expect(toastError).toHaveBeenCalledWith(MAYBE_SENT);
  });

  it('says it may have been sent when the lookup fails as well', async () => {
    failBroadcast('Failed to fetch');
    mockedLookup.mockRejectedValue(new Error('network down'));

    await submit();

    expect(context.txHash).toBeNull();
    expect(toastError).toHaveBeenCalledWith(MAYBE_SENT);
  });

  it.each([
    'insufficient funds, kda: KLV, wanted 5, have 1',
    'lowerNonceInTx',
    'invalid signature threshold',
  ])('stays a failure when the node refuses it (%s)', async reason => {
    failBroadcast(reason);

    await submit();

    expect(mockedLookup).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith('mapped error');
    expect(context.txHash).toBeNull();
  });

  it('stays a failure when the wallet does not sign, whatever its message', async () => {
    mockWallet.signTransaction.mockRejectedValueOnce(
      new Error('Failed to sign transaction: timeout'),
    );

    await submit();

    expect(mockedLookup).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('mapped error');
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
  });

  it('takes the hash of the answer when the broadcast succeeds', async () => {
    await submit();

    expect(mockedLookup).not.toHaveBeenCalled();
    expect(context.txHash).toBe('sent');
    expect(toastError).not.toHaveBeenCalled();
  });
});
