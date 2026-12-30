import { ContractProvider, IContractContext, useContract } from '..';
import { buildTransaction } from '@/components/Contract/utils';
import api from '@/services/api';
import { Service } from '@/types/index';
import { mapTransactionError } from '@/utils/transactionError';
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

const mockedBuild = buildTransaction as jest.Mock;
const mockedGet = api.get as jest.Mock;
const mockedMapError = mapTransactionError as jest.Mock;
const toastSuccess = toast.success as jest.Mock;
const toastError = toast.error as jest.Mock;

let context: IContractContext;
let root: Root;

const Capture: React.FC = () => {
  context = useContract();
  return null;
};

const sendFrom = async (sender: string) => {
  act(() => context.setSenderAccount(sender));
  context.ignoreCheckAmount.current = true;
  await act(async () => {
    await context.formSend([{ type: 0, payload: {}, metadata: '' }]);
  });
};

const builtOptions = () => mockedBuild.mock.calls[0][2];

beforeEach(() => {
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedGet.mockReset();
  mockedMapError.mockClear();
  toastSuccess.mockReset();
  toastError.mockReset();
  mockWallet.signTransaction.mockReset().mockResolvedValue({});
  mockWallet.broadcastTransactions.mockReset().mockResolvedValue(['hash']);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const container = document.createElement('div');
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
  jest.restoreAllMocks();
});

describe('ContractProvider sender nonce', () => {
  it('builds with nonce 0 for another sender whose nonce is 0', async () => {
    mockedGet.mockResolvedValue({ data: { account: { Nonce: 0 } } });

    await sendFrom('klv1other');

    expect(mockedGet).toHaveBeenCalledWith({
      route: 'address/klv1other',
      service: Service.NODE,
    });
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(builtOptions()).toMatchObject({ nonce: 0, sender: 'klv1other' });
    expect(toastError).not.toHaveBeenCalled();
  });

  it('builds with nonce 0 when the node leaves the nonce field out', async () => {
    mockedGet.mockResolvedValue({
      data: { account: { Address: 'klv1other' } },
    });

    await sendFrom('klv1other');

    expect(builtOptions().nonce).toBe(0);
  });

  it('builds with the fetched nonce of another sender', async () => {
    mockedGet.mockResolvedValue({ data: { account: { Nonce: 7 } } });

    await sendFrom('klv1other');

    expect(builtOptions()).toMatchObject({ nonce: 7, sender: 'klv1other' });
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  it.each([
    ['a message', 'request failed with status 500'],
    ['a thrown Error', new Error('Failed to fetch')],
  ])(
    'does not build when the nonce request fails with %s',
    async (_label, error) => {
      mockedGet.mockResolvedValue({ data: null, error });

      await sendFrom('klv1other');

      expect(mockedGet).toHaveBeenCalledTimes(1);
      expect(mockedBuild).not.toHaveBeenCalled();
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
      expect(mockedMapError.mock.calls[0][0]).toEqual(
        new Error('Could not load the nonce of the sender account'),
      );
      expect(
        jest
          .requireActual('@/utils/transactionError')
          .mapTransactionError(mockedMapError.mock.calls[0][0]),
      ).toBe('Could not load the nonce of the sender account');
      expect(toastError).toHaveBeenCalledWith('mapped error');
      expect(toastSuccess).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['no account', { data: {} }],
    ['no data', { data: null }],
    ['nothing in it', {}],
  ])(
    'does not build when the nonce answer has %s',
    async (_label, response) => {
      mockedGet.mockResolvedValue(response);

      await sendFrom('klv1other');

      expect(mockedBuild).not.toHaveBeenCalled();
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(mockedMapError.mock.calls[0][0]).toEqual(
        new Error('Could not load the nonce of the sender account'),
      );
      expect(toastError).toHaveBeenCalledWith('mapped error');
    },
  );

  it('leaves the nonce to buildTransaction when the wallet is the sender', async () => {
    await sendFrom('klv1wallet');

    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(builtOptions().nonce).toBeUndefined();
    expect(builtOptions().sender).toBe('klv1wallet');
    expect(toastError).not.toHaveBeenCalled();
  });
});
