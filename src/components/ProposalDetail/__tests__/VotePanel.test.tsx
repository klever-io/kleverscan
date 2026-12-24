import getAccount from '@/services/requests/searchBar/account';
import theme from '@/styles/theme';
import { MULTISIGN_PENDING_MESSAGE } from '@/utils/multisign';
import { mapTransactionError } from '@/utils/transactionError';
import { Transaction } from '@klever/connect';
import { fireEvent, render, screen, within } from '@testing-library/react';
import React, { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';
import enProposals from '../../../../public/locales/en/proposals.json';
import VotePanel from '../VotePanel';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () => {
  const actual = jest.requireActual('react-dom');
  const client = jest.requireActual('react-dom/client');
  const ReactLib = jest.requireActual('react');
  const roots = new Map<
    Element,
    { render: (ui: React.ReactNode) => void; unmount: () => void }
  >();
  return {
    ...actual,
    render: (ui: React.ReactNode, container: Element) => {
      let root = roots.get(container);
      if (!root) {
        root = client.createRoot(container);
        roots.set(container, root);
      }
      ReactLib.act(() => {
        root.render(ui);
      });
      return root;
    },
    unmountComponentAtNode: (container: Element) => {
      const root = roots.get(container);
      if (!root) return false;
      ReactLib.act(() => {
        root.unmount();
      });
      roots.delete(container);
      return true;
    },
  };
});

const mockAskedKeys: string[] = [];

jest.mock('next-i18next', () => {
  const { Detail } = require('../../../../public/locales/en/proposals.json');
  return {
    useTranslation: () => ({
      t: (key: string) => {
        mockAskedKeys.push(key);
        const value = Detail[key.replace('proposals:Detail.', '')];
        if (typeof value !== 'string') throw new Error(`missing key: ${key}`);
        return value;
      },
    }),
  };
});

const WALLET_A =
  'klv1walletaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const WALLET_B =
  'klv1walletbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const VOTE_CONTRACT_TYPE = 14;

const mockWallet = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};
const mockExtension: {
  wallet: typeof mockWallet | null;
  walletAddress: string;
} = { wallet: mockWallet, walletAddress: WALLET_A };

jest.mock('@/contexts/extension', () => ({
  useExtension: () => mockExtension,
}));

// The URL names another proposal than the prop: the payload must follow the prop.
jest.mock('next/router', () => ({
  useRouter: () => ({ query: { number: '999' } }),
}));

jest.mock('@/services/requests/searchBar/account', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(),
}));

jest.mock('@klever/connect', () => ({
  ...jest.requireActual('@klever/connect'),
  Transaction: {
    fromTransaction: jest.fn((tx: unknown) => ({ wrapped: tx })),
  },
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const getAccountMock = getAccount as unknown as jest.Mock;
const toastError = toast.error as unknown as jest.Mock;
const toastSuccess = toast.success as unknown as jest.Mock;
const onBroadcast = jest.fn();

const account = (frozenBalance?: number) => ({
  data: {
    account: {
      assets: frozenBalance === undefined ? {} : { KFI: { frozenBalance } },
    },
  },
});

const serveBalances = (balances: Record<string, number | undefined>) =>
  getAccountMock.mockImplementation(async (address: string) =>
    account(balances[address]),
  );

interface IDeferred {
  promise: Promise<unknown>;
  resolve: (value: unknown) => void;
}

const deferBalances = () => {
  const pending: Record<string, IDeferred[]> = {};
  getAccountMock.mockImplementation((address: string) => {
    let resolve: (value: unknown) => void = () => undefined;
    const promise = new Promise(done => {
      resolve = done;
    });
    (pending[address] = pending[address] || []).push({ promise, resolve });
    return promise;
  });
  return async (address: string, frozenBalance?: number) => {
    const next = pending[address].shift();
    if (!next) throw new Error(`no pending request for ${address}`);
    await act(async () => {
      next.resolve(account(frozenBalance));
      await new Promise(done => setTimeout(done, 0));
    });
  };
};

const panel = (props: Record<string, unknown> = {}) => (
  <ThemeProvider theme={theme}>
    <VotePanel
      proposalId={29}
      status="ActiveProposal"
      onBroadcast={onBroadcast}
      {...props}
    />
  </ThemeProvider>
);

const settle = () =>
  act(async () => {
    await new Promise(done => setTimeout(done, 0));
  });

const mount = async (props: Record<string, unknown> = {}) => {
  const view = render(panel(props));
  await settle();
  return view;
};

const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};

const voteFor = () => screen.getByRole('button', { name: 'Vote for' });
const voteAgainst = () => screen.getByRole('button', { name: 'Vote Against' });

const TOOLTIP = 'You need more KFI in staking to vote.';
const CONNECT = enProposals.Detail.ConnectWalletToVote;
const LOAD_ERROR = enProposals.Detail.StakeLoadError;

const stakeCell = () =>
  screen.getByText('Your total staked').nextElementSibling as HTMLElement;

const expectButtonTitles = (title: string | null) =>
  [voteFor(), voteAgainst()].forEach(button => {
    expect(button).toBeDisabled();
    if (title === null) expect(button).not.toHaveAttribute('title');
    else expect(button).toHaveAttribute('title', title);
  });

const expectLoading = () => {
  expect(stakeCell()).toHaveAttribute('aria-busy', 'true');
  expect(within(stakeCell()).getByTestId('skeleton')).toBeInTheDocument();
  expect(stakeCell().textContent).toBe('');
  expectButtonTitles(null);
};

const expectNoWallet = () => {
  expect(stakeCell().textContent).toBe(CONNECT);
  expect(stakeCell()).not.toHaveAttribute('aria-busy');
  expect(screen.queryByTestId('skeleton')).toBeNull();
  expectButtonTitles(CONNECT);
};

const expectFailed = () => {
  expect(stakeCell().textContent).toBe(`--${LOAD_ERROR}Retry`);
  expect(stakeCell()).not.toHaveAttribute('aria-busy');
  expect(screen.queryByTestId('skeleton')).toBeNull();
  expect(
    within(stakeCell()).getByRole('button', { name: 'Retry' }),
  ).toBeEnabled();
  expectButtonTitles(LOAD_ERROR);
};

// Titles are attributes, so the markup is searched, not only the text.
const expectNoStakingHint = () =>
  expect(document.body.innerHTML).not.toContain(TOOLTIP);

// React drops clicks on a disabled button, so the handler's own refusal is
// only reachable by calling the click prop directly.
const clickProp = (button: HTMLElement): (() => void) => {
  const key = Object.keys(button).find(name =>
    name.startsWith('__reactProps$'),
  );
  if (!key) throw new Error('React props not found on the button');
  return (button as unknown as Record<string, { onClick: () => void }>)[key]
    .onClick;
};

const pressPastDisabled = async (button: HTMLElement) => {
  const press = clickProp(button);
  await act(async () => {
    press();
    await new Promise(done => setTimeout(done, 0));
  });
};

// Both clicks land before React re-renders, so only a ref can stop the second.
const clickInOneTick = async (...names: string[]) => {
  await act(async () => {
    names.forEach(name => {
      const button = screen.getByRole('button', { name });
      expect(button).toBeEnabled();
      fireEvent.click(button);
    });
    await new Promise(done => setTimeout(done, 0));
  });
};

const deferred = () => {
  let resolve: (value: unknown) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};

const finish = async (settleIt: () => void) => {
  await act(async () => {
    settleIt();
    await new Promise(done => setTimeout(done, 0));
  });
};

const serveKfi = (kfi: unknown) =>
  getAccountMock.mockImplementation(async () => ({
    data: { account: { assets: { KFI: kfi } } },
  }));

let warnSpy: jest.SpyInstance;
let errorSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockAskedKeys.length = 0;
  getAccountMock.mockReset();
  mockExtension.wallet = mockWallet;
  mockExtension.walletAddress = WALLET_A;
  mockWallet.buildTransaction.mockReset().mockResolvedValue({ tx: 'built' });
  mockWallet.signTransaction.mockReset().mockResolvedValue({ tx: 'signed' });
  mockWallet.broadcastTransactions
    .mockReset()
    .mockResolvedValue(['hash-1', 'hash-2']);
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  warnSpy.mockRestore();
  errorSpy.mockRestore();
});

describe('vote payload', () => {
  it('reads the frozen KFI balance of the connected wallet', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
    expect(screen.getByText('Your total staked')).toBeInTheDocument();
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();
  });

  it('"Vote for" builds exactly amount, proposalId and type 0 as a Vote contract', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await click('Vote for');
    expect(mockWallet.buildTransaction.mock.calls).toEqual([
      [
        [
          {
            contractType: VOTE_CONTRACT_TYPE,
            amount: 5000000,
            proposalId: 29,
            type: 0,
          },
        ],
      ],
    ]);
  });

  it('"Vote Against" builds the same payload with type 1', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await click('Vote Against');
    expect(mockWallet.buildTransaction.mock.calls).toEqual([
      [
        [
          {
            contractType: VOTE_CONTRACT_TYPE,
            amount: 5000000,
            proposalId: 29,
            type: 1,
          },
        ],
      ],
    ]);
  });

  it('signs the built transaction and broadcasts the signed one', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await click('Vote for');
    expect((Transaction.fromTransaction as jest.Mock).mock.calls).toEqual([
      [{ tx: 'built' }],
    ]);
    expect(mockWallet.signTransaction.mock.calls).toEqual([
      [{ wrapped: { tx: 'built' } }],
    ]);
    expect(mockWallet.broadcastTransactions.mock.calls).toEqual([
      [[{ tx: 'signed' }]],
    ]);
  });
});

describe('multisign hand-off', () => {
  it('reports the vote as sent, not failed, when the wallet hands it to Multisign', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    mockWallet.signTransaction.mockRejectedValueOnce(
      new Error('Failed to sign transaction: MULTISIG_PENDING'),
    );
    await mount();
    await click('Vote for');
    expect(toast.success).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE);
    expect(toastError).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(voteFor()).toBeEnabled();
  });

  it('still reports any other signing failure as an error', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    mockWallet.signTransaction.mockRejectedValueOnce(new Error('rejected'));
    await mount();
    await click('Vote for');
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('balance rule', () => {
  it.each([
    ['no staked KFI', undefined],
    ['zero', 0],
    ['a fraction below 1', 0.5],
  ])('disables both buttons with %s', async (_label, balance) => {
    serveBalances({ [WALLET_A]: balance });
    await mount();
    expect(getAccountMock).toHaveBeenCalledTimes(1);
    expect(voteFor()).toBeDisabled();
    expect(voteAgainst()).toBeDisabled();
    expect(voteFor()).toHaveAttribute(
      'title',
      'You need more KFI in staking to vote.',
    );
    await click('Vote for');
    await click('Vote Against');
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
  });

  it('enables both buttons at exactly 1 and sends that amount', async () => {
    serveBalances({ [WALLET_A]: 1 });
    await mount();
    expect(voteFor()).toBeEnabled();
    expect(voteAgainst()).toBeEnabled();
    expect(voteFor()).not.toHaveAttribute('title');
    await click('Vote for');
    expect(mockWallet.buildTransaction.mock.calls[0][0][0].amount).toBe(1);
  });

  // JSON turns NaN and Infinity into null before they reach the state.
  it.each([
    ['a missing frozenBalance', { other: 1 }],
    ['undefined', { frozenBalance: undefined }],
    ['null', { frozenBalance: null }],
    ['NaN', { frozenBalance: NaN }],
    ['a numeric string', { frozenBalance: '5000000' }],
    ['Infinity', { frozenBalance: Infinity }],
    ['-Infinity', { frozenBalance: -Infinity }],
    ['a negative number', { frozenBalance: -5000000 }],
    ['a fraction below 1', { frozenBalance: 0.5 }],
  ])(
    'disables both buttons and refuses the build for %s',
    async (_label, kfi) => {
      serveKfi(kfi);
      await mount();
      expect(getAccountMock).toHaveBeenCalledTimes(1);
      expect(voteFor()).toBeDisabled();
      expect(voteAgainst()).toBeDisabled();
      expect(voteFor()).toHaveAttribute('title', TOOLTIP);
      expect(voteAgainst()).toHaveAttribute('title', TOOLTIP);
      await click('Vote for');
      await click('Vote Against');
      expect(mockWallet.buildTransaction).not.toHaveBeenCalled();

      await pressPastDisabled(voteFor());
      await pressPastDisabled(voteAgainst());
      expect(toastError.mock.calls).toEqual([[TOOLTIP], [TOOLTIP]]);
      expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(onBroadcast).not.toHaveBeenCalled();
    },
  );

  it('still builds when the click prop is called directly with a valid balance', async () => {
    serveKfi({ frozenBalance: 1 });
    await mount();
    await pressPastDisabled(voteFor());
    expect(toastError).not.toHaveBeenCalled();
    expect(mockWallet.buildTransaction.mock.calls[0][0][0].amount).toBe(1);
  });

  it('shows the failed state, not a balance of 0, when the account request fails', async () => {
    getAccountMock.mockRejectedValue(new Error('offline'));
    await mount();
    expect(getAccountMock).toHaveBeenCalledTimes(1);
    expectFailed();
    expect(screen.queryByText('0.000000 KFI')).toBeNull();
  });
});

describe('status rule', () => {
  it.each([
    ['approved', 'ApprovedProposal'],
    ['denied', 'DeniedProposal'],
    ['unknown', 'SomethingNew'],
    ['wrong case', 'activeproposal'],
    ['missing', undefined],
  ])(
    'shows the staked row without vote buttons for a %s status',
    async (_label, status) => {
      serveBalances({ [WALLET_A]: 5000000 });
      await mount({ status });
      expect(screen.getByText('Your total staked')).toBeInTheDocument();
      expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();
      expect(screen.queryByText('Vote now')).toBeNull();
      expect(screen.queryAllByRole('button')).toHaveLength(0);
    },
  );

  it('shows both vote buttons for an active proposal', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount({ status: 'ActiveProposal' });
    expect(screen.getByText('Your total staked')).toBeInTheDocument();
    expect(screen.getByText('Vote now')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});

describe('proposalId guard', () => {
  it.each([
    ['NaN', NaN],
    ['negative', -1],
    ['fractional', 1.5],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['an unsafe integer', 2 ** 53],
    ['a numeric string', '29'],
    ['undefined', undefined],
  ])('makes no wallet call for %s', async (_label, proposalId) => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount({ proposalId });
    expect(voteFor()).toBeEnabled();
    await click('Vote for');
    await click('Vote Against');
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(onBroadcast).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastError.mock.calls).toEqual([
      ['Invalid proposal number.'],
      ['Invalid proposal number.'],
    ]);
  });

  it('follows a proposalId that changes on a mounted panel', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount({ proposalId: 29 });
    await click('Vote for');
    expect(mockWallet.buildTransaction.mock.calls[0][0][0].proposalId).toBe(29);

    view.rerender(panel({ proposalId: 30 }));
    await settle();
    await click('Vote for');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(mockWallet.buildTransaction.mock.calls[1]).toEqual([
      [
        {
          contractType: VOTE_CONTRACT_TYPE,
          amount: 5000000,
          proposalId: 30,
          type: 0,
        },
      ],
    ]);
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
  });

  it.each([
    ['zero', 0],
    ['the largest safe integer', Number.MAX_SAFE_INTEGER],
  ])('still builds for %s', async (_label, proposalId) => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount({ proposalId });
    await click('Vote for');
    expect(mockWallet.buildTransaction.mock.calls).toEqual([
      [
        [
          {
            contractType: VOTE_CONTRACT_TYPE,
            amount: 5000000,
            proposalId,
            type: 0,
          },
        ],
      ],
    ]);
    expect(toastError).not.toHaveBeenCalled();
  });
});

describe('wallet switch', () => {
  it('shows loading on a switch, refetches, and sends the new balance', async () => {
    const answer = deferBalances();
    const view = await mount();
    await answer(WALLET_A, 5000000);
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();

    mockExtension.walletAddress = WALLET_B;
    view.rerender(panel());
    expectLoading();
    expect(screen.queryByText(/KFI$/)).toBeNull();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);

    await answer(WALLET_B, 7000000);
    expect(screen.getByText('7.000000 KFI')).toBeInTheDocument();
    await click('Vote for');
    expect(mockWallet.buildTransaction.mock.calls[0][0][0].amount).toBe(
      7000000,
    );
  });

  it('ignores a late answer for the previous wallet', async () => {
    const answer = deferBalances();
    const view = await mount();
    mockExtension.walletAddress = WALLET_B;
    view.rerender(panel());
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);

    await answer(WALLET_A, 5000000);
    expectLoading();
    expect(screen.queryByText(/KFI$/)).toBeNull();

    await answer(WALLET_B, 7000000);
    expect(screen.getByText('7.000000 KFI')).toBeInTheDocument();
  });

  it('keeps the new balance when the previous wallet answers last', async () => {
    const answer = deferBalances();
    const view = await mount();
    mockExtension.walletAddress = WALLET_B;
    view.rerender(panel());

    await answer(WALLET_B, 7000000);
    await answer(WALLET_A, 5000000);
    expect(screen.getByText('7.000000 KFI')).toBeInTheDocument();
    await click('Vote Against');
    expect(mockWallet.buildTransaction.mock.calls).toEqual([
      [
        [
          {
            contractType: VOTE_CONTRACT_TYPE,
            amount: 7000000,
            proposalId: 29,
            type: 1,
          },
        ],
      ],
    ]);
  });

  it('drops the previous balance when the new wallet has no staked KFI', async () => {
    serveBalances({ [WALLET_A]: 5000000, [WALLET_B]: undefined });
    const view = await mount();
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();

    mockExtension.walletAddress = WALLET_B;
    view.rerender(panel());
    await settle();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);
    expect(screen.getByText('0.000000 KFI')).toBeInTheDocument();
    expect(voteFor()).toBeDisabled();
  });

  it('shows loading again on the way back to a wallet whose refetch is pending', async () => {
    const answer = deferBalances();
    const view = await mount();
    await answer(WALLET_A, 5000000);
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();

    mockExtension.walletAddress = WALLET_B;
    view.rerender(panel());
    await answer(WALLET_B, undefined);
    mockExtension.walletAddress = WALLET_A;
    view.rerender(panel());
    expect(getAccountMock.mock.calls).toEqual([
      [WALLET_A],
      [WALLET_B],
      [WALLET_A],
    ]);
    expectLoading();
    expect(screen.queryByText(/KFI$/)).toBeNull();

    await answer(WALLET_A, 6000000);
    expect(screen.getByText('6.000000 KFI')).toBeInTheDocument();
    expect(voteFor()).toBeEnabled();
  });

  it('asks to connect on a disconnect without asking for an account', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount();
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();

    mockExtension.walletAddress = '';
    mockExtension.wallet = null;
    view.rerender(panel());
    await settle();
    expectNoWallet();
    expect(screen.queryByText(/KFI$/)).toBeNull();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
  });

  it('fetches once a wallet connects after the panel mounted', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    mockExtension.walletAddress = '';
    mockExtension.wallet = null;
    const view = await mount();
    expect(getAccountMock).not.toHaveBeenCalled();
    expectNoWallet();

    mockExtension.walletAddress = WALLET_A;
    mockExtension.wallet = mockWallet;
    view.rerender(panel());
    await settle();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();
  });

  it('keeps the balance and does not refetch while the wallet stays the same', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount();
    view.rerender(panel({ status: 'ApprovedProposal' }));
    view.rerender(panel({ status: 'ActiveProposal' }));
    await settle();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
    expect(screen.getByText('5.000000 KFI')).toBeInTheDocument();
    expect(voteFor()).toBeEnabled();
  });
});

describe('wallet switch without act', () => {
  // act would run the effect cleanup before the answer lands; a bare root
  // leaves the gap between commit and cleanup open, as in a browser.
  const env = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
  };
  const wait = () => new Promise(done => setTimeout(done, 30));
  let onCommit: (() => void) | null = null;
  const CommitHook = () => {
    useLayoutEffect(() => {
      const run = onCommit;
      onCommit = null;
      if (run) run();
    });
    return null;
  };
  const ui = () => (
    <>
      <CommitHook />
      {panel()}
    </>
  );

  const switchWithAnswerAtCommit = async (
    after: (
      answerB: (frozenBalance?: number) => Promise<void>,
    ) => Promise<void>,
  ) => {
    const pending: Record<string, Array<(value: unknown) => void>> = {};
    getAccountMock.mockImplementation(
      (address: string) =>
        new Promise(done => {
          (pending[address] = pending[address] || []).push(done);
        }),
    );
    env.IS_REACT_ACT_ENVIRONMENT = false;
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    try {
      root.render(ui());
      await wait();
      expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);

      let delivered = false;
      mockExtension.walletAddress = WALLET_B;
      onCommit = () => {
        delivered = true;
        pending[WALLET_A][0](account(5000000));
      };
      root.render(ui());
      await wait();
      expect(delivered).toBe(true);
      expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);

      await after(async frozenBalance => {
        pending[WALLET_B][0](account(frozenBalance));
        await wait();
      });
    } finally {
      root.unmount();
      container.remove();
      env.IS_REACT_ACT_ENVIRONMENT = true;
    }
  };

  const expectNothingToSend = async (shown: () => void) => {
    shown();
    expect(voteFor()).toBeDisabled();
    expect(voteAgainst()).toBeDisabled();
    voteFor().click();
    voteAgainst().click();
    await wait();
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
  };

  it('never shows or sends a previous wallet answer that lands at commit time', async () => {
    await switchWithAnswerAtCommit(async answerB => {
      await expectNothingToSend(expectLoading);
      await answerB(undefined);
      await expectNothingToSend(() =>
        expect(screen.getByText('0.000000 KFI')).toBeInTheDocument(),
      );
    });
  });

  it('still takes the new wallet answer after such a late one', async () => {
    await switchWithAnswerAtCommit(async answerB => {
      await answerB(7000000);
      expect(screen.getByText('7.000000 KFI')).toBeInTheDocument();
      expect(voteFor()).toBeEnabled();
      voteFor().click();
      await wait();
      expect(mockWallet.buildTransaction.mock.calls).toEqual([
        [
          [
            {
              contractType: VOTE_CONTRACT_TYPE,
              amount: 7000000,
              proposalId: 29,
              type: 0,
            },
          ],
        ],
      ]);
    });
  });
});

describe('in-flight guard', () => {
  it('builds one vote for two clicks on the same button in one tick', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await clickInOneTick('Vote for', 'Vote for');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);
  });

  it('builds only the first vote for "for" then "against" in one tick', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await clickInOneTick('Vote for', 'Vote Against');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(mockWallet.buildTransaction.mock.calls[0][0][0].type).toBe(0);
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-1']]);
  });

  it.each([
    ['build', 'buildTransaction'],
    ['sign', 'signTransaction'],
    ['broadcast', 'broadcastTransactions'],
  ] as const)(
    'disables both buttons and ignores clicks while the %s is pending',
    async (_label, step) => {
      const gate = deferred();
      mockWallet[step].mockReturnValue(gate.promise);
      serveBalances({ [WALLET_A]: 5000000 });
      await mount();
      expect(voteFor()).toBeEnabled();
      expect(voteAgainst()).toBeEnabled();

      await click('Vote for');
      expect(mockWallet[step]).toHaveBeenCalledTimes(1);
      expect(voteFor()).toBeDisabled();
      expect(voteAgainst()).toBeDisabled();
      expect(voteFor()).not.toHaveAttribute('title');
      await pressPastDisabled(voteFor());
      await pressPastDisabled(voteAgainst());
      expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
      expect(toastError).not.toHaveBeenCalled();

      await finish(() =>
        gate.resolve(step === 'broadcastTransactions' ? ['hash-9'] : {}),
      );
      expect(voteFor()).toBeEnabled();
      expect(voteAgainst()).toBeEnabled();
      expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['build', 'buildTransaction'],
    ['sign', 'signTransaction'],
    ['broadcast', 'broadcastTransactions'],
  ] as const)('lets the user try again after a failed %s', async (_l, step) => {
    mockWallet[step].mockRejectedValueOnce(new Error('rejected'));
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await click('Vote for');
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(onBroadcast).not.toHaveBeenCalled();
    expect(voteFor()).toBeEnabled();
    expect(voteAgainst()).toBeEnabled();

    await click('Vote Against');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(mockWallet.buildTransaction.mock.calls[1][0][0].type).toBe(1);
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-1']]);
  });

  it('builds a second vote for a second click after the first one settled', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await click('Vote for');
    expect(onBroadcast).toHaveBeenCalledTimes(1);
    expect(voteFor()).toBeEnabled();
    await click('Vote for');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(onBroadcast).toHaveBeenCalledTimes(2);
  });

  it('is not left locked by a refused click', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount({ proposalId: NaN });
    await click('Vote for');
    expect(toastError.mock.calls).toEqual([['Invalid proposal number.']]);
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();

    view.rerender(panel({ proposalId: 29 }));
    await settle();
    await click('Vote for');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
  });
});

describe('outcome', () => {
  it('hands the first broadcast hash to onBroadcast and confirms', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    await click('Vote for');
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-1']]);
    expect(toastSuccess.mock.calls).toEqual([
      ['Transaction broadcast successfully'],
    ]);
    expect(toastError).not.toHaveBeenCalled();
  });

  it.each([
    ['build', 'buildTransaction'],
    ['sign', 'signTransaction'],
    ['broadcast', 'broadcastTransactions'],
  ] as const)(
    'shows the mapped error and sets no hash when %s fails',
    async (_label, step) => {
      const failure = new Error(
        'failed to build transaction: invalid value provided',
      );
      mockWallet[step].mockRejectedValue(failure);
      serveBalances({ [WALLET_A]: 5000000 });
      await mount();
      await click('Vote for');
      expect(mockWallet[step]).toHaveBeenCalledTimes(1);
      expect(mapTransactionError(failure)).toBe('Invalid amount');
      expect(toastError.mock.calls).toEqual([['Invalid amount']]);
      expect(onBroadcast).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
      if (step !== 'broadcastTransactions') {
        expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
      }
    },
  );

  it('asks to connect and makes no wallet call without a wallet', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    mockExtension.wallet = null;
    await mount();
    expect(voteFor()).toBeEnabled();
    await click('Vote for');
    expect(toastError.mock.calls).toEqual([
      ['Wallet not connected. Please connect your wallet.'],
    ]);
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
    expect(onBroadcast).not.toHaveBeenCalled();
  });
});

describe('amount guard', () => {
  it.each([
    ['a fraction above 1', 1.5],
    ['the first unsafe integer', 2 ** 53],
    ['an unsafe even integer', 2 ** 53 + 2],
    ['a fraction just below 1', 0.999],
    ['a numeric string', '5'],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['a negative integer', -1],
  ])(
    'disables the buttons and makes no wallet call for %s',
    async (_label, frozenBalance) => {
      serveKfi({ frozenBalance });
      await mount();
      expect(getAccountMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Your total staked')).toBeInTheDocument();
      expect(voteFor()).toBeDisabled();
      expect(voteAgainst()).toBeDisabled();
      expect(voteFor()).toHaveAttribute('title', TOOLTIP);
      expect(voteAgainst()).toHaveAttribute('title', TOOLTIP);

      await click('Vote for');
      await click('Vote Against');
      await pressPastDisabled(voteFor());
      await pressPastDisabled(voteAgainst());
      expect(toastError.mock.calls).toEqual([[TOOLTIP], [TOOLTIP]]);
      expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
      expect(onBroadcast).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['exactly 1', 1],
    ['a normal integer', 5000000],
    ['the largest safe integer', Number.MAX_SAFE_INTEGER],
  ])(
    'votes with %s as the amount, unchanged',
    async (_label, frozenBalance) => {
      serveKfi({ frozenBalance });
      await mount();
      expect(voteFor()).toBeEnabled();
      expect(voteAgainst()).toBeEnabled();
      expect(voteFor()).not.toHaveAttribute('title');

      await click('Vote Against');
      expect(mockWallet.buildTransaction.mock.calls).toEqual([
        [
          [
            {
              contractType: VOTE_CONTRACT_TYPE,
              amount: frozenBalance,
              proposalId: 29,
              type: 1,
            },
          ],
        ],
      ]);
      expect(onBroadcast.mock.calls).toEqual([[29, 'hash-1']]);
      expect(toastError).not.toHaveBeenCalled();
    },
  );
});

describe('vote result belongs to its proposal', () => {
  it.each([
    ['build', 'buildTransaction'],
    ['sign', 'signTransaction'],
    ['broadcast', 'broadcastTransactions'],
  ] as const)(
    'reports the proposal the vote was cast on when the panel moved on during the %s',
    async (_label, step) => {
      const gate = deferred();
      mockWallet.broadcastTransactions.mockResolvedValue(['hash-late']);
      mockWallet[step].mockReturnValue(gate.promise);
      serveBalances({ [WALLET_A]: 5000000 });
      const view = await mount({ proposalId: 29 });
      await click('Vote for');
      expect(mockWallet[step]).toHaveBeenCalledTimes(1);

      view.rerender(panel({ proposalId: 30 }));
      await settle();
      expect(onBroadcast).not.toHaveBeenCalled();

      await finish(() =>
        gate.resolve(
          step === 'broadcastTransactions' ? ['hash-late'] : { tx: step },
        ),
      );
      expect(onBroadcast.mock.calls).toEqual([[29, 'hash-late']]);
      expect(toastSuccess.mock.calls).toEqual([
        ['Transaction broadcast successfully'],
      ]);
      expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
      expect(mockWallet.buildTransaction.mock.calls[0][0][0].proposalId).toBe(
        29,
      );
    },
  );

  it('reports the proposal on screen when the panel never moved', async () => {
    const gate = deferred();
    mockWallet.broadcastTransactions.mockReturnValue(gate.promise);
    serveBalances({ [WALLET_A]: 5000000 });
    await mount({ proposalId: 30 });
    await click('Vote Against');
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);

    await finish(() => gate.resolve(['hash-same']));
    expect(onBroadcast.mock.calls).toEqual([[30, 'hash-same']]);
  });
});

describe('one vote in flight at a time', () => {
  const pendingSign = () => {
    const first = deferred();
    mockWallet.signTransaction.mockReturnValueOnce(first.promise);
    mockWallet.broadcastTransactions
      .mockResolvedValueOnce(['hash-first'])
      .mockResolvedValueOnce(['hash-second']);
    return first;
  };

  it('keeps the next proposal locked while a vote is pending, then lets it vote', async () => {
    const first = pendingSign();
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount({ proposalId: 29 });
    await click('Vote for');
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(voteFor()).toBeDisabled();

    view.rerender(panel({ proposalId: 30 }));
    await settle();
    expect(voteFor()).toBeDisabled();
    expect(voteAgainst()).toBeDisabled();
    expect(voteFor()).not.toHaveAttribute('title');
    await pressPastDisabled(voteFor());
    await pressPastDisabled(voteAgainst());
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(mockWallet.buildTransaction.mock.calls[0][0][0].proposalId).toBe(29);
    expect(toastError).not.toHaveBeenCalled();

    await finish(() => first.resolve({ tx: 'signed-29' }));
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-first']]);
    expect(voteFor()).toBeEnabled();
    expect(voteAgainst()).toBeEnabled();

    await click('Vote Against');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(mockWallet.buildTransaction.mock.calls[1]).toEqual([
      [
        {
          contractType: VOTE_CONTRACT_TYPE,
          amount: 5000000,
          proposalId: 30,
          type: 1,
        },
      ],
    ]);
    expect(onBroadcast.mock.calls).toEqual([
      [29, 'hash-first'],
      [30, 'hash-second'],
    ]);
  });

  it('keeps the voted proposal locked while the user is away and after coming back', async () => {
    const first = pendingSign();
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount({ proposalId: 29 });
    await click('Vote for');
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);

    view.rerender(panel({ proposalId: 30 }));
    await settle();
    expect(voteFor()).toBeDisabled();
    await pressPastDisabled(voteFor());

    view.rerender(panel({ proposalId: 29 }));
    await settle();
    expect(voteFor()).toBeDisabled();
    expect(voteAgainst()).toBeDisabled();
    await pressPastDisabled(voteFor());
    await pressPastDisabled(voteAgainst());
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();

    await finish(() => first.resolve({ tx: 'signed-29' }));
    expect(voteFor()).toBeEnabled();
    expect(voteAgainst()).toBeEnabled();
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-first']]);
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(1);
  });

  it('builds nothing for two presses in one tick on the next proposal, and one vote once the first settled', async () => {
    const first = pendingSign();
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount({ proposalId: 29 });
    await click('Vote for');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);

    view.rerender(panel({ proposalId: 30 }));
    await settle();
    const pressFor = clickProp(voteFor());
    const pressAgainst = clickProp(voteAgainst());
    await act(async () => {
      pressFor();
      pressAgainst();
      await new Promise(done => setTimeout(done, 0));
    });
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);

    await finish(() => first.resolve({ tx: 'signed-29' }));
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-first']]);

    await clickInOneTick('Vote for', 'Vote Against');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(mockWallet.buildTransaction.mock.calls[1][0][0]).toEqual({
      contractType: VOTE_CONTRACT_TYPE,
      amount: 5000000,
      proposalId: 30,
      type: 0,
    });
    expect(mockWallet.broadcastTransactions).toHaveBeenCalledTimes(2);
    expect(onBroadcast.mock.calls).toEqual([
      [29, 'hash-first'],
      [30, 'hash-second'],
    ]);
  });

  it('unlocks every proposal when the pending vote fails while the user is on another one', async () => {
    const gate = deferred();
    mockWallet.signTransaction.mockReturnValueOnce(gate.promise);
    serveBalances({ [WALLET_A]: 5000000 });
    const view = await mount({ proposalId: 29 });
    await click('Vote for');
    expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);

    view.rerender(panel({ proposalId: 30 }));
    await settle();
    expect(voteFor()).toBeDisabled();
    await finish(() => gate.reject(new Error('rejected')));
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(onBroadcast).not.toHaveBeenCalled();
    expect(voteFor()).toBeEnabled();
    expect(voteAgainst()).toBeEnabled();

    view.rerender(panel({ proposalId: 29 }));
    await settle();
    expect(voteFor()).toBeEnabled();
    await click('Vote for');
    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(2);
    expect(onBroadcast.mock.calls).toEqual([[29, 'hash-1']]);
  });
});

describe('stake states', () => {
  const zeroPagination = {
    self: 0,
    next: 0,
    previous: 0,
    perPage: 0,
    totalPages: 0,
    totalRecords: 0,
  };
  // What the api helper resolves to on an HTTP failure or a timeout.
  const errorAnswer = {
    data: null,
    error: 'request failed with status 500',
    code: 'internal_error',
    pagination: zeroPagination,
  };
  // What getAccount hands back for an address the chain has no account for.
  const unknownAccount = {
    data: { account: { address: WALLET_A, frozenBalance: 0, assets: {} } },
    error: 'cannot find account in database',
    code: 'internal_issue',
    pagination: zeroPagination,
  };

  const holdAccounts = () => {
    const pending: Record<string, Array<ReturnType<typeof deferred>>> = {};
    getAccountMock.mockImplementation((address: string) => {
      const gate = deferred();
      (pending[address] = pending[address] ?? []).push(gate);
      return gate.promise;
    });
    const next = (address: string) => {
      const gate = pending[address]?.shift();
      if (!gate) throw new Error(`no pending request for ${address}`);
      return gate;
    };
    return {
      answer: (address: string, value: unknown) =>
        finish(() => next(address).resolve(value)),
      fail: (address: string) =>
        finish(() => next(address).reject(new Error('offline'))),
    };
  };

  const FAILURES = [
    ['an error-shaped answer', 'answer'],
    ['a rejected request', 'rejection'],
  ] as const;

  const failNext = (
    accounts: ReturnType<typeof holdAccounts>,
    address: string,
    kind: 'answer' | 'rejection',
  ) =>
    kind === 'answer'
      ? accounts.answer(address, errorAnswer)
      : accounts.fail(address);

  const switchTo = (view: ReturnType<typeof render>, address: string) => {
    mockExtension.walletAddress = address;
    view.rerender(panel());
  };

  const expectNoVotePossible = async () => {
    await click('Vote for');
    await click('Vote Against');
    await pressPastDisabled(voteFor());
    await pressPastDisabled(voteAgainst());
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(onBroadcast).not.toHaveBeenCalled();
  };

  it('asks to connect without a wallet, and says nothing about staking more', async () => {
    mockExtension.walletAddress = '';
    await mount();
    expect(getAccountMock).not.toHaveBeenCalled();
    expectNoWallet();
    expectNoStakingHint();
    expect(mockAskedKeys).toContain('proposals:Detail.ConnectWalletToVote');

    await expectNoVotePossible();
    expect(toastError.mock.calls).toEqual([[CONNECT], [CONNECT]]);
  });

  it('shows a skeleton while the balance loads, with no title and no hint', async () => {
    holdAccounts();
    await mount();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
    expectLoading();
    expectNoStakingHint();

    await expectNoVotePossible();
    expect(toastError).not.toHaveBeenCalled();
  });

  it.each([
    ...FAILURES.map(([label, kind]) => [label, kind] as const),
    ['an answer without an account', 'no-account'] as const,
  ])(
    'shows -- with Retry and the load error after %s, never the staking hint',
    async (_label, kind) => {
      const accounts = holdAccounts();
      await mount();
      if (kind === 'no-account') {
        await accounts.answer(WALLET_A, { data: {}, error: '', code: '' });
      } else {
        await failNext(accounts, WALLET_A, kind);
      }
      expect(getAccountMock).toHaveBeenCalledTimes(1);
      expectFailed();
      expectNoStakingHint();
      expect(mockAskedKeys).toEqual(
        expect.arrayContaining([
          'proposals:Detail.StakeLoadError',
          'proposals:Detail.Retry',
        ]),
      );

      await expectNoVotePossible();
      expect(toastError.mock.calls).toEqual([[LOAD_ERROR], [LOAD_ERROR]]);
    },
  );

  it('reads an account the chain does not know as 0 staked, not as a failure', async () => {
    getAccountMock.mockResolvedValue(unknownAccount);
    await mount();
    expect(getAccountMock).toHaveBeenCalledTimes(1);
    expect(stakeCell().textContent).toBe('0.000000 KFI');
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expectButtonTitles(TOOLTIP);
  });

  it.each(FAILURES)(
    'retries after %s: loading, then the fetched amount, and a vote sends exactly that',
    async (_label, kind) => {
      const accounts = holdAccounts();
      await mount();
      await failNext(accounts, WALLET_A, kind);
      expectFailed();

      await click('Retry');
      expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_A]]);
      expectLoading();

      await accounts.answer(WALLET_A, account(6000000));
      expect(stakeCell().textContent).toBe('6.000000 KFI');
      expect(voteFor()).toBeEnabled();
      expect(voteAgainst()).toBeEnabled();
      expect(voteFor()).not.toHaveAttribute('title');

      await click('Vote Against');
      expect(mockWallet.buildTransaction.mock.calls).toEqual([
        [
          [
            {
              contractType: VOTE_CONTRACT_TYPE,
              amount: 6000000,
              proposalId: 29,
              type: 1,
            },
          ],
        ],
      ]);
    },
  );

  it('shows the failure again when the retry fails too', async () => {
    const accounts = holdAccounts();
    await mount();
    await accounts.fail(WALLET_A);
    expectFailed();

    await click('Retry');
    expectLoading();
    await accounts.answer(WALLET_A, errorAnswer);
    expect(getAccountMock).toHaveBeenCalledTimes(2);
    expectFailed();
    await expectNoVotePossible();
  });

  it('shows loading, never the previous amount, after a switch from a loaded wallet, and failed once the new request fails', async () => {
    const accounts = holdAccounts();
    const view = await mount();
    await accounts.answer(WALLET_A, account(5000000));
    expect(stakeCell().textContent).toBe('5.000000 KFI');
    expect(voteFor()).toBeEnabled();

    switchTo(view, WALLET_B);
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);
    expectLoading();
    expect(screen.queryByText('5.000000 KFI')).toBeNull();
    await expectNoVotePossible();
    expect(toastError).not.toHaveBeenCalled();

    await accounts.fail(WALLET_B);
    expectFailed();
    expect(screen.queryByText('5.000000 KFI')).toBeNull();
    await expectNoVotePossible();
  });

  it.each([
    ['a late answer', 'answer'],
    ['a late failure', 'rejection'],
  ] as const)(
    'stays loading for the new wallet when %s of the previous wallet lands',
    async (_label, kind) => {
      const accounts = holdAccounts();
      const view = await mount();
      switchTo(view, WALLET_B);
      expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);
      expectLoading();

      if (kind === 'answer') {
        await accounts.answer(WALLET_A, account(5000000));
      } else {
        await accounts.fail(WALLET_A);
      }
      expectLoading();
      expect(getAccountMock).toHaveBeenCalledTimes(2);
      await expectNoVotePossible();
      expect(toastError).not.toHaveBeenCalled();

      await accounts.fail(WALLET_B);
      expectFailed();
      await expectNoVotePossible();
    },
  );

  it.each([
    ['a late answer', 'answer'],
    ['a late failure', 'rejection'],
  ] as const)(
    'keeps a returned-to wallet loading when %s of its first request lands',
    async (_label, kind) => {
      const accounts = holdAccounts();
      const view = await mount();
      switchTo(view, WALLET_B);
      await accounts.answer(WALLET_B, account(7000000));
      expect(stakeCell().textContent).toBe('7.000000 KFI');

      switchTo(view, WALLET_A);
      expect(getAccountMock.mock.calls).toEqual([
        [WALLET_A],
        [WALLET_B],
        [WALLET_A],
      ]);
      expectLoading();

      if (kind === 'answer') {
        await accounts.answer(WALLET_A, account(5000000));
      } else {
        await accounts.fail(WALLET_A);
      }
      expectLoading();
      expect(getAccountMock).toHaveBeenCalledTimes(3);
      await expectNoVotePossible();

      await accounts.answer(WALLET_A, account(6000000));
      expect(stakeCell().textContent).toBe('6.000000 KFI');
      await click('Vote for');
      expect(mockWallet.buildTransaction.mock.calls[0][0][0].amount).toBe(
        6000000,
      );
    },
  );

  it('goes through loading again on the way back to a loaded wallet, not its earlier amount', async () => {
    const accounts = holdAccounts();
    const view = await mount();
    await accounts.answer(WALLET_A, account(5000000));
    expect(stakeCell().textContent).toBe('5.000000 KFI');

    switchTo(view, WALLET_B);
    switchTo(view, WALLET_A);
    expect(getAccountMock.mock.calls).toEqual([
      [WALLET_A],
      [WALLET_B],
      [WALLET_A],
    ]);
    expectLoading();
    await expectNoVotePossible();

    await accounts.answer(WALLET_A, account(6000000));
    expect(stakeCell().textContent).toBe('6.000000 KFI');
  });

  it('shows loading, not the previous failure, after a switch from a failed wallet', async () => {
    const accounts = holdAccounts();
    const view = await mount();
    await accounts.fail(WALLET_A);
    expectFailed();

    switchTo(view, WALLET_B);
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A], [WALLET_B]]);
    expectLoading();
    expect(screen.queryByText(LOAD_ERROR)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();

    await accounts.answer(WALLET_B, account(7000000));
    expect(stakeCell().textContent).toBe('7.000000 KFI');
    expect(voteFor()).toBeEnabled();
  });

  it('asks to connect after a disconnect during loading, whatever answers later', async () => {
    const accounts = holdAccounts();
    const view = await mount();
    expectLoading();

    switchTo(view, '');
    expectNoWallet();
    await accounts.answer(WALLET_A, account(5000000));
    expectNoWallet();
    expect(screen.queryByText('5.000000 KFI')).toBeNull();
    expect(getAccountMock.mock.calls).toEqual([[WALLET_A]]);
    await expectNoVotePossible();
  });

  it('asks to connect after a disconnect from a failed wallet', async () => {
    const accounts = holdAccounts();
    const view = await mount();
    await accounts.fail(WALLET_A);
    expectFailed();

    switchTo(view, '');
    expectNoWallet();
    expect(screen.queryByText(LOAD_ERROR)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });
});

describe('texts from the locale bundle', () => {
  it('asks the bundle for both button labels and renders its values', async () => {
    serveBalances({ [WALLET_A]: 5000000 });
    await mount();
    expect(mockAskedKeys).toEqual(
      expect.arrayContaining([
        'proposals:Detail.VoteFor',
        'proposals:Detail.VoteAgainst',
      ]),
    );
    expect(enProposals.Detail.VoteFor).toBe('Vote for');
    expect(enProposals.Detail.VoteAgainst).toBe('Vote Against');
    expect(
      screen.getByRole('button', { name: enProposals.Detail.VoteFor }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enProposals.Detail.VoteAgainst }),
    ).toBeInTheDocument();
  });

  it('asks the bundle for the staking hint and shows it on both disabled buttons', async () => {
    serveBalances({ [WALLET_A]: 0 });
    await mount();
    expect(mockAskedKeys).toContain('proposals:Detail.NeedMoreKfi');
    expect(enProposals.Detail.NeedMoreKfi).toBe(TOOLTIP);
    expect(voteFor()).toHaveAttribute('title', enProposals.Detail.NeedMoreKfi);
    expect(voteAgainst()).toHaveAttribute(
      'title',
      enProposals.Detail.NeedMoreKfi,
    );
  });
});
