import theme from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => value,
}));
jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/shims').reactDomShim(),
);
jest.mock('next-i18next', () => {
  const shim = jest.requireActual('../__mocks__/shims').i18nShim();
  return {
    useTranslation: (...args: unknown[]) => {
      const { t } = shim.useTranslation(...args);
      return {
        t: (key: string, options?: { count?: number }) =>
          t(key).replace('{{count}}', String(options?.count)),
      };
    },
  };
});
jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));

const mockOpen = jest.fn();
jest.mock('@/services/requests/marketplace', () => ({
  openListingsCall: (...args: unknown[]) => mockOpen(...args),
  marketplacesCountCall: jest.fn().mockResolvedValue(3),
  OPEN_LISTINGS_QUERY_KEY: ['marketplaceOpenListings'],
}));

import { ActiveListingsCell } from '../cells';
import { useOpenListings } from '../useOpenListings';
import MarketplacesSummary from '../Summary';

const renderWith = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );

const cell = (id: string) => (
  <div data-testid={`cell-${id}`}>
    <ActiveListingsCell marketplaceId={id} />
  </div>
);

const RETRY_MS = 30_000;

const mountWith = (client: QueryClient, ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );

const partial = {
  total: 9,
  byMarketplace: { a: 2 },
  complete: false,
  retryable: true,
};
const capped = { ...partial, retryable: false };
const whole = { total: 9, byMarketplace: { a: 9 }, complete: true };

beforeEach(() => mockOpen.mockReset());

afterEach(() => jest.useRealTimers());

describe('ActiveListingsCell', () => {
  it('shows a skeleton while the shared request is pending', () => {
    mockOpen.mockReturnValue(new Promise(() => undefined));
    renderWith(cell('a'));
    expect(screen.getAllByTestId('skeleton')).toHaveLength(1);
    expect(screen.queryByText('- -')).toBeNull();
  });

  it('shows the count, and a literal 0 for an unlisted marketplace', async () => {
    mockOpen.mockResolvedValue({
      total: 3,
      byMarketplace: { a: 3 },
      complete: true,
    });
    renderWith(
      <>
        {cell('a')}
        {cell('b')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('3'),
    );
    expect(screen.getByTestId('cell-b')).toHaveTextContent(/^0$/);
  });

  it('shows the empty marker when the request failed', async () => {
    mockOpen.mockRejectedValue(new Error('boom'));
    renderWith(cell('a'));
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
  });

  it('shows the empty marker for every row when the tally is incomplete', async () => {
    mockOpen.mockResolvedValue({
      total: 9,
      byMarketplace: { a: 2 },
      complete: false,
    });
    renderWith(
      <>
        {cell('a')}
        {cell('b')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    expect(screen.getByTestId('cell-b')).toHaveTextContent('- -');
  });
});

describe('ActiveListingsCell with a lower bound', () => {
  const bounded = {
    total: 30,
    byMarketplace: { a: 12 },
    complete: false,
    lowerBound: true,
    retryable: false,
  };

  it('shows the count with a plus, read as "at least" by assistive tech', async () => {
    mockOpen.mockResolvedValue(bounded);
    renderWith(cell('a'));
    const el = await screen.findByTestId('cell-a');
    await waitFor(() => expect(el).toHaveTextContent('12+'));
    expect(el).toHaveTextContent('at least 12');
    expect(screen.getByText('12+')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows 0+ for a marketplace absent from the tally', async () => {
    mockOpen.mockResolvedValue(bounded);
    renderWith(cell('z'));
    await waitFor(() =>
      expect(screen.getByTestId('cell-z')).toHaveTextContent('0+'),
    );
    expect(screen.getByTestId('cell-z')).toHaveTextContent('at least 0');
  });

  it('shows a plain number, no plus, for a complete tally', async () => {
    mockOpen.mockResolvedValue({ ...whole, lowerBound: false });
    renderWith(cell('a'));
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent(/^9$/),
    );
  });

  it('shows the empty marker when neither complete nor a lower bound', async () => {
    mockOpen.mockResolvedValue({ ...bounded, lowerBound: false });
    renderWith(cell('a'));
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
  });
});

describe('one shared request', () => {
  it('makes a single openListingsCall for the summary and several rows', async () => {
    mockOpen.mockResolvedValue({
      total: 6,
      byMarketplace: { a: 4, b: 2 },
      complete: true,
    });
    renderWith(
      <>
        <MarketplacesSummary />
        {cell('a')}
        {cell('b')}
        {cell('c')}
        {cell('d')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('4'),
    );
    expect(screen.getByTestId('cell-c')).toHaveTextContent(/^0$/);
    expect(await screen.findByTestId('marketplaces-summary')).toHaveTextContent(
      '6',
    );
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });
});

describe('an incomplete tally is not cached as a success', () => {
  it('asks again on the refetch interval until the tally is complete', async () => {
    jest.useFakeTimers();
    mockOpen.mockResolvedValueOnce(partial).mockResolvedValue(whole);
    renderWith(
      <>
        <MarketplacesSummary />
        {cell('a')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    expect(mockOpen).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('9'),
    );
    expect(mockOpen).toHaveBeenCalledTimes(2);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS * 3);
    });
    expect(mockOpen).toHaveBeenCalledTimes(2);
  });

  it('asks again on remount while the tally is incomplete', async () => {
    mockOpen.mockResolvedValue(partial);
    const client = new QueryClient();
    const first = mountWith(client, cell('a'));
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    first.unmount();
    mountWith(client, cell('a'));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(2));
  });

  it('does not ask again for a tally the page cap cut off', async () => {
    jest.useFakeTimers();
    mockOpen.mockResolvedValue(capped);
    const client = new QueryClient();
    const first = mountWith(
      client,
      <>
        <MarketplacesSummary />
        {cell('a')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS * 5);
    });
    first.unmount();
    mountWith(client, cell('a'));
    expect(screen.getByTestId('cell-a')).toHaveTextContent('- -');
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it('does not ask again on remount once the tally is complete', async () => {
    mockOpen.mockResolvedValue(whole);
    const client = new QueryClient();
    const first = mountWith(client, cell('a'));
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('9'),
    );
    first.unmount();
    mountWith(client, cell('a'));
    expect(screen.getByTestId('cell-a')).toHaveTextContent('9');
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it('asks again after a failed request', async () => {
    jest.useFakeTimers();
    mockOpen.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(whole);
    renderWith(
      <>
        <MarketplacesSummary />
        {cell('a')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('9'),
    );
    expect(mockOpen).toHaveBeenCalledTimes(2);
  });
});

describe('only the summary polls', () => {
  it('does not refetch on the interval for rows alone while incomplete', async () => {
    jest.useFakeTimers();
    mockOpen.mockResolvedValue(partial);
    renderWith(
      <>
        {cell('a')}
        {cell('b')}
        {cell('c')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    expect(mockOpen).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS * 3);
    });
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it('refetches on the interval once, however many rows share the query', async () => {
    jest.useFakeTimers();
    mockOpen.mockResolvedValue(partial);
    renderWith(
      <>
        <MarketplacesSummary />
        {cell('a')}
        {cell('b')}
        {cell('c')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    expect(mockOpen).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(2));
  });

  it('updates a row when the summary refetch completes the tally', async () => {
    jest.useFakeTimers();
    mockOpen.mockResolvedValueOnce(partial).mockResolvedValue(whole);
    renderWith(
      <>
        <MarketplacesSummary />
        {cell('a')}
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('- -'),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    await waitFor(() =>
      expect(screen.getByTestId('cell-a')).toHaveTextContent('9'),
    );
  });
});

describe('useOpenListings after a failed first request', () => {
  const Probe: React.FC = () => {
    const { pending, failed } = useOpenListings({ poll: true });
    return <div data-testid="probe">{`${pending}|${failed}`}</div>;
  };

  it('stays failed, not pending, while the interval refetch is in flight', async () => {
    jest.useFakeTimers();
    mockOpen
      .mockRejectedValueOnce(new Error('boom'))
      .mockReturnValue(new Promise(() => undefined));
    renderWith(<Probe />);
    await waitFor(() =>
      expect(screen.getByTestId('probe')).toHaveTextContent('false|true'),
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('probe')).toHaveTextContent('false|true');
  });

  it('is pending during the very first request', () => {
    mockOpen.mockReturnValue(new Promise(() => undefined));
    renderWith(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('true|false');
  });
});
