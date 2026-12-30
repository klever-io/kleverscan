import theme from '@/styles/theme';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// Resolved from the shipped bundles rather than echoed back, so a key the
// components ask for that nobody ever added fails the suite here instead of
// rendering the raw key at a reader.
jest.mock('next-i18next', () => {
  const bundles: Record<string, unknown> = {
    charts: jest.requireActual('../../../../public/locales/en/charts.json'),
    common: jest.requireActual('../../../../public/locales/en/common.json'),
  };
  const translate = (
    key: string,
    options?: Record<string, unknown>,
  ): string => {
    const [ns, path] = key.includes(':') ? key.split(':') : ['charts', key];
    const value = path
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        bundles[ns],
      );
    if (typeof value !== 'string') {
      throw new Error(`missing ${ns} locale key: ${key}`);
    }
    return value.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
      options && name in options ? String(options[name]) : whole,
    );
  };
  return { useTranslation: () => ({ t: translate }) };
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

// The theme context has no provider in this suite; the hook answers directly.
jest.mock('@/contexts/theme', () => ({
  useTheme: () => ({ theme: jest.requireActual('@/styles/theme').default }),
}));

// recharts measures its container, which jsdom reports as 0x0.
jest.mock('../SeriesChart', () => ({
  __esModule: true,
  default: ({
    points,
    lines,
    rowsFor,
  }: {
    points: { day: number; label: string }[];
    lines: { key: string }[];
    rowsFor: (day: number) => { date: string; rows: { value: string }[] };
  }) => (
    <div data-testid="series-chart">
      <i data-testid="unknown-day">{String(rowsFor(-1))}</i>
      {points.map(point => (
        <span key={point.day} data-testid="point">
          {point.label}:
          {lines.map(line => point[line.key as 'label']).join('/')}:
          {rowsFor(point.day)
            .rows.map(row => row.value)
            .join('/')}
        </span>
      ))}
    </div>
  ),
}));

import { IChartDay } from '@/services/requests/charts/series';
import ChartCard, { ChartStatus } from '../ChartCard';
import { CHARTS } from '../charts';
import PeriodSelect from '../PeriodSelect';
import ChartsSummary from '../Summary';

const DAY_ONE = Date.UTC(2026, 11, 20);
const DAY_TWO = Date.UTC(2026, 11, 21);

const day = (at: number, transactions: number, minted: number): IChartDay => ({
  day: at,
  transactions,
  totalMinted: minted,
  totalBurned: 250_000_000,
  totalBlockRewards: 0,
  totalTxRewards: 0,
  totalStakingRewards: 0,
  totalKappsFees: 0,
});

const DAYS = [
  day(DAY_ONE, 1200, 1_000_000_000),
  day(DAY_TWO, 800, 3_000_000_000),
];

const wrap = (ui: React.ReactElement) =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const [TRANSACTIONS, MINTED_BURNED] = CHARTS;

describe('ChartCard', () => {
  const card = (status: ChartStatus, days = DAYS, onRetry = jest.fn()) =>
    wrap(
      <ChartCard
        chart={MINTED_BURNED}
        days={days}
        status={status}
        onRetry={onRetry}
      />,
    );

  it('draws the days with totals, range and exact tooltip figures', () => {
    card('ready');

    expect(screen.getByText('KLV minted vs burned')).toBeInTheDocument();
    expect(screen.getByText('20 Dec to 21 Dec · UTC days')).toBeInTheDocument();
    expect(screen.getByText('4 K KLV')).toBeInTheDocument();
    expect(screen.getByText('500 KLV')).toBeInTheDocument();
    // Plotted in whole KLV, told in full.
    expect(screen.getAllByTestId('point')[1]).toHaveTextContent(
      '21 Dec:3000/250:3,000 KLV/250 KLV',
    );
    // A day the tooltip names that the card does not hold shows nothing.
    expect(screen.getByTestId('unknown-day')).toHaveTextContent('undefined');
  });

  it('shows the loading shape with the title and legend already in place', () => {
    card('loading');

    expect(screen.getByTestId('chart-minted-burned')).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByText('Minted')).toBeInTheDocument();
    expect(screen.queryByTestId('series-chart')).not.toBeInTheDocument();
    expect(screen.queryByText('4 K KLV')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('shows the error with a retry that calls back', () => {
    const onRetry = jest.fn();
    card('error', DAYS, onRetry);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This chart could not be loaded.',
    );
    expect(screen.queryByTestId('series-chart')).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Try again KLV minted vs burned' }),
    );
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('says so when the period holds no day, instead of an empty plot', () => {
    card('ready', []);

    expect(screen.getByText('No data for this period.')).toBeInTheDocument();
    expect(screen.queryByTestId('series-chart')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('prints a count without a unit', () => {
    wrap(
      <ChartCard
        chart={TRANSACTIONS}
        days={DAYS}
        status="ready"
        onRetry={jest.fn()}
      />,
    );
    expect(screen.getByText('2,000')).toBeInTheDocument();
    expect(screen.getAllByTestId('point')[0]).toHaveTextContent(
      '20 Dec:1200:1,200',
    );
  });
});

describe('ChartsSummary', () => {
  const summary = (
    transactions: ChartStatus,
    stats: ChartStatus,
    days = DAYS,
  ) =>
    wrap(
      <ChartsSummary
        period={30}
        days={days}
        transactions={transactions}
        stats={stats}
      />,
    );

  it('totals the period in four tiles', () => {
    summary('ready', 'ready');

    expect(screen.getByTestId('charts-tile-transactions')).toHaveTextContent(
      'Transactions (30D)2,0001,000 per day',
    );
    expect(screen.getByTestId('charts-tile-minted')).toHaveTextContent(
      'KLV minted (30D)4 K KLV2 K KLV per day',
    );
    expect(screen.getByTestId('charts-tile-burned')).toHaveTextContent(
      'KLV burned (30D)500 KLV12.5% of minted',
    );
    expect(screen.getByTestId('charts-tile-net')).toHaveTextContent(
      'Net issuance (30D)3.5 K KLVMinted minus burned',
    );
  });

  it('keeps a negative net issuance negative', () => {
    summary('ready', 'ready', [day(DAY_ONE, 1, 100_000_000)]);
    expect(screen.getByTestId('charts-tile-net')).toHaveTextContent('-150 KLV');
    // Not capped at 100%: more was burned than minted.
    expect(screen.getByTestId('charts-tile-burned')).toHaveTextContent(
      '250% of minted',
    );
  });

  it('holds every label while loading and shows no figure yet', () => {
    summary('loading', 'loading', []);

    expect(screen.getByTestId('charts-summary')).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByText('Net issuance (30D)')).toBeInTheDocument();
    expect(screen.queryByText(/per day/)).not.toBeInTheDocument();
    expect(screen.getAllByTestId('skeleton')).toHaveLength(8);
  });

  it('keeps the tiles of the source that did arrive', () => {
    summary('ready', 'error');

    expect(screen.getByTestId('charts-tile-transactions')).toHaveTextContent(
      '2,000',
    );
    expect(screen.getByTestId('charts-tile-minted')).toHaveTextContent('--');
    expect(screen.getByTestId('charts-tile-minted')).not.toHaveTextContent(
      'KLV per day',
    );
  });

  it('keeps its place with empty tiles when both sources failed', () => {
    summary('error', 'error');
    const card = screen.getByTestId('charts-summary');
    expect(card).toHaveAttribute('aria-busy', 'false');
    expect(card.textContent?.match(/--/g)).toHaveLength(4);
    expect(card).not.toHaveTextContent(/per day|of minted|KLV\d/);
  });

  it('shows no figure when the period holds no day', () => {
    summary('ready', 'ready', []);
    const card = screen.getByTestId('charts-summary');
    expect(card.textContent?.match(/--/g)).toHaveLength(4);
    expect(card).not.toHaveTextContent(/per day|of minted|\d KLV/);
  });

  it('stays while one source is still loading and the other failed', () => {
    summary('loading', 'error', []);
    expect(screen.getByTestId('charts-summary')).toBeInTheDocument();
  });
});

describe('PeriodSelect', () => {
  it('marks the current period and reports a click on another', () => {
    const onChange = jest.fn();
    wrap(<PeriodSelect period={30} onChange={onChange} />);

    expect(screen.getByRole('group', { name: 'Period' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '30D (Last 30 days)' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: '7D (Last 7 days)' }),
    ).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: '90D (Last 90 days)' }));
    expect(onChange).toHaveBeenCalledWith(90);
  });
});
