import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import {
  CheckSubmitError,
  submitCheck,
} from '@/services/requests/contractValidator';
import { broadcastTXandCheckStatus } from '@/utils/transaction';
import {
  checkSubmitErrorMessage,
  dropsPendingPayment,
  formatWait,
  useContractCheck,
} from '../contractCheck';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const WALLET_A = `klv1${'a'.repeat(58)}`;
const WALLET_B = `klv1${'b'.repeat(58)}`;
const CONTRACT = `klv1${'c'.repeat(58)}`;
const FILE_SHA256 = 'f'.repeat(64);

const wallet = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
  signMessage: jest.fn(),
};

const extensionState = {
  wallet,
  walletAddress: WALLET_A,
  connectExtension: jest.fn(),
  extensionInstalled: true,
};

jest.mock('@/contexts/extension', () => ({
  useExtension: () => extensionState,
}));

jest.mock('@/services/requests/contractValidator', () => ({
  ...jest.requireActual('@/services/requests/contractValidator'),
  submitCheck: jest.fn(),
  fetchWalletChecks: jest.fn(),
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

jest.mock('@/utils/transaction', () => ({
  broadcastTXandCheckStatus: jest.fn(),
}));

jest.mock('@/utils/contractCheckMessage', () => ({
  ...jest.requireActual('@/utils/contractCheckMessage'),
  sha256Hex: jest.fn(async () => 'f'.repeat(64)),
}));

jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, refetch: jest.fn() }),
}));

jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const mockSubmitCheck = submitCheck as jest.MockedFunction<typeof submitCheck>;
const mockBroadcast = broadcastTXandCheckStatus as jest.MockedFunction<
  typeof broadcastTXandCheckStatus
>;

type Hook = ReturnType<typeof useContractCheck>;
const hook: { current: Hook | null } = { current: null };

function Probe() {
  hook.current = useContractCheck();
  return null;
}

let root: Root;

const rerender = async () => {
  await act(async () => {
    root.render(<Probe />);
  });
};

const fillForm = async (ksc = '0.45.0') => {
  await act(async () => {
    hook.current!.setContractAddress(CONTRACT);
    hook.current!.setKscVersion(ksc);
    hook.current!.setRustVersion('1.80.0');
    hook.current!.setFile(new File(['zip'], 'project.zip'));
  });
};

const submit = async () => {
  await act(async () => {
    await hook.current!.handleCheck({
      preventDefault: () => {},
    } as React.FormEvent);
  });
};

const submittedPayments = () =>
  mockSubmitCheck.mock.calls.map(([params]) => ({
    txHash: params.paymentTxHash,
    payer: params.walletAddress,
  }));

let paymentCount = 0;

beforeEach(async () => {
  jest.clearAllMocks();
  paymentCount = 0;
  extensionState.walletAddress = WALLET_A;
  wallet.buildTransaction.mockResolvedValue({});
  wallet.signTransaction.mockResolvedValue({});
  wallet.signMessage.mockResolvedValue({ toBase64: () => 'c2ln' });
  mockBroadcast.mockImplementation(async () => {
    paymentCount += 1;
    return { status: 'success', hash: `hash${paymentCount}` } as Awaited<
      ReturnType<typeof broadcastTXandCheckStatus>
    >;
  });
  mockSubmitCheck.mockResolvedValue({ jobId: 1, message: 'check queued' });
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      validation: {
        receiver_address: WALLET_B,
        transfer_value: 1_000_000,
        asset_id: 'KLV',
      },
    }),
  }) as unknown as typeof fetch;

  root = createRoot(document.createElement('div'));
  await rerender();
  await fillForm();
});

afterEach(() => {
  act(() => root.unmount());
});

describe('useContractCheck', () => {
  it('pays, signs the check message and submits it with the payer headers', async () => {
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(wallet.signMessage).toHaveBeenCalledWith(
      expect.stringMatching(
        new RegExp(
          `^Submit check for contract ${CONTRACT} payment hash1 file ${FILE_SHA256} ksc 0\\.45\\.0 rust 1\\.80\\.0 wasmopt  at \\d+$`,
        ),
      ),
    );
    expect(mockSubmitCheck).toHaveBeenCalledWith(
      expect.objectContaining({
        contractAddress: CONTRACT,
        fileSha256Hex: FILE_SHA256,
        paymentTxHash: 'hash1',
        walletAddress: WALLET_A,
        signature: 'c2ln',
      }),
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('pays again for the next check after a successful one', async () => {
    await submit();
    await submit();

    expect(submittedPayments().map(p => p.txHash)).toEqual(['hash1', 'hash2']);
  });

  it.each([
    [429, new CheckSubmitError('rate limited', 429, { retryAfterSeconds: 30 })],
    [401, new CheckSubmitError('invalid wallet signature', 401)],
    [400, new CheckSubmitError('invalid project', 400, { detail: 'bad zip' })],
    [502, new CheckSubmitError('Upstream validator request failed', 502)],
  ])('reuses the payment, signing again, after a %s', async (_, error) => {
    mockSubmitCheck.mockRejectedValueOnce(error);

    await submit();
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(wallet.signMessage).toHaveBeenCalledTimes(2);
    expect(submittedPayments().map(p => p.txHash)).toEqual(['hash1', 'hash1']);
  });

  it.each([
    [409, new CheckSubmitError('payment already used', 409)],
    [403, new CheckSubmitError('payment sent by another wallet', 403)],
  ])('drops the payment and pays again after a %s', async (_, error) => {
    mockSubmitCheck.mockRejectedValueOnce(error);

    await submit();
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(submittedPayments().map(p => p.txHash)).toEqual(['hash1', 'hash2']);
  });

  it('keeps the payment when signing the check is rejected', async () => {
    wallet.signMessage.mockRejectedValueOnce(new Error('rejected'));

    await submit();
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(submittedPayments()).toEqual([{ txHash: 'hash1', payer: WALLET_A }]);
  });

  it("lets another wallet pay fresh and keeps the first wallet's pending payment", async () => {
    mockSubmitCheck.mockRejectedValueOnce(
      new CheckSubmitError('rate limited', 429),
    );
    await submit();

    extensionState.walletAddress = WALLET_B;
    await rerender();
    await submit();

    extensionState.walletAddress = WALLET_A;
    await rerender();
    await submit();

    expect(submittedPayments()).toEqual([
      { txHash: 'hash1', payer: WALLET_A },
      { txHash: 'hash2', payer: WALLET_B },
      { txHash: 'hash1', payer: WALLET_A },
    ]);
  });

  it('rejects a version with a space before paying', async () => {
    await fillForm('0.45 .0');

    await submit();

    expect(toast.error).toHaveBeenCalledWith(
      'KSC and Rust versions must not contain spaces',
    );
    expect(wallet.buildTransaction).not.toHaveBeenCalled();
    expect(mockSubmitCheck).not.toHaveBeenCalled();
  });
});

describe('checkSubmitErrorMessage', () => {
  it('shows the reason of a 400 and that the payment is kept', () => {
    const message = checkSubmitErrorMessage(
      new CheckSubmitError('invalid project', 400, {
        detail: 'Cargo.toml contains local path dependencies',
      }),
    );
    expect(message).toContain(
      'invalid project: Cargo.toml contains local path dependencies',
    );
    expect(message).toContain('Your payment is kept');
  });

  it('shows the wait of a 429', () => {
    expect(
      checkSubmitErrorMessage(
        new CheckSubmitError('rate limited', 429, { retryAfterSeconds: 90 }),
      ),
    ).toContain('Try again in 2 minutes.');
  });

  it('falls back to the message of other errors', () => {
    expect(checkSubmitErrorMessage(new Error('network down'))).toBe(
      'network down',
    );
    expect(checkSubmitErrorMessage('boom')).toBe('Validation failed');
  });
});

describe('dropsPendingPayment', () => {
  it.each([
    [403, true],
    [409, true],
    [400, false],
    [401, false],
    [429, false],
  ])('for a %s answers %s', (statusCode, expected) => {
    expect(
      dropsPendingPayment(new CheckSubmitError('x', statusCode as number)),
    ).toBe(expected);
  });

  it('keeps the payment for errors that are not from the validator', () => {
    expect(dropsPendingPayment(new Error('network down'))).toBe(false);
  });
});

describe('formatWait', () => {
  it.each([
    [1, '1 second'],
    [45, '45 seconds'],
    [60, '1 minute'],
    [61, '2 minutes'],
  ])('formats %s seconds as %s', (seconds, expected) => {
    expect(formatWait(seconds)).toBe(expected);
  });
});
