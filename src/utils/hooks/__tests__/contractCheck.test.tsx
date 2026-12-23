import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import {
  CheckSubmitError,
  submitCheck,
} from '@/services/requests/contractValidator';
import { MULTISIGN_PENDING_PAYMENT_MESSAGE } from '@/utils/multisign';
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
const NOW = 1700000005000;
const NOW_WINDOW = 1699999920000;
const INVALID_PAYMENT = new CheckSubmitError(
  'transaction does not contain a valid validation payment',
  422,
);
const PAYMENT_NOT_FOUND = new CheckSubmitError(
  'payment transaction hash not found on the blockchain',
  422,
);
const PAYMENT_IN_USE = new CheckSubmitError(
  'payment transaction hash already used for a check',
  409,
);
const PAYMENT_EXHAUSTED = new CheckSubmitError(
  'payment transaction hash can no longer be used: it reached the limit of 3 failed checks, a new payment is required',
  409,
);
const ZIP_LIMIT_BYTES = 750 * 1024;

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
  toast: { error: jest.fn(), success: jest.fn(), warning: jest.fn() },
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

let projectFile: File;
let nowSpy: jest.SpyInstance | undefined;

const fillForm = async ({
  ksc = '0.45.0',
  rust = '1.80.0',
  wasmOpt = '',
  zipBytes = 3,
} = {}) => {
  projectFile = new File([new Uint8Array(zipBytes)], 'project.zip');
  await act(async () => {
    hook.current!.setContractAddress(CONTRACT);
    hook.current!.setKscVersion(ksc);
    hook.current!.setRustVersion(rust);
    hook.current!.setWasmOptVersion(wasmOpt);
    hook.current!.setFile(projectFile);
  });
};

const paymentResult = (hash: string) =>
  ({ status: 'success', hash }) as Awaited<
    ReturnType<typeof broadcastTXandCheckStatus>
  >;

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
    return paymentResult(`hash${paymentCount}`);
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
  nowSpy?.mockRestore();
  nowSpy = undefined;
  act(() => root.unmount());
});

describe('useContractCheck', () => {
  it('warns that the check was not submitted when the payment goes to Multisign', async () => {
    wallet.signTransaction.mockRejectedValueOnce(
      new Error('Failed to sign transaction: MULTISIG_PENDING'),
    );

    await submit();

    expect(toast.warning).toHaveBeenCalledWith(
      MULTISIGN_PENDING_PAYMENT_MESSAGE,
      { autoClose: false },
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(mockBroadcast).not.toHaveBeenCalled();
    expect(mockSubmitCheck).not.toHaveBeenCalled();
    expect(hook.current!.submitting).toBe(false);
    expect(hook.current!.statusText).toBeNull();
  });

  it('submits exactly the trimmed values it signed, in the current window', async () => {
    nowSpy = jest.spyOn(Date, 'now').mockReturnValue(NOW);
    await fillForm({ ksc: ' 0.45.0 ', rust: ' 1.80.0 ', wasmOpt: ' 119 ' });

    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(wallet.signMessage).toHaveBeenCalledWith(
      `Submit check for contract ${CONTRACT} payment hash1 file ${FILE_SHA256} ksc 0.45.0 rust 1.80.0 wasmopt 119 at ${NOW_WINDOW}`,
    );
    expect(mockSubmitCheck).toHaveBeenCalledWith({
      contractAddress: CONTRACT,
      file: projectFile,
      fileSha256Hex: FILE_SHA256,
      kscVersion: '0.45.0',
      rustVersion: '1.80.0',
      wasmOptVersion: '119',
      paymentTxHash: 'hash1',
      walletAddress: WALLET_A,
      signature: 'c2ln',
    });
    expect(toast.success).toHaveBeenCalled();
  });

  it('signs a retry in the window current at the retry', async () => {
    nowSpy = jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockSubmitCheck.mockRejectedValueOnce(
      new CheckSubmitError('rate limited', 429),
    );
    await submit();

    nowSpy.mockReturnValue(NOW + 120_000);
    await submit();

    const messages = wallet.signMessage.mock.calls.map(([message]) => message);
    expect(messages[0]).toMatch(new RegExp(` at ${NOW_WINDOW}$`));
    expect(messages[1]).toMatch(new RegExp(` at ${NOW_WINDOW + 120_000}$`));
  });

  it('stops before signing when the wallet changes after paying, and keeps the payment', async () => {
    mockBroadcast.mockImplementationOnce(async () => {
      extensionState.walletAddress = WALLET_B;
      flushSync(() => root.render(<Probe />));
      return paymentResult('hash1');
    });

    await submit();

    expect(wallet.signMessage).not.toHaveBeenCalled();
    expect(mockSubmitCheck).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining(`Connect ${WALLET_A} to submit the check`),
    );

    extensionState.walletAddress = WALLET_A;
    await rerender();
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(submittedPayments()).toEqual([{ txHash: 'hash1', payer: WALLET_A }]);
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
    ['422 for a payment not found yet', PAYMENT_NOT_FOUND],
  ])('reuses the payment, signing again, after a %s', async (_, error) => {
    mockSubmitCheck.mockRejectedValueOnce(error);

    await submit();
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(wallet.signMessage).toHaveBeenCalledTimes(2);
    expect(submittedPayments().map(p => p.txHash)).toEqual(['hash1', 'hash1']);
  });

  it.each([
    ['409 for a payment in use', PAYMENT_IN_USE],
    ['409 for a payment past its failed checks', PAYMENT_EXHAUSTED],
    [403, new CheckSubmitError('payment sent by another wallet', 403)],
    ['422 for an invalid payment', INVALID_PAYMENT],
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

  it('refuses a zip over 750 KiB before asking to pay', async () => {
    await fillForm({ zipBytes: ZIP_LIMIT_BYTES + 1 });
    const fetchesBefore = (global.fetch as jest.Mock).mock.calls.length;

    await submit();

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('over the 750 KiB limit'),
    );
    expect(global.fetch).toHaveBeenCalledTimes(fetchesBefore);
    expect(wallet.buildTransaction).not.toHaveBeenCalled();
    expect(wallet.signMessage).not.toHaveBeenCalled();
    expect(mockSubmitCheck).not.toHaveBeenCalled();
  });

  it('pays for a zip of exactly 750 KiB', async () => {
    await fillForm({ zipBytes: ZIP_LIMIT_BYTES });

    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(mockSubmitCheck).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('keeps a pending payment when the next zip is over the limit', async () => {
    mockSubmitCheck.mockRejectedValueOnce(
      new CheckSubmitError('rate limited', 429),
    );
    await submit();

    await fillForm({ zipBytes: ZIP_LIMIT_BYTES + 1 });
    await submit();
    expect(mockSubmitCheck).toHaveBeenCalledTimes(1);

    await fillForm();
    await submit();

    expect(wallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(submittedPayments().map(p => p.txHash)).toEqual(['hash1', 'hash1']);
  });

  it('rejects a version with a space before paying', async () => {
    await fillForm({ ksc: '0.45 .0' });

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

  it('tells the two 422 cases apart', () => {
    expect(checkSubmitErrorMessage(INVALID_PAYMENT)).toContain(
      'Submit again to pay for a new check.',
    );
    expect(checkSubmitErrorMessage(PAYMENT_NOT_FOUND)).toContain(
      'Wait a moment and submit again. Your payment is kept',
    );
  });

  it('tells a payment past its failed checks from a payment in use', () => {
    expect(checkSubmitErrorMessage(PAYMENT_EXHAUSTED)).toBe(
      'This payment can no longer be used: 3 checks paid with it failed, the most one payment allows. Submit again to pay for a new check.',
    );
    expect(checkSubmitErrorMessage(PAYMENT_IN_USE)).toBe(
      'This payment was already used for a check, which is listed in the history below. Submit again to pay for a new check.',
    );
  });

  it('uses the singular when one failed check is the limit', () => {
    expect(
      checkSubmitErrorMessage(
        new CheckSubmitError(
          'payment transaction hash can no longer be used: it reached the limit of 1 failed checks, a new payment is required',
          409,
        ),
      ),
    ).toBe(
      'This payment can no longer be used: 1 check paid with it failed, the most one payment allows. Submit again to pay for a new check.',
    );
  });

  it('explains a payment past its failed checks when the limit is missing from the message', () => {
    expect(
      checkSubmitErrorMessage(
        new CheckSubmitError(
          'payment transaction hash can no longer be used: a new payment is required',
          409,
        ),
      ),
    ).toBe(
      'This payment can no longer be used: too many checks paid with it failed. Submit again to pay for a new check.',
    );
  });

  it('keeps the in-use message for any other 409', () => {
    expect(
      checkSubmitErrorMessage(new CheckSubmitError('conflict', 409)),
    ).toContain('This payment was already used for a check');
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

  it('drops a 422 only for an invalid payment', () => {
    expect(dropsPendingPayment(INVALID_PAYMENT)).toBe(true);
    expect(dropsPendingPayment(PAYMENT_NOT_FOUND)).toBe(false);
    expect(dropsPendingPayment(new CheckSubmitError('other', 422))).toBe(false);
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
