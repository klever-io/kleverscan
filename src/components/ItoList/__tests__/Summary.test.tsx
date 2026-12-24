import theme from '@/styles/theme';
import { IITO } from '@/types';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockQuery = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => mockQuery(options),
}));

// The card reads the palette from the app's own theme context.
jest.mock('@/contexts/theme', () => ({
  useTheme: () => ({
    theme: jest.requireActual('@/styles/theme').default,
    isDarkTheme: false,
    toggleDarkTheme: () => undefined,
  }),
}));

// The shared mock does not fill in {{placeholders}}; the tiles need them.
jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      String(options?.defaultValue ?? key).replace(
        /\{\{(\w+)\}\}/g,
        (whole, name) =>
          name in (options ?? {}) ? String(options?.[name]) : whole,
      ),
  }),
}));

// RTL here still calls the legacy ReactDOM.render, which React 19 removed.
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

import ItoSummary, { ITO_SUMMARY_QUERY_KEY } from '../Summary';

const raw = (assetId: string, over: Partial<IITO> = {}): IITO => ({
  assetId,
  isActive: true,
  maxAmount: 1000,
  mintedAmount: 100,
  receiverAddress: 'klv1testreceiver',
  packData: [{ key: 'KLV', packs: [{ amount: 1, price: 2 }] }],
  isWhitelistActive: false,
  whitelistInfo: [],
  whitelistStartTime: 0,
  whitelistEndTime: 0,
  ...over,
});

const answer = (
  active: IITO[],
  totals: { activeTotal?: number; endedTotal?: number } = {},
) => {
  mockQuery.mockReturnValue({
    data: {
      active,
      activeTotal: totals.activeTotal ?? active.length,
      endedTotal: totals.endedTotal ?? 0,
    },
    isLoading: false,
  });
};

const drawSummary = () =>
  render(
    <ThemeProvider theme={theme}>
      <ItoSummary />
    </ThemeProvider>,
  );

const card = () => screen.getByTestId('ito-summary');

const tile = (label: string) => {
  // "Sold out" also names a legend entry; a tile holds label, value and sub.
  const parent = within(card())
    .getAllByText(label)
    .map(element => element.parentElement as HTMLElement)
    .find(element => element.children.length === 3) as HTMLElement;
  return {
    value: parent.children[1].textContent,
    sub: parent.children[2].textContent,
    subTitle: parent.children[2].getAttribute('title'),
  };
};

beforeEach(() => mockQuery.mockReset());

describe('ItoSummary', () => {
  it('reads its data under the key the page invalidates on retry', () => {
    answer([raw('AAA-1')]);
    drawSummary();
    const options = mockQuery.mock.calls[0][0];
    expect(options.queryKey).toBe(ITO_SUMMARY_QUERY_KEY);
    expect(ITO_SUMMARY_QUERY_KEY).toEqual(['itoSummary']);
  });

  it('shows the four tiles with the active total and the ended count', () => {
    answer(
      [
        raw('AAA-1'),
        raw('BBB-2', { isWhitelistActive: true }),
        raw('CCC-3', { maxAmount: 100, mintedAmount: 100 }),
        raw('DDD-4', { packData: [] }),
      ],
      { activeTotal: 1234, endedTotal: 37 },
    );
    drawSummary();

    expect(screen.getByTestId('ito-summary-active').textContent).toBe('1,234');
    expect(tile('Active ITOs').sub).toBe('37 ended');
    expect(tile('Open to buy')).toMatchObject({
      value: '2',
      sub: '1 whitelist only',
    });
    expect(tile('Sold out')).toMatchObject({ value: '1', sub: 'fully minted' });
    expect(tile('Currencies')).toMatchObject({ value: '1', sub: 'KLV' });
  });

  it('counts an offering that has not started in the breakdown but not in Open to buy', () => {
    answer([
      raw('AAA-1'),
      raw('BBB-2', { startTime: Math.floor(Date.now() / 1000) + 3600 }),
    ]);
    drawSummary();
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Public 1, Not open yet 1',
    );
    expect(tile('Open to buy')).toMatchObject({ value: '1' });
  });

  it('says all public when no open offering is whitelist only', () => {
    answer([raw('AAA-1'), raw('BBB-2')]);
    drawSummary();
    expect(tile('Open to buy')).toMatchObject({
      value: '2',
      sub: 'all public',
    });
  });

  it('shows the first two currencies and the number left over, all of them in the title', () => {
    answer([
      raw('AAA-1', {
        packData: [
          { key: 'USDX-9ZZZ', packs: [{ amount: 1, price: 1 }] },
          { key: 'KFI', packs: [{ amount: 1, price: 1 }] },
          { key: 'KLV', packs: [{ amount: 1, price: 1 }] },
        ],
      }),
    ]);
    drawSummary();
    expect(tile('Currencies')).toMatchObject({
      value: '3',
      sub: 'KLV, KFI +1',
      subTitle: 'KLV, KFI, USDX',
    });
  });

  it('lists exactly two currencies without a +N', () => {
    answer([
      raw('AAA-1', {
        packData: [
          { key: 'KLV', packs: [{ amount: 1, price: 1 }] },
          { key: 'USDX-9ZZZ', packs: [{ amount: 1, price: 1 }] },
        ],
      }),
    ]);
    drawSummary();
    expect(tile('Currencies')).toMatchObject({
      value: '2',
      sub: 'KLV, USDX',
    });
  });

  it('says no priced offering when nothing carries a price', () => {
    answer([raw('AAA-1', { packData: [] })]);
    drawSummary();
    expect(tile('Currencies')).toMatchObject({
      value: '0',
      sub: 'no priced offering',
    });
  });

  it('draws the breakdown bar and legend for the states that occur, in order', () => {
    answer([
      raw('AAA-1'),
      raw('BBB-2'),
      raw('CCC-3', { isWhitelistActive: true }),
      raw('DDD-4', { maxAmount: 100, mintedAmount: 100 }),
    ]);
    drawSummary();
    const bar = screen.getByRole('img');
    expect(bar.getAttribute('aria-label')).toBe(
      'Public 2, Whitelist only 1, Sold out 1',
    );
    expect(
      Array.from(bar.children).map(
        segment => (segment as HTMLElement).style.width,
      ),
    ).toEqual(['50%', '25%', '25%']);
    expect(card().textContent).toContain('Public 2');
    expect(card().textContent).not.toContain('Not on sale');
  });

  it('draws no breakdown when there is nothing active to count', () => {
    answer([], { activeTotal: 0, endedTotal: 5 });
    drawSummary();
    expect(screen.getByTestId('ito-summary-active').textContent).toBe('0');
    expect(tile('Active ITOs').sub).toBe('5 ended');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('holds the loading shape while the query is on its way', () => {
    mockQuery.mockReturnValue({ data: undefined, isLoading: true });
    drawSummary();
    const busy = screen.getByLabelText('ITO overview');
    expect(busy.getAttribute('aria-busy')).toBe('true');
    expect(screen.getAllByTestId('skeleton')).toHaveLength(16);
    expect(screen.queryByTestId('ito-summary')).toBeNull();
  });

  it('renders nothing, not zeros, when the query settled without data', () => {
    mockQuery.mockReturnValue({ data: undefined, isLoading: false });
    const { container } = drawSummary();
    expect(container.textContent).toBe('');
    expect(screen.queryByTestId('ito-summary')).toBeNull();
    expect(screen.queryByLabelText('ITO overview')).toBeNull();
  });

  it('asks for the summary under its own cache key, once a minute at most', () => {
    answer([raw('AAA-1')]);
    drawSummary();
    expect(mockQuery.mock.calls[0][0]).toMatchObject({
      queryKey: ['itoSummary'],
      staleTime: 60000,
      retry: 1,
    });
  });
});
