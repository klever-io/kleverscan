import theme from '@/styles/theme';
import darkTheme from '@/styles/theme/dark';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('next-i18next', () => {
  const bundle = jest.requireActual(
    '../../../../public/locales/en/proposals.json',
  );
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
        const path = key.includes(':') ? key.split(':')[1] : key;
        const value = lookup(path);
        if (typeof value !== 'string')
          throw new Error(`missing proposals locale key: ${key}`);
        return value.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
          options && name in options ? String(options[name]) : whole,
        );
      },
    }),
  };
});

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

const mockCounts = jest.fn();
const mockTotal = jest.fn();
jest.mock('@/services/requests/proposals', () => ({
  requestProposalCounts: () => mockCounts(),
  requestProposalTotal: () => mockTotal(),
}));

let mockDeferred = true;
jest.mock('@/components/DataList/useDeferred', () => ({
  useDeferred: () => mockDeferred,
}));

import enProposals from '../../../../public/locales/en/proposals.json';
import ProposalsSummary, { fetchProposalFigures } from '../Summary';
import { PROPOSAL_RETRY_MS } from '../summaryFigures';

const renderSummary = (
  appTheme: typeof theme = theme,
  queries: Record<string, unknown> = { retry: false, gcTime: 0 },
) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries } })}
    >
      <ThemeProvider theme={appTheme}>
        <ProposalsSummary />
      </ThemeProvider>
    </QueryClientProvider>,
  );

const loaded = async (): Promise<HTMLElement> =>
  waitFor(() => screen.getByTestId('proposals-summary'));

const tile = (key: string) => within(screen.getByTestId(`summary-tile-${key}`));

describe('ProposalsSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDeferred = true;
    mockCounts.mockResolvedValue({ active: 1, approved: 2, denied: 26 });
    mockTotal.mockResolvedValue(29);
  });

  it('shows the four figures with their sub-lines and the explanation', async () => {
    renderSummary();
    const card = await loaded();

    expect(card).toHaveAttribute('aria-label', 'Proposal statistics');
    expect(tile('total').getByText('29')).toBeInTheDocument();
    expect(tile('total').getByText('since network launch')).toBeInTheDocument();
    expect(tile('active').getByText('1')).toBeInTheDocument();
    expect(tile('active').getByText('open for voting')).toBeInTheDocument();
    expect(tile('approved').getByText('2')).toBeInTheDocument();
    expect(
      tile('approved').getByText('6.90% of all proposals'),
    ).toBeInTheDocument();
    expect(tile('denied').getByText('26')).toBeInTheDocument();
    expect(
      tile('denied').getByText('89.7% of all proposals'),
    ).toBeInTheDocument();
    expect(within(card).getByText(enProposals.ProposalsInfo)).toBeVisible();
  });

  it('shows -- for the one number that did not arrive, never 0', async () => {
    mockCounts.mockResolvedValue({
      active: 1,
      approved: undefined,
      denied: 26,
    });
    renderSummary();
    await loaded();

    expect(tile('approved').getByText('--')).toBeInTheDocument();
    expect(tile('approved').queryByText('0')).toBeNull();
    expect(tile('approved').queryByText(/of all proposals/)).toBeNull();
    // The opposite: the figures that did arrive are untouched.
    expect(tile('denied').getByText('26')).toBeInTheDocument();
    expect(tile('total').getByText('29')).toBeInTheDocument();
  });

  describe('retry while incomplete', () => {
    afterEach(() => jest.useRealTimers());

    const tick = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };

    it('does not refetch a complete result on the short interval', async () => {
      jest.useFakeTimers();
      renderSummary();
      await loaded();
      expect(mockCounts).toHaveBeenCalledTimes(1);

      await tick(PROPOSAL_RETRY_MS * 3);

      expect(mockCounts).toHaveBeenCalledTimes(1);
    });

    it('waits for the interval when every count fails, without retries of its own', async () => {
      jest.useFakeTimers();
      mockCounts.mockResolvedValue({
        active: undefined,
        approved: undefined,
        denied: undefined,
      });
      mockTotal.mockResolvedValue(undefined);
      // The app's client keeps react-query's default of three retries.
      renderSummary(theme, { gcTime: 0 });
      await tick(0);
      expect(mockCounts).toHaveBeenCalledTimes(1);

      // Default retries would land at 1s, 2s and 4s.
      await tick(PROPOSAL_RETRY_MS - 1000);
      expect(mockCounts).toHaveBeenCalledTimes(1);

      await tick(1000);
      expect(mockCounts).toHaveBeenCalledTimes(2);
    });

    it('refetches a result with one missing count, then stops once complete', async () => {
      jest.useFakeTimers();
      mockCounts
        .mockResolvedValueOnce({ active: 1, approved: undefined, denied: 26 })
        .mockResolvedValue({ active: 1, approved: 2, denied: 26 });
      renderSummary();
      await loaded();
      expect(tile('approved').getByText('--')).toBeInTheDocument();
      expect(mockCounts).toHaveBeenCalledTimes(1);

      await tick(PROPOSAL_RETRY_MS);
      expect(mockCounts).toHaveBeenCalledTimes(2);
      expect(tile('approved').getByText('2')).toBeInTheDocument();

      await tick(PROPOSAL_RETRY_MS * 3);
      expect(mockCounts).toHaveBeenCalledTimes(2);
    });
  });

  it('keeps the card and the explanation when every number is missing', async () => {
    mockCounts.mockResolvedValue({
      active: undefined,
      approved: undefined,
      denied: undefined,
    });
    mockTotal.mockResolvedValue(undefined);
    renderSummary();
    const card = await loaded();

    ['total', 'active', 'approved', 'denied'].forEach(key =>
      expect(tile(key).getByText('--')).toBeInTheDocument(),
    );
    expect(within(card).getByText(enProposals.ProposalsInfo)).toBeVisible();
    expect(card).not.toHaveAttribute('aria-busy');
    expect(screen.queryAllByTestId('legend-active')).toHaveLength(0);
  });

  it('renders four tile placeholders and the real explanation while loading', () => {
    mockCounts.mockReturnValue(new Promise(() => undefined));
    mockTotal.mockReturnValue(new Promise(() => undefined));
    renderSummary();

    const card = screen.getByTestId('proposals-summary-loading');
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByTestId('summary-tile-placeholder')).toHaveLength(4);
    expect(within(card).getByText(enProposals.ProposalsInfo)).toBeVisible();
    expect(screen.queryByTestId('proposals-summary')).toBeNull();
  });

  it('sizes each legend placeholder as one line of the legend font, with no margin', () => {
    mockCounts.mockReturnValue(new Promise(() => undefined));
    mockTotal.mockReturnValue(new Promise(() => undefined));
    renderSummary();

    const bars = within(
      screen.getByTestId('proposals-summary-loading'),
    ).getAllByTestId('skeleton');
    const legend = bars.slice(-3) as HTMLElement[];

    expect(legend).toHaveLength(3);
    legend.forEach(bar => {
      expect(bar.style.fontSize).toBe('0.75rem');
      expect(bar.style.margin).toBe('');
    });
    expect(bars.slice(0, -3).every(bar => bar.style.fontSize === '')).toBe(
      true,
    );
  });

  it('does not ask for anything before the page has gone quiet, then does', async () => {
    mockDeferred = false;
    const view = renderSummary();

    expect(screen.getByTestId('proposals-summary-loading')).toBeTruthy();
    expect(mockCounts).not.toHaveBeenCalled();
    expect(mockTotal).not.toHaveBeenCalled();
    view.unmount();

    mockDeferred = true;
    renderSummary();
    await loaded();
    expect(mockCounts).toHaveBeenCalledTimes(1);
    expect(mockTotal).toHaveBeenCalledTimes(1);
  });

  it('draws the three statuses and an Other remainder when the total is larger', async () => {
    mockCounts.mockResolvedValue({ active: 1, approved: 2, denied: 3 });
    mockTotal.mockResolvedValue(30);
    renderSummary();
    await loaded();

    const bar = screen.getByTestId('proposals-bar');
    expect(
      Array.from(bar.children).map(el => el.getAttribute('data-segment')),
    ).toEqual(['active', 'approved', 'denied', 'other']);
    expect(screen.getByTestId('legend-other')).toHaveTextContent('Other80%');
    expect(bar).toHaveAttribute('aria-label', expect.stringContaining('Other'));
  });

  it('draws no Other segment when the statuses explain the whole total', async () => {
    mockCounts.mockResolvedValue({ active: 1, approved: 2, denied: 3 });
    mockTotal.mockResolvedValue(6);
    renderSummary();
    await loaded();

    expect(screen.getByTestId('legend-denied')).toHaveTextContent('Denied50%');
    expect(screen.queryByTestId('legend-other')).toBeNull();
  });
});

describe('fetchProposalFigures', () => {
  beforeEach(() => {
    mockCounts.mockResolvedValue({ active: 1, approved: 2, denied: 26 });
    mockTotal.mockResolvedValue(29);
  });

  it('throws when every number is missing so the query retries', async () => {
    mockCounts.mockResolvedValue({
      active: undefined,
      approved: undefined,
      denied: undefined,
    });
    mockTotal.mockResolvedValue(undefined);

    await expect(fetchProposalFigures()).rejects.toThrow();
  });

  it('resolves with what arrived when only some numbers are missing', async () => {
    mockTotal.mockResolvedValue(undefined);

    await expect(fetchProposalFigures()).resolves.toEqual({
      total: undefined,
      active: 1,
      approved: 2,
      denied: 26,
    });
  });

  it('draws the denied segment in the brighter red on the dark theme only', async () => {
    const deniedColor = async (appTheme: typeof theme): Promise<string> => {
      const { unmount } = renderSummary(appTheme);
      const card = await loaded();
      const segment = card.querySelector('[data-segment="denied"]');
      const color = getComputedStyle(segment as Element).backgroundColor;
      unmount();
      return color;
    };
    const toRgb = (color: string): string => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = color;
      return probe.style.backgroundColor;
    };

    expect(await deniedColor(darkTheme as typeof theme)).toBe(toRgb('#FF4465'));
    expect(await deniedColor(theme)).toBe(toRgb(theme.red));
  });
});
