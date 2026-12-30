import ProposalDetails, { getServerSideProps } from '@/pages/proposal/[number]';
import { fetchProposal } from '@/services/requests/proposals/detail';
import theme from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GetServerSidePropsContext } from 'next';
import React, { act } from 'react';
import { ThemeProvider } from 'styled-components';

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

jest.mock('next-i18next', () => {
  const bundle = require('../../../../public/locales/en/proposals.json');
  const lookup = (path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        bundle,
      );
  return {
    useTranslation: () => ({
      t: (key: string, options?: Record<string, unknown>) => {
        if (key.startsWith('common:')) return key.split(':')[1];
        const value = lookup(key.includes(':') ? key.split(':')[1] : key);
        if (typeof value !== 'string') {
          throw new Error(`missing proposals locale key: ${key}`);
        }
        return value.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
          options && name in options ? String(options[name]) : whole,
        );
      },
    }),
  };
});

jest.mock('@/components/FittedText/useMiddleFit', () => ({
  useMiddleFit: (value: string) => ({ ref: { current: null }, shown: value }),
}));

jest.mock('@/components/Contract', () => ({
  HashComponent: ({
    hash,
    setHash,
  }: {
    hash: string;
    setHash: (hash: string | null) => void;
  }) => (
    <div>
      <div data-testid="tx-hash">{hash}</div>
      <button onClick={() => setHash(null)}>close hash</button>
    </div>
  ),
}));

jest.mock('@/components/Layout/Title', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

const mockSettlers: Array<(hash: string) => void> = [];

// Like the real panel, a slow vote reports through the props of its click.
jest.mock('@/components/ProposalDetail/VotePanel', () => ({
  __esModule: true,
  default: ({
    proposalId,
    status,
    onBroadcast,
  }: {
    proposalId: number;
    status: unknown;
    onBroadcast: (proposalId: number, hash: string) => void;
  }) => (
    <div data-testid="vote-panel">
      {`${proposalId} ${String(status)}`}
      <button onClick={() => onBroadcast(proposalId, `hash-of-${proposalId}`)}>
        mock vote
      </button>
      <button
        onClick={() => {
          new Promise<string>(done => mockSettlers.push(done)).then(hash =>
            onBroadcast(proposalId, hash),
          );
        }}
      >
        mock slow vote
      </button>
    </div>
  ),
}));

jest.mock('@/components/ProposalDetail/Voters', () => ({
  __esModule: true,
  default: ({ proposalNumber }: { proposalNumber: number }) => (
    <div data-testid="voters">{proposalNumber}</div>
  ),
}));

jest.mock('@/services/requests/proposals', () => ({
  dataOverviewCall: jest.fn(async () => ({ epochNumber: 10 })),
  dataNetworkParams: jest.fn(async () => ({})),
}));

jest.mock('@/services/requests/proposals/detail', () => ({
  fetchProposal: jest.fn(),
}));

jest.mock('next-i18next/serverSideTranslations', () => ({
  serverSideTranslations: jest.fn(async () => ({ _nextI18Next: {} })),
}));

const fetchMock = fetchProposal as jest.Mock;
const proposal = {
  proposalId: 29,
  proposalStatus: 'ActiveProposal',
  proposer: 'klv1proposer',
  txHash: 'abcd',
  epochStart: 1,
  epochEnd: 5,
  description: 'hello',
  parameters: {},
  votes: { '0': '0', '1': '0' },
  totalStakedString: '1000000',
};

const context = (number: unknown): GetServerSidePropsContext =>
  ({
    params: { number },
    locale: 'en',
  }) as unknown as GetServerSidePropsContext;

beforeEach(() => {
  fetchMock.mockReset();
  mockSettlers.length = 0;
});

describe('getServerSideProps number validation', () => {
  it('fetches and renders a valid number', async () => {
    fetchMock.mockResolvedValue({ status: 'ok', proposal });
    const result: any = await getServerSideProps(context('29'));
    expect(fetchMock).toHaveBeenCalledWith(29);
    expect(result.props.number).toBe(29);
    expect(result.props.proposal).toEqual(proposal);
  });

  it('falls back to the en locale when the request carries none', async () => {
    const { serverSideTranslations } = jest.requireMock(
      'next-i18next/serverSideTranslations',
    );
    serverSideTranslations.mockClear();
    fetchMock.mockResolvedValue({ status: 'ok', proposal });
    await getServerSideProps({
      params: { number: '29' },
    } as unknown as GetServerSidePropsContext);

    expect(serverSideTranslations.mock.calls[0][0]).toBe('en');
  });

  it('accepts 0, which the API then answers as missing', async () => {
    fetchMock.mockResolvedValue({ status: 'ok', proposal });
    const result: any = await getServerSideProps(context('0'));
    expect(fetchMock).toHaveBeenCalledWith(0);
    expect(result.props.number).toBe(0);
  });

  it.each([
    ['negative', '-1'],
    ['fractional', '3.5'],
    ['leading zero', '007'],
    ['huge', '99999999999999999999'],
    ['Infinity', 'Infinity'],
    ['NaN', 'NaN'],
    ['text', 'abc'],
    ['empty', ''],
    ['array', ['1', '2']],
    ['missing', undefined],
  ])(
    'answers notFound for a %s number without calling the API',
    async (_n, raw) => {
      fetchMock.mockResolvedValue({ status: 'ok', proposal });
      const result = await getServerSideProps(context(raw));
      expect(result).toEqual({ notFound: true });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('answers notFound when the proposal is missing', async () => {
    fetchMock.mockResolvedValue({ status: 'missing' });
    expect(await getServerSideProps(context('999'))).toEqual({
      notFound: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(999);
  });

  it('still renders the page when the request errored, with no proposal', async () => {
    fetchMock.mockResolvedValue({ status: 'error' });
    const result: any = await getServerSideProps(context('29'));
    expect(result.notFound).toBeUndefined();
    expect(result.props.number).toBe(29);
    expect(result.props.proposal).toBeNull();
  });
});

const pageClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const page = (
  client: QueryClient,
  number: number,
  initial: Record<string, any> | null,
) => (
  <QueryClientProvider client={client}>
    <ThemeProvider theme={theme}>
      <ProposalDetails number={number} proposal={initial} />
    </ThemeProvider>
  </QueryClientProvider>
);

const renderPage = (initial: Record<string, any> | null) =>
  render(page(pageClient(), 29, initial));

describe('page', () => {
  it('renders the cards, the vote panel and the voters from the server data', () => {
    renderPage(proposal);
    expect(screen.getByText('#29')).toBeInTheDocument();
    expect(screen.getByTestId('vote-panel')).toHaveTextContent(
      '29 ActiveProposal',
    );
    expect(screen.getByTestId('voters')).toHaveTextContent('29');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the vote panel mounted and hands it the status once the proposal is not active', () => {
    renderPage({ ...proposal, proposalStatus: 'ApprovedProposal' });
    expect(screen.getByText('#29')).toBeInTheDocument();
    expect(screen.getByTestId('vote-panel')).toHaveTextContent(
      '29 ApprovedProposal',
    );
  });

  it.each([
    ['DeniedProposal', false],
    ['ApprovedProposal', false],
    ['ActiveProposal', true],
  ])(
    'hands the status %s to the votes card, which says what is still needed only while open',
    (proposalStatus, open) => {
      renderPage({ ...proposal, proposalStatus });
      expect(screen.getByTestId('vote-panel')).toHaveTextContent(
        `29 ${proposalStatus}`,
      );
      expect(screen.getByText('To pass')).toBeInTheDocument();
      expect(screen.queryAllByText(/more needed/)).toHaveLength(open ? 1 : 0);
    },
  );

  it('shows an inline failure with Retry instead of endless skeletons', async () => {
    fetchMock.mockResolvedValue({ status: 'error' });
    renderPage(null);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(2);
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);

    fetchMock.mockResolvedValue({ status: 'ok', proposal });
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
    expect(await screen.findByText('#29')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('transaction hash banner', () => {
  let scrollSpy: jest.SpyInstance;
  beforeEach(() => {
    scrollSpy = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });
  afterEach(() => scrollSpy.mockRestore());

  const vote = () =>
    fireEvent.click(screen.getByRole('button', { name: 'mock vote' }));

  it('drops the banner when the page moves on to another proposal', () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    expect(screen.queryByTestId('tx-hash')).toBeNull();
    vote();
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-29');

    view.rerender(page(client, 30, { ...proposal, proposalId: 30 }));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('30');
    expect(screen.queryByTestId('tx-hash')).toBeNull();

    view.rerender(page(client, 29, proposal));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('29');
    expect(screen.queryByTestId('tx-hash')).toBeNull();
  });

  it('keeps the banner while the page stays on the same proposal', () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    vote();
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-29');

    view.rerender(page(client, 29, { ...proposal, description: 'edited' }));
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-29');
  });

  it('shows the banner of a vote on the proposal it moved to', () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    vote();
    view.rerender(page(client, 30, { ...proposal, proposalId: 30 }));
    expect(screen.queryByTestId('tx-hash')).toBeNull();

    vote();
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-30');
  });

  const slowVote = () =>
    fireEvent.click(screen.getByRole('button', { name: 'mock slow vote' }));

  const settleVote = (index: number, hash: string) =>
    act(async () => {
      mockSettlers[index](hash);
      await new Promise(done => setTimeout(done, 0));
    });

  const other = { ...proposal, proposalId: 30 };

  it('shows a slow vote under the proposal it was cast on while the user stays', async () => {
    render(page(pageClient(), 29, proposal));
    slowVote();
    expect(mockSettlers).toHaveLength(1);
    expect(screen.queryByTestId('tx-hash')).toBeNull();

    await settleVote(0, 'hash-slow-29');
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-slow-29');
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('29');
  });

  it('never shows a vote that settles late under the proposal the user moved to', async () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    slowVote();
    expect(mockSettlers).toHaveLength(1);

    view.rerender(page(client, 30, other));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('30');
    await settleVote(0, 'hash-late-29');
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('30');
    expect(screen.queryByTestId('tx-hash')).toBeNull();

    // The hash did land: it shows once the user is back on its own proposal.
    view.rerender(page(client, 29, proposal));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('29');
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-late-29');
  });

  it('shows a vote that settled while the user was away once, then drops it on leaving', async () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    slowVote();
    view.rerender(page(client, 30, other));
    await settleVote(0, 'hash-late-29');

    view.rerender(page(client, 29, proposal));
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-late-29');

    view.rerender(page(client, 30, other));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('30');
    expect(screen.queryByTestId('tx-hash')).toBeNull();
    view.rerender(page(client, 29, proposal));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('29');
    expect(screen.queryByTestId('tx-hash')).toBeNull();
  });

  it('keeps the banner on screen when a vote on another proposal settles later', async () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    slowVote();
    view.rerender(page(client, 30, other));
    vote();
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-30');

    await settleVote(0, 'hash-late-29');
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-30');

    view.rerender(page(client, 29, proposal));
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-late-29');
  });

  it('shows a vote that settles after the user came back to its proposal', async () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    slowVote();
    view.rerender(page(client, 30, other));
    view.rerender(page(client, 29, proposal));
    expect(screen.queryByTestId('tx-hash')).toBeNull();

    await settleVote(0, 'hash-late-29');
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-late-29');
  });

  it('closes only the banner on screen', async () => {
    const client = pageClient();
    const view = render(page(client, 29, proposal));
    slowVote();
    view.rerender(page(client, 30, other));
    vote();
    await settleVote(0, 'hash-late-29');
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-of-30');

    fireEvent.click(screen.getByRole('button', { name: 'close hash' }));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('30');
    expect(screen.queryByTestId('tx-hash')).toBeNull();

    view.rerender(page(client, 29, proposal));
    expect(screen.getByTestId('tx-hash')).toHaveTextContent('hash-late-29');
    fireEvent.click(screen.getByRole('button', { name: 'close hash' }));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent('29');
    expect(screen.queryByTestId('tx-hash')).toBeNull();
  });
});

describe('proposal query', () => {
  const key = ['proposalDetail', 29];
  const retryingClient = () =>
    new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
  // react-query notifies its observers on a later tick than the fetch itself.
  const refetch = (client: QueryClient) =>
    act(async () => {
      await client.refetchQueries({ queryKey: key });
      await new Promise(done => setTimeout(done, 30));
    });
  const idle = () =>
    act(async () => {
      await new Promise(done => setTimeout(done, 30));
    });

  it('keeps the loaded proposal on screen when a refetch fails', async () => {
    const client = pageClient();
    render(page(client, 29, proposal));
    expect(screen.getByText('#29')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue({ status: 'error' });
    await refetch(client);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('#29')).toBeInTheDocument();
    expect(screen.getByTestId('vote-panel')).toHaveTextContent(
      '29 ActiveProposal',
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(client.getQueryState(key)?.status).toBe('error');
    expect(client.getQueryData(key)).toEqual({ status: 'ok', proposal });
  });

  it('takes the newer proposal when a refetch succeeds', async () => {
    const client = pageClient();
    render(page(client, 29, proposal));
    expect(screen.getByTestId('vote-panel')).toHaveTextContent(
      '29 ActiveProposal',
    );

    fetchMock.mockResolvedValue({
      status: 'ok',
      proposal: { ...proposal, proposalStatus: 'ApprovedProposal' },
    });
    await refetch(client);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('vote-panel')).toHaveTextContent(
      '29 ApprovedProposal',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('recovers on a later refetch after one that failed', async () => {
    const client = pageClient();
    render(page(client, 29, proposal));
    fetchMock.mockResolvedValue({ status: 'error' });
    await refetch(client);
    expect(client.getQueryState(key)?.status).toBe('error');

    fetchMock.mockResolvedValue({
      status: 'ok',
      proposal: { ...proposal, proposalStatus: 'DeniedProposal' },
    });
    await refetch(client);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('vote-panel')).toHaveTextContent(
      '29 DeniedProposal',
    );
    expect(client.getQueryState(key)?.status).toBe('success');
  });

  it('retries a failed first load on its own, without the failure card', async () => {
    fetchMock
      .mockResolvedValueOnce({ status: 'error' })
      .mockResolvedValueOnce({ status: 'ok', proposal });
    render(page(retryingClient(), 29, null));
    expect(await screen.findByText('#29')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the failure card once the retries of a first load are used up, and Retry loads it', async () => {
    fetchMock.mockResolvedValue({ status: 'error' });
    render(page(retryingClient(), 29, null));
    expect(await screen.findAllByRole('alert')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('#29')).toBeNull();

    fetchMock.mockResolvedValue({ status: 'ok', proposal });
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
    expect(await screen.findByText('#29')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the failure card for a missing proposal without retrying it', async () => {
    const client = retryingClient();
    fetchMock.mockResolvedValue({ status: 'missing' });
    render(page(client, 29, null));
    expect(await screen.findAllByRole('alert')).toHaveLength(2);
    await idle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(key)?.status).toBe('success');
    expect(client.getQueryData(key)).toEqual({ status: 'missing' });

    fetchMock.mockResolvedValue({ status: 'ok', proposal });
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
    expect(await screen.findByText('#29')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('replaces a loaded proposal with the failure card when a refetch says it is missing', async () => {
    const client = pageClient();
    render(page(client, 29, proposal));
    expect(screen.getByText('#29')).toBeInTheDocument();

    fetchMock.mockResolvedValue({ status: 'missing' });
    await refetch(client);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(screen.queryByText('#29')).toBeNull();
  });
});

describe('network parameters query', () => {
  it('registers under its own key, not the one of the proposal form', async () => {
    const { dataNetworkParams } = jest.requireMock(
      '@/services/requests/proposals',
    );
    dataNetworkParams.mockClear();
    const client = pageClient();
    render(page(client, 29, proposal));
    await waitFor(() =>
      expect(client.getQueryState(['networkParameters'])?.status).toBe(
        'success',
      ),
    );
    expect(dataNetworkParams).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['networkParameters'])).toEqual({});
    expect(
      client.getQueryCache().find({ queryKey: ['paramsList'] }),
    ).toBeUndefined();
  });
});
