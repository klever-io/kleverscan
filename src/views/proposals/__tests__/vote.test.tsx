import theme from '@/styles/theme';
import { MULTISIGN_PENDING_MESSAGE } from '@/utils/multisign';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';
import ProposalDetails from '@/pages/proposal/[number]';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockWallet = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ wallet: mockWallet, walletAddress: 'klv1wallet' }),
}));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));

jest.mock('@/components/InputGlobal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Contract', () => ({ HashComponent: () => null }));
jest.mock('@/components/Contract/utils', () => ({ getType: () => 14 }));
jest.mock('@/assets/status', () => ({ getStatusIcon: () => () => null }));
jest.mock('@/assets/icons', () => ({ Copy: () => null }));
jest.mock('@/components/Layout/Title', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/ExplorerLink', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ getInteractionsButtons: () => [] }),
}));
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('@/services/requests/proposals', () => ({}));
jest.mock('@/services/requests/searchBar/account', () => ({
  __esModule: true,
  default: async () => ({
    data: { account: { assets: { KFI: { frozenBalance: 5 } } } },
  }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ isReady: true, query: { number: '7' } }),
}));
jest.mock('next-i18next/serverSideTranslations', () => ({
  serverSideTranslations: jest.fn(),
}));

const mockProposal = {
  proposalId: 7,
  proposalStatus: 'ActiveProposal',
  proposer: 'klv1proposer',
  txHash: 'hash',
  description: '',
  parameters: {},
  votes: {},
  totalVoted: 0,
  totalStaked: 1,
};
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === 'proposalsCall' ? mockProposal : undefined,
  }),
}));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  jest.clearAllMocks();
  mockWallet.buildTransaction.mockResolvedValue({});
  mockWallet.signTransaction.mockRejectedValue(
    new Error('Failed to sign transaction: MULTISIG_PENDING'),
  );
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it('reports a proposal vote as sent when the wallet hands it to Multisign', async () => {
  await act(async () =>
    root.render(
      <ThemeProvider theme={theme}>
        <ProposalDetails />
      </ThemeProvider>,
    ),
  );
  const vote = Array.from(container.querySelectorAll('span')).find(
    ({ textContent }) => textContent === 'Vote for',
  )!;
  await act(async () => {
    vote.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE);
  expect(toast.error).not.toHaveBeenCalled();
  expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
});
