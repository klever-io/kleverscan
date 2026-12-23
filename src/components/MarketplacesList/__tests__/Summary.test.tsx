import theme from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/shims').reactDomShim(),
);
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/shims').i18nShim(),
);

const mockCount = jest.fn();
const mockListings = jest.fn();
const open = (total: number | undefined, complete = true) => ({
  total,
  byMarketplace: {},
  complete,
});
jest.mock('@/services/requests/marketplace', () => ({
  marketplacesCountCall: (...args: unknown[]) => mockCount(...args),
  openListingsCall: (...args: unknown[]) => mockListings(...args),
  OPEN_LISTINGS_QUERY_KEY: ['marketplaceOpenListings'],
}));

import MarketplacesSummary from '../Summary';

const renderSummary = (client = new QueryClient()) =>
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>
        <MarketplacesSummary />
      </ThemeProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  mockCount.mockReset();
  mockListings.mockReset();
});

afterEach(() => jest.useRealTimers());

describe('MarketplacesSummary', () => {
  it('shows both figures with their labels and sub lines', async () => {
    mockCount.mockResolvedValue(14);
    mockListings.mockResolvedValue(open(1234));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card).toHaveAttribute('aria-label', 'Marketplace statistics');
    expect(card).toHaveTextContent('Marketplaces');
    expect(card).toHaveTextContent('14');
    expect(card).toHaveTextContent('registered on KleverChain');
    expect(card).toHaveTextContent('1,234');
    expect(card).toHaveTextContent('open orders across all marketplaces');
  });

  it('keeps the card and the other figure when one figure fails', async () => {
    mockCount.mockResolvedValue(14);
    mockListings.mockRejectedValue(new Error('boom'));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card).toHaveTextContent('14');
    expect(card).toHaveTextContent('- -');
    expect(card).toHaveTextContent('Active listings');
    expect(card).toHaveTextContent('open orders across all marketplaces');
  });

  it('shows the API total even when the tally is incomplete', async () => {
    mockCount.mockResolvedValue(14);
    mockListings.mockResolvedValue(open(250, false));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card).toHaveTextContent('250');
  });

  it('renders the empty marker for an undefined figure', async () => {
    mockCount.mockResolvedValue(undefined);
    mockListings.mockResolvedValue(open(0));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card).toHaveTextContent('- -');
    expect(card).toHaveTextContent('0');
  });

  it('shows the empty marker when the API reported no usable total', async () => {
    mockCount.mockResolvedValue(14);
    mockListings.mockResolvedValue(open(undefined, false));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card).toHaveTextContent('14');
    expect(card).toHaveTextContent('- -');
  });

  it('keeps the card on screen while a refetch of a failed figure is in flight', async () => {
    jest.useFakeTimers();
    mockCount.mockResolvedValue(14);
    mockListings
      .mockRejectedValueOnce(new Error('boom'))
      .mockReturnValue(new Promise(() => undefined));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(mockListings).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('marketplaces-summary')).toBe(card);
    expect(card).toHaveTextContent('14');
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('keeps the card when both figures fail', async () => {
    mockCount.mockRejectedValue(new Error('a'));
    mockListings.mockRejectedValue(new Error('b'));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card.textContent?.match(/- -/g)).toHaveLength(2);
  });

  it('renders the loading card, with real labels, while loading', async () => {
    mockCount.mockReturnValue(new Promise(() => undefined));
    mockListings.mockResolvedValue(open(1));
    renderSummary();

    const busy = await waitFor(() => {
      const node = document.querySelector('[aria-busy="true"]');
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    expect(busy).toHaveTextContent('Marketplaces');
    expect(busy).toHaveTextContent('open orders across all marketplaces');
    expect(screen.getAllByTestId('skeleton')).toHaveLength(2);
    expect(screen.queryByTestId('marketplaces-summary')).toBeNull();
  });
});

describe('MarketplacesSummary total is not cached when it failed', () => {
  const RETRY_MS = 30_000;

  it('asks for the total again on the refetch interval, then stops', async () => {
    jest.useFakeTimers();
    mockCount.mockResolvedValueOnce(undefined).mockResolvedValue(14);
    mockListings.mockResolvedValue(open(5));
    renderSummary();

    const card = await screen.findByTestId('marketplaces-summary');
    expect(card).toHaveTextContent('- -');
    expect(mockCount).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    await waitFor(() => expect(card).toHaveTextContent('14'));
    expect(mockCount).toHaveBeenCalledTimes(2);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS * 3);
    });
    expect(mockCount).toHaveBeenCalledTimes(2);
  });

  it('asks for the total again on remount when it failed', async () => {
    mockCount.mockResolvedValue(undefined);
    mockListings.mockResolvedValue(open(5));
    const client = new QueryClient();
    const first = renderSummary(client);
    expect(await screen.findByTestId('marketplaces-summary')).toHaveTextContent(
      '- -',
    );
    first.unmount();
    renderSummary(client);
    await waitFor(() => expect(mockCount).toHaveBeenCalledTimes(2));
  });

  it('does not ask for the total again on remount once it is known', async () => {
    mockCount.mockResolvedValue(14);
    mockListings.mockResolvedValue(open(5));
    const client = new QueryClient();
    const first = renderSummary(client);
    expect(await screen.findByTestId('marketplaces-summary')).toHaveTextContent(
      '14',
    );
    first.unmount();
    renderSummary(client);
    expect(screen.getByTestId('marketplaces-summary')).toHaveTextContent('14');
    expect(mockCount).toHaveBeenCalledTimes(1);
  });
});
