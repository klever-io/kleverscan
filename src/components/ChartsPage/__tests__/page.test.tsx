import theme from '@/styles/theme';
import darkTheme from '@/styles/theme/dark';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}(${Object.values(options).join(',')})` : key,
  }),
}));
jest.mock('next-i18next/serverSideTranslations', () => ({
  serverSideTranslations: jest.fn(),
}));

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

jest.mock('@/contexts/theme', () => ({
  useTheme: () => ({ theme: jest.requireActual('@/styles/theme').default }),
}));

const mockRouter = {
  pathname: '/charts',
  query: {} as Record<string, string | string[]>,
  replace: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
};
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));

// The title's arrow is an SVG import, which jest hands over as a plain object.
jest.mock('@/components/Layout/Title', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

jest.mock('@/services/requests/charts', () => ({
  blockStatsByDayCall: jest.fn(),
  transactionsByDayCall: jest.fn(),
}));

// recharts measures its container, which jsdom reports as 0x0. The stand-ins
// print the props the chart hands over, and hover the newest point.
jest.mock('recharts', () => {
  const ReactLib = jest.requireActual('react');
  const Box = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    ResponsiveContainer: Box,
    ComposedChart: ({
      data,
      children,
    }: {
      data: { day: number }[];
      children?: React.ReactNode;
    }) => (
      <div data-testid="plot" data-points={data.length}>
        {ReactLib.Children.map(children, (child: React.ReactElement) =>
          child && child.type === Tooltip
            ? ReactLib.cloneElement(child, { last: data[data.length - 1] })
            : child,
        )}
      </div>
    ),
    CartesianGrid: () => null,
    XAxis: ({ ticks }: { ticks: string[] }) => (
      <i data-testid="ticks">{ticks.join('|')}</i>
    ),
    YAxis: ({ allowDecimals }: { allowDecimals: boolean }) => (
      <i data-testid="y-axis" data-decimals={String(allowDecimals)} />
    ),
    Tooltip,
    Area: ({ dataKey }: { dataKey: string }) => (
      <i data-testid="area">{dataKey}</i>
    ),
    Line: ({ dataKey }: { dataKey: string }) => (
      <i data-testid="line">{dataKey}</i>
    ),
  };

  function Tooltip({
    content,
    last,
  }: {
    content: React.ReactElement;
    last?: { day: number };
  }) {
    return ReactLib.cloneElement(content, {
      active: true,
      payload: last ? [{ payload: last }] : [],
    });
  }
});

import {
  blockStatsByDayCall,
  transactionsByDayCall,
} from '@/services/requests/charts';
import { DAY_MS, lastCompleteDay } from '@/services/requests/charts/series';
import ChartsPage, { getServerSideProps } from '@/pages/charts';
import { GetServerSidePropsContext } from 'next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import ChartTooltip from '../ChartTooltip';
import { seriesColor } from '../charts';
import PeriodSelect from '../PeriodSelect';
import SeriesChart from '../SeriesChart';

const statsCall = blockStatsByDayCall as jest.Mock;
const countsCall = transactionsByDayCall as jest.Mock;

// A pinned clock: the real one could cross UTC midnight during a run.
const NOON = Date.UTC(2026, 0, 15, 12);
let now = NOON;
const today = () => lastCompleteDay(now) + DAY_MS;

// Both routes answer with the day in progress first; its partial figures
// must never reach the page.
const statsFor = (days: number) =>
  Array.from({ length: days + 1 }, (_, back) => ({
    date: today() - back * DAY_MS,
    totalMinted: back === 0 ? 777_000_000 : 2_000_000,
    totalBurned: 1_000_000,
    totalBlockRewards: 0,
    totalTxRewards: 0,
    totalStakingRewards: 0,
    totalKappsFees: 0,
  }));

const countsFor = (days: number) =>
  Array.from({ length: days + 1 }, (_, back) => ({
    key: today() - back * DAY_MS,
    doc_count: back === 0 ? 999 : 10,
  }));

let resize: ((width: number) => void) | undefined;

beforeAll(() => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    constructor(
      callback: (entries: { contentRect: { width: number } }[]) => void,
    ) {
      resize = width => callback([{ contentRect: { width } }]);
    }
    observe() {}
    disconnect() {}
  };
});

beforeEach(() => {
  now = NOON;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  mockRouter.query = {};
  mockRouter.replace.mockReset();
  statsCall.mockReset();
  countsCall.mockReset();
  statsCall.mockImplementation(async (period: number) => statsFor(period));
  countsCall.mockImplementation(async (period: number) => countsFor(period));
});

afterEach(() => jest.restoreAllMocks());

const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );

const busy = () => document.querySelectorAll('[aria-busy="true"]').length;
const settle = () => waitFor(() => expect(busy()).toBe(0));

describe('ChartTooltip', () => {
  const rowsFor = (day: number) =>
    day === 5
      ? {
          date: '21 Dec',
          rows: [{ key: 'a', label: 'Minted', color: '#fff', value: '1 KLV' }],
        }
      : undefined;
  const show = (props: object) =>
    wrap(<ChartTooltip rowsFor={rowsFor} {...props} />).container;

  it('prints the date and the exact figures of the hovered day', () => {
    const box = show({ active: true, payload: [{ payload: { day: 5 } }] });
    expect(box.textContent).toBe('21 DecMinted1 KLV');
  });

  it('draws nothing when not hovered, even with a day in hand', () => {
    const box = show({ active: false, payload: [{ payload: { day: 5 } }] });
    expect(box.textContent).toBe('');
  });

  it('draws nothing without a day or for a day it has no figures for', () => {
    expect(show({ active: true, payload: [] }).textContent).toBe('');
    expect(show({ active: true }).textContent).toBe('');
    expect(
      show({ active: true, payload: [{ payload: { day: 6 } }] }).textContent,
    ).toBe('');
  });
});

describe('SeriesChart', () => {
  const points = Array.from({ length: 30 }, (_, index) => ({
    day: index,
    label: `d${index}`,
    a: index,
  }));
  const show = (props: object = {}) =>
    wrap(
      <SeriesChart
        label="Daily transactions"
        points={points}
        lines={[{ key: 'a', color: '#fff' }]}
        rowsFor={() => undefined}
        {...props}
      />,
    );

  it('spaces the date labels by the measured width and ends on the newest', () => {
    show();
    // Unmeasured: the floor of two labels, never a crowded axis.
    expect(screen.getByTestId('ticks').textContent).toBe('d0|d29');
    // 300px leaves (300 - 52 - 24) / 56 = 4 slots; 30 points step by 10.
    act(() => resize?.(300));
    expect(screen.getByTestId('ticks').textContent).toBe('d9|d19|d29');
    // A wide card stops at seven slots: a step of 5 gives six labels.
    act(() => resize?.(2000));
    expect(screen.getByTestId('ticks').textContent).toBe(
      'd4|d9|d14|d19|d24|d29',
    );
  });

  it('still draws where the browser cannot measure', () => {
    const holder = globalThis as { ResizeObserver?: unknown };
    const real = holder.ResizeObserver;
    delete holder.ResizeObserver;
    try {
      show();
      expect(screen.getByTestId('ticks').textContent).toBe('d0|d29');
    } finally {
      holder.ResizeObserver = real;
    }
  });

  it('draws lines with decimals by default, areas and whole numbers on request', () => {
    const first = show();
    expect(screen.getByTestId('line').textContent).toBe('a');
    expect(screen.queryByTestId('area')).toBeNull();
    expect(screen.getByTestId('y-axis').dataset.decimals).toBe('true');
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Daily transactions',
    );
    first.unmount();

    show({ area: true, wholeNumbers: true });
    expect(screen.getByTestId('area').textContent).toBe('a');
    expect(screen.queryByTestId('line')).toBeNull();
    expect(screen.getByTestId('y-axis').dataset.decimals).toBe('false');
  });
});

describe('seriesColor', () => {
  it('gives the dark theme its own, lighter set', () => {
    const dark = { ...theme, dark: true };
    expect(seriesColor('primary', dark)).toBe('#C95ED4');
    expect(seriesColor('secondary', dark)).toBe('#B28DF6');
    expect(seriesColor('burn', dark)).toBe('#FF4465');
    expect(seriesColor('primary', theme)).toBe(theme.violet);
    expect(seriesColor('secondary', theme)).toBe(theme.purple);
    expect(seriesColor('burn', theme)).toBe(theme.red);
  });
});

describe('PeriodSelect colours', () => {
  const normal = (color: string) => {
    const probe = document.createElement('i');
    probe.style.color = color;
    return probe.style.color;
  };
  const idle = () =>
    getComputedStyle(screen.getByText('charts:Period.Days(7)'));

  it('gives an idle pill the surface and text of its theme', () => {
    const light = render(
      <ThemeProvider theme={theme}>
        <PeriodSelect period={30} onChange={jest.fn()} />
      </ThemeProvider>,
    );
    expect(idle().backgroundColor).toBe(normal(theme.black10));
    expect(idle().color).toBe(normal(theme.blueGray300));
    light.unmount();

    render(
      <ThemeProvider theme={darkTheme}>
        <PeriodSelect period={30} onChange={jest.fn()} />
      </ThemeProvider>,
    );
    expect(idle().backgroundColor).toBe(normal(darkTheme.blue));
    expect(idle().color).toBe(normal(darkTheme.darkText));
  });
});

describe('the charts page', () => {
  const pressed = () =>
    screen
      .getAllByRole('button')
      .filter(button => button.getAttribute('aria-pressed') === 'true')
      .map(button => button.firstChild?.textContent);
  const card = (id: string) => screen.getByTestId(`chart-${id}`);

  it('asks both sources for 30 days by default and draws four charts', async () => {
    wrap(<ChartsPage />);
    expect(card('transactions').getAttribute('aria-busy')).toBe('true');
    await settle();

    expect(statsCall).toHaveBeenCalledTimes(1);
    expect(statsCall).toHaveBeenCalledWith(30);
    expect(countsCall).toHaveBeenCalledWith(30);
    expect(pressed()).toEqual(['charts:Period.Days(30)']);
    const plots = screen.getAllByTestId('plot');
    expect(plots.map(plot => plot.dataset.points)).toEqual([
      '30',
      '30',
      '30',
      '30',
    ]);
    expect(card('transactions').getAttribute('aria-busy')).toBe('false');
    // The hovered (newest) day reaches the tooltip with its exact figure.
    expect(card('transactions').textContent).toContain(
      'charts:Series.Transactions10',
    );
  });

  it('reads the period from the URL', async () => {
    mockRouter.query = { period: '7' };
    wrap(<ChartsPage />);
    await settle();
    expect(statsCall).toHaveBeenCalledWith(7);
    expect(countsCall).toHaveBeenCalledWith(7);
    expect(pressed()).toEqual(['charts:Period.Days(7)']);
  });

  it('writes a chosen period to the URL and keeps the rest of the query', async () => {
    mockRouter.query = { tab: 'x' };
    wrap(<ChartsPage />);
    await settle();
    fireEvent.click(screen.getByText('charts:Period.Days(90)'));
    expect(mockRouter.replace).toHaveBeenCalledWith(
      { pathname: '/charts', query: { tab: 'x', period: 90 } },
      undefined,
      { shallow: true, scroll: false },
    );
  });

  it('drops the period from the URL when the default is chosen', async () => {
    mockRouter.query = { period: '7', tab: 'x' };
    wrap(<ChartsPage />);
    await settle();
    fireEvent.click(screen.getByText('charts:Period.Days(30)'));
    expect(mockRouter.replace).toHaveBeenCalledWith(
      { pathname: '/charts', query: { tab: 'x' } },
      undefined,
      { shallow: true, scroll: false },
    );
  });

  it('keeps the charts of the source that answered when the other fails', async () => {
    statsCall.mockRejectedValue(new Error('down'));
    wrap(<ChartsPage />);
    await settle();

    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(screen.getAllByTestId('plot')).toHaveLength(1);
    expect(card('transactions').contains(screen.getByTestId('plot'))).toBe(
      true,
    );
  });

  it('retries only the failed source, shows loading meanwhile, then draws', async () => {
    statsCall.mockRejectedValueOnce(new Error('down'));
    wrap(<ChartsPage />);
    await settle();
    expect(screen.getAllByRole('alert')).toHaveLength(3);

    let answer: (days: unknown) => void = () => {};
    statsCall.mockImplementationOnce(
      () => new Promise(resolve => (answer = resolve)),
    );
    fireEvent.click(screen.getAllByText('charts:Retry')[0]);
    // Three statistics cards plus the summary that reads from them.
    await waitFor(() => expect(busy()).toBe(4));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(card('minted-burned').getAttribute('aria-busy')).toBe('true');
    expect(statsCall).toHaveBeenCalledTimes(2);
    expect(countsCall).toHaveBeenCalledTimes(1);

    answer(statsFor(30));
    await settle();
    expect(screen.getAllByTestId('plot')).toHaveLength(4);
    expect(card('minted-burned').getAttribute('aria-busy')).toBe('false');
  });

  it('retries the transactions on their own card', async () => {
    countsCall.mockRejectedValueOnce(new Error('down'));
    wrap(<ChartsPage />);
    await settle();
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    fireEvent.click(screen.getByText('charts:Retry'));
    await waitFor(() => expect(screen.getAllByTestId('plot')).toHaveLength(4));
    expect(countsCall).toHaveBeenCalledTimes(2);
    expect(statsCall).toHaveBeenCalledTimes(1);
  });

  it('shows no figure of the previous period while the next one loads', async () => {
    const client = new QueryClient();
    const page = () => (
      <QueryClientProvider client={client}>
        <ThemeProvider theme={theme}>
          <ChartsPage />
        </ThemeProvider>
      </QueryClientProvider>
    );
    const view = render(page());
    await settle();
    expect(
      screen.getByTestId('charts-tile-transactions').textContent,
    ).toContain('300');

    statsCall.mockImplementation(() => new Promise(() => {}));
    countsCall.mockImplementation(() => new Promise(() => {}));
    mockRouter.query = { period: '7' };
    view.rerender(page());

    expect(busy()).toBe(5);
    expect(screen.queryAllByTestId('plot')).toHaveLength(0);
    expect(
      screen.getByTestId('charts-tile-transactions').textContent,
    ).not.toMatch(/\d\d/);
  });

  it('keeps a cached period drawn over its own days when its refetch fails', async () => {
    const client = new QueryClient();
    const page = () => (
      <QueryClientProvider client={client}>
        <ThemeProvider theme={theme}>
          <ChartsPage />
        </ThemeProvider>
      </QueryClientProvider>
    );
    const view = render(page());
    await settle();

    // Five minutes into the next UTC day, with both routes down.
    now = NOON + 12 * 60 * 60 * 1000 + 5 * 60 * 1000;
    statsCall.mockRejectedValue(new Error('down'));
    countsCall.mockRejectedValue(new Error('down'));
    mockRouter.query = { period: '7' };
    view.rerender(page());
    await settle();
    expect(screen.getAllByRole('alert')).toHaveLength(4);
    mockRouter.query = {};
    view.rerender(page());
    await waitFor(() => expect(statsCall).toHaveBeenCalledTimes(3));
    await settle();

    // The stale answer stays on screen; its failed refetch is not an error.
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(
      screen.getAllByTestId('plot').map(plot => plot.dataset.points),
    ).toEqual(['30', '30', '30', '30']);
    // Yesterday was still in progress when this answer was fetched.
    const tile = screen.getByTestId('charts-tile-transactions').textContent;
    expect(tile).toContain('300');
    expect(tile).not.toContain('999');
    expect(card('transactions').textContent).toContain(
      'charts:Series.Transactions10',
    );
  });

  it('plots only the days both answers cover when one came a UTC day later', async () => {
    countsCall.mockRejectedValueOnce(new Error('down'));
    wrap(<ChartsPage />);
    await settle();
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    now = NOON + 12 * 60 * 60 * 1000 + 5 * 60 * 1000;
    fireEvent.click(screen.getByText('charts:Retry'));
    await waitFor(() => expect(screen.getAllByTestId('plot')).toHaveLength(4));

    // The statistics end a day earlier, the counts start a day later.
    expect(
      screen.getAllByTestId('plot').map(plot => plot.dataset.points),
    ).toEqual(['29', '29', '29', '29']);
    expect(
      screen.getByTestId('charts-tile-transactions').textContent,
    ).toContain('290');
  });

  it('keeps the loading shape while the browser is offline', async () => {
    onlineManager.setOnline(false);
    try {
      wrap(<ChartsPage />);
      await act(async () => {});
      expect(busy()).toBe(5);
      expect(screen.queryAllByRole('alert')).toHaveLength(0);
      expect(statsCall).not.toHaveBeenCalled();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('shows every chart as failed and an empty summary when both sources fail', async () => {
    statsCall.mockRejectedValue(new Error('down'));
    countsCall.mockRejectedValue(new Error('down'));
    wrap(<ChartsPage />);
    await settle();
    expect(screen.getAllByRole('alert')).toHaveLength(4);
    // The summary keeps its place, so a retry does not move the cards.
    expect(
      screen.getByTestId('charts-summary').textContent?.match(/--/g),
    ).toHaveLength(4);
  });
});

describe('getServerSideProps', () => {
  const translations = serverSideTranslations as jest.Mock;
  beforeEach(() => translations.mockReset().mockResolvedValue({ loaded: 1 }));

  it('loads both bundles for the asked locale, English without one', async () => {
    await expect(
      getServerSideProps({ locale: 'pt-BR' } as GetServerSidePropsContext),
    ).resolves.toEqual({ props: { loaded: 1 } });
    await getServerSideProps({} as GetServerSidePropsContext);

    expect(translations.mock.calls.map(call => call.slice(0, 2))).toEqual([
      ['pt-BR', ['charts', 'common']],
      ['en', ['charts', 'common']],
    ]);
  });
});
