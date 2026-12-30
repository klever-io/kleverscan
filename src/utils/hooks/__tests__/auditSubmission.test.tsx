import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { MULTISIGN_PENDING_PAYMENT_MESSAGE } from '@/utils/multisign';
import { useAuditSubmission } from '../auditSubmission';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockWallet = { buildTransaction: jest.fn(), signTransaction: jest.fn() };

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ wallet: mockWallet }),
}));

jest.mock('@/components/SmartContracts/ContractVerification/utils', () => ({
  isSafeUrl: () => true,
}));

jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
}));

jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));

const hook: { current: ReturnType<typeof useAuditSubmission> | null } = {
  current: null,
};
const onSubmitted = jest.fn();

function Probe() {
  hook.current = useAuditSubmission({
    contractAddress: 'klv1contract',
    currentAudit: null,
    onSubmitted,
    versionTxHash: 'hash',
  });
  return null;
}

let root: Root;

const submit = async () => {
  await act(async () => {
    await hook.current!.handleSubmit({
      preventDefault: () => undefined,
    } as React.FormEvent);
  });
};

const auditPosts = () =>
  (global.fetch as jest.Mock).mock.calls.filter(
    ([, init]) => init?.method === 'POST',
  );

beforeEach(async () => {
  jest.clearAllMocks();
  mockWallet.buildTransaction.mockResolvedValue({});
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ receiver_address: 'klv1receiver', transfer_value: 1 }),
  }) as unknown as typeof fetch;
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Probe />));
  await act(async () => {
    hook.current!.setLink('https://example.com/audit');
    hook.current!.setLabel('Audit');
  });
});

afterEach(() => act(() => root.unmount()));

describe('useAuditSubmission when signing the payment', () => {
  it('warns that the report was not submitted when the payment goes to Multisign', async () => {
    mockWallet.signTransaction.mockRejectedValue(
      new Error('Failed to sign transaction: MULTISIG_PENDING'),
    );

    await submit();

    expect(toast.warning).toHaveBeenCalledWith(
      MULTISIGN_PENDING_PAYMENT_MESSAGE,
      { autoClose: false },
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(hook.current!.submitError).toBe(MULTISIGN_PENDING_PAYMENT_MESSAGE);
    expect(hook.current!.submitting).toBe(false);
    expect(auditPosts()).toHaveLength(0);
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it('shows an error when the user rejects in the wallet', async () => {
    mockWallet.signTransaction.mockRejectedValue(
      new Error('Failed to sign transaction: Unknown error'),
    );

    await submit();

    expect(toast.error).toHaveBeenCalledWith(
      'Wallet signing was rejected or failed',
    );
    expect(toast.warning).not.toHaveBeenCalled();
    expect(hook.current!.submitting).toBe(false);
  });

  it('submits the report with a payment the wallet signed', async () => {
    mockWallet.signTransaction.mockResolvedValue({ signed: true });

    await submit();

    expect(auditPosts()).toHaveLength(1);
    expect(onSubmitted).toHaveBeenCalledTimes(1);
  });
});
