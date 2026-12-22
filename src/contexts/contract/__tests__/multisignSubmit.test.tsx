import { ContractProvider, IContractContext, useContract } from '..';
import { submitMultisignTx } from '@/utils/multisign/submit';
import { buildTransaction } from '@/components/Contract/utils';
import { MULTISIGN_PENDING_MESSAGE } from '@/utils/multisign';
import { toast } from 'react-toastify';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/utils/multisign/submit', () => ({
  submitMultisignTx: jest.fn(),
}));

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
  useQuery: () => ({ data: [], refetch: jest.fn() }),
}));

const mockWallet = {
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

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
    setWarningOpen: jest.fn(),
    setShowPayloadOpen: jest.fn(),
  }),
}));

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: [],
    totalFees: 0,
    selectedContractType: 'TransferContract',
  }),
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedSubmit = submitMultisignTx as jest.Mock;
const mockedBuild = buildTransaction as jest.Mock;
const toastSuccess = toast.success as jest.Mock;
const toastError = toast.error as jest.Mock;

const unsignedTx = { txHash: 'abc123', result: { RawData: { Nonce: 7 } } };

let context: IContractContext;
let root: Root;
let container: HTMLDivElement;

const Capture: React.FC = () => {
  context = useContract();
  return null;
};

const submitWith = async (downloadJSON: boolean, signTx: boolean) => {
  context.isMultisig.current = true;
  context.downloadJSON.current = downloadJSON;
  context.signTxMultiSign.current = signTx;
  context.ignoreCheckAmount.current = true;
  await act(async () => {
    await context.formSend([{ type: 0, payload: {}, metadata: '' }]);
  });
};

beforeEach(() => {
  mockedSubmit.mockReset();
  mockedBuild.mockReset().mockResolvedValue(unsignedTx);
  toastSuccess.mockReset();
  toastError.mockReset();
  mockWallet.signTransaction.mockReset();
  mockWallet.broadcastTransactions.mockReset();
  container = document.createElement('div');
  root = createRoot(container);
  act(() => {
    root.render(
      <ContractProvider>
        <Capture />
      </ContractProvider>,
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
});

describe('ContractProvider multisig submit', () => {
  it('passes the download and sign choices to the submit in their own places', async () => {
    mockedSubmit.mockResolvedValue({ ok: true, message: 'posted' });

    await submitWith(false, true);

    expect(mockedSubmit).toHaveBeenCalledTimes(1);
    expect(mockedSubmit).toHaveBeenCalledWith({
      wallet: mockWallet,
      unsignedTx,
      address: 'klv1wallet',
      downloadJSON: false,
      signTx: true,
    });
  });

  it('asks for an unsigned download when download is on and signing is off', async () => {
    mockedSubmit.mockResolvedValue({ ok: true, message: 'saved' });

    await submitWith(true, false);

    expect(mockedSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ downloadJSON: true, signTx: false }),
    );
  });

  it("shows the submit's own success message", async () => {
    mockedSubmit.mockResolvedValue({ ok: true, message: 'from the submit' });

    await submitWith(false, true);

    expect(toastSuccess).toHaveBeenCalledWith('from the submit');
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows the submit's own error message when it is refused", async () => {
    mockedSubmit.mockResolvedValue({
      ok: false,
      message: 'Transaction chain id does not match this network',
    });

    await submitWith(false, true);

    expect(toastError).toHaveBeenCalledWith(
      'Transaction chain id does not match this network',
    );
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
  });

  it('opens the JSON modal instead of a success toast for an export', async () => {
    const exportFile = {
      fileName: 'multisign-abc123.json',
      text: '{}',
      signatures: 1,
    };
    mockedSubmit.mockResolvedValue({ ok: true, message: '', exportFile });

    await submitWith(true, true);

    expect(context.multisignExport).toEqual(exportFile);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('keeps the JSON modal closed for a post to the service', async () => {
    mockedSubmit.mockResolvedValue({ ok: true, message: 'posted' });

    await submitWith(false, true);

    expect(context.multisignExport).toBeNull();
    expect(toastSuccess).toHaveBeenCalledWith('posted');
  });
});

describe('ContractProvider submit without the multisig option', () => {
  const submit = async () => {
    context.isMultisig.current = false;
    context.ignoreCheckAmount.current = true;
    await act(async () => {
      await context.formSend([{ type: 0, payload: {}, metadata: '' }]);
    });
  };

  it('reports success without broadcasting when the wallet hands it to Multisign', async () => {
    mockWallet.signTransaction.mockRejectedValue(
      new Error('Failed to sign transaction: MULTISIG_PENDING'),
    );

    await submit();

    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE);
    expect(toastError).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);
  });

  it('shows an error when the user rejects in the wallet', async () => {
    mockWallet.signTransaction.mockRejectedValue(
      new Error('Failed to sign transaction: Unknown error'),
    );

    await submit();

    expect(toastError).toHaveBeenCalledWith('mapped error');
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
