import theme from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import React from 'react';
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

// The real module reaches precisionFunctions, whose ESM chain Jest cannot
// transform; the table needs only this one hook from it.
jest.mock('@/utils/hooks', () => {
  const { useEffect, useRef } = jest.requireActual('react');
  return {
    useDidUpdateEffect: (fn: () => void, inputs: unknown[]): void => {
      const didMountRef = useRef(false);
      useEffect(() => {
        if (didMountRef.current) return fn();
        didMountRef.current = true;
      }, inputs);
    },
  };
});

// Same chain, via utils/csv and utils/contracts.
jest.mock('../ExportButton', () => ({
  __esModule: true,
  default: () => null,
}));

// One shared object, so a `setQueryAndRouter` write survives to the next
// render the way a landed route push does.
const mockRouter = {
  query: {} as Record<string, string>,
  pathname: '/test',
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}));

jest.mock('@/contexts/mobile', () => ({
  useMobile: () => ({ isMobile: false, isTablet: false }),
}));

import Table, { ITable } from '../index';

/** The state-holding cell content: the bug this suite pins was every cell
 *  remounting per table render, which reset exactly this kind of state. */
const StatefulCell: React.FC = () => {
  const [count, setCount] = React.useState(0);
  return (
    <button
      type="button"
      data-testid="stateful-cell"
      onClick={() => setCount(current => current + 1)}
    >
      count:{count}
    </button>
  );
};

const makeResponse = (items: Array<Record<string, unknown>>) => ({
  data: { items },
  error: '',
  code: '',
  pagination: {
    self: 1,
    next: 1,
    previous: 1,
    perPage: 10,
    totalPages: 1,
    totalRecords: items.length,
  },
});

/**
 * Built fresh per call, exactly as the pages do: every render hands the table
 * new arrow functions for `rowSections` and its cells, the situation that used
 * to give each cell a new component identity and remount it.
 */
const makeProps = (
  request: ITable['request'],
  options: {
    refreshKey?: number;
    smaller?: boolean;
    cardBreakpoint?: number;
    MobileCard?: ITable['MobileCard'];
    requestReady?: boolean;
    interval?: number;
    emptyMessage?: string;
  } = {},
): ITable => ({
  type: 'accounts',
  header: ['Cell', 'Other'],
  rowSections: () => [
    { element: () => <StatefulCell />, span: 1 },
    {
      element: ({ $smaller }) => (
        <span data-testid="plain-cell">{String(!!$smaller)}</span>
      ),
      span: 1,
    },
  ],
  request,
  dataName: 'items',
  showLimit: false,
  showPagination: false,
  refreshKey: options.refreshKey,
  smaller: options.smaller,
  cardBreakpoint: options.cardBreakpoint,
  MobileCard: options.MobileCard,
  requestReady: options.requestReady,
  interval: options.interval,
  emptyMessage: options.emptyMessage,
});

const renderTable = (ui: React.ReactElement) => {
  const client = new QueryClient();
  const wrap = (element: React.ReactElement) => (
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>{element}</ThemeProvider>
    </QueryClientProvider>
  );
  const view = render(wrap(ui));
  return {
    rerenderTable: (next: React.ReactElement) => view.rerender(wrap(next)),
  };
};

beforeEach(() => {
  mockRouter.query = {};
});

// Restored here rather than at the end of each timer test: a failing
// assertion skips a trailing useRealTimers and leaves every later waitFor
// in the file hanging on fake timers.
afterEach(() => {
  jest.useRealTimers();
});

describe('Table row cells', () => {
  it('updates a cell in place across re-renders, keeping DOM node and state', async () => {
    const request = async () => makeResponse([{ id: 1 }]);
    const { rerenderTable } = renderTable(<Table {...makeProps(request)} />);

    const cell = await screen.findByTestId('stateful-cell');
    fireEvent.click(cell);
    expect(cell).toHaveTextContent('count:1');

    rerenderTable(<Table {...makeProps(request)} />);

    const cellAfter = screen.getByTestId('stateful-cell');
    expect(cellAfter).toBe(cell);
    expect(cellAfter).toHaveTextContent('count:1');
  });

  // The opposite direction, so in-place updating cannot overshoot: new data
  // means a new row key, and that remount is what refreshes cell state that
  // was seeded from the old item.
  it('still remounts the row when the item itself changes', async () => {
    let items = [{ id: 1 }];
    const request = async () => makeResponse(items);
    const { rerenderTable } = renderTable(
      <Table {...makeProps(request, { refreshKey: 1 })} />,
    );

    const cell = await screen.findByTestId('stateful-cell');
    fireEvent.click(cell);
    expect(cell).toHaveTextContent('count:1');

    items = [{ id: 2 }];
    rerenderTable(<Table {...makeProps(request, { refreshKey: 2 })} />);

    await waitFor(() => {
      expect(screen.getByTestId('stateful-cell')).toHaveTextContent('count:0');
    });
    expect(screen.getByTestId('stateful-cell')).not.toBe(cell);
  });

  it('hands every cell the $smaller prop', async () => {
    const request = async () => makeResponse([{ id: 1 }]);
    renderTable(<Table {...makeProps(request, { smaller: true })} />);

    expect(await screen.findByTestId('plain-cell')).toHaveTextContent('true');
  });
});

/**
 * The card/row switch a wide list opts into. `useMobile` is mocked false above,
 * so the only thing that can flip it here is the breakpoint, which is the
 * point: this is the path three pages and five call sites depend on, and none
 * of it was executed by a test.
 */
describe('Table cardBreakpoint', () => {
  const realMatchMedia = window.matchMedia;

  const setBelowBreakpoint = (matches: boolean): void => {
    window.matchMedia = ((media: string) => ({
      media,
      matches,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
  };

  const MobileCardStub: ITable['MobileCard'] = ({ item }) => (
    <div data-testid="mobile-card">{`card:${item.id}`}</div>
  );

  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it('renders cards, and no header, under the breakpoint', async () => {
    setBelowBreakpoint(true);
    const request = async () => makeResponse([{ id: 1 }]);

    renderTable(
      <Table
        {...makeProps(request, {
          cardBreakpoint: 1240,
          MobileCard: MobileCardStub,
        })}
      />,
    );

    expect(await screen.findByTestId('mobile-card')).toHaveTextContent(
      'card:1',
    );
    expect(screen.queryByTestId('table-header')).toBeNull();
    expect(screen.queryByTestId('stateful-cell')).toBeNull();
  });

  /* The other direction, and the one that would break the desktop table for
     every page at once if the hook ever answered true by default. */
  it('renders rows and the header over the breakpoint', async () => {
    setBelowBreakpoint(false);
    const request = async () => makeResponse([{ id: 1 }]);

    renderTable(
      <Table
        {...makeProps(request, {
          cardBreakpoint: 1240,
          MobileCard: MobileCardStub,
        })}
      />,
    );

    expect(await screen.findByTestId('stateful-cell')).toBeInTheDocument();
    expect(screen.getByTestId('table-header')).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-card')).toBeNull();
  });

  /* A table that does not opt in must not consult the viewport at all, or
     every existing list would gain a breakpoint it never asked for. */
  it('leaves a table without the prop on the shared breakpoint', async () => {
    const matchMedia = jest.fn(() => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia;
    const request = async () => makeResponse([{ id: 1 }]);

    renderTable(
      <Table {...makeProps(request, { MobileCard: MobileCardStub })} />,
    );

    expect(await screen.findByTestId('stateful-cell')).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-card')).toBeNull();
    expect(matchMedia).not.toHaveBeenCalled();
  });
});

describe('Table requestReady', () => {
  /* The deep-link hold: a version-filtered URL cannot be answered before the
     join settles, and answering anyway painted the unfiltered list with
     unfiltered pager totals under a filtered URL. */
  it('holds the loading rows and fires no request while not ready', async () => {
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    renderTable(<Table {...makeProps(request, { requestReady: false })} />);

    expect(await screen.findAllByTestId('skeleton')).not.toHaveLength(0);
    expect(screen.queryByTestId('table-empty')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  /* refetch() fetches even a disabled query once it has data, so the manual
     triggers carry their own guard. The scenario: a table that answered once
     and then went on hold (the version filter's join dropped away). */
  it('keeps the refresh icon from piercing the hold', async () => {
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    const client = new QueryClient();
    const wrap = (ready: boolean) => (
      <QueryClientProvider client={client}>
        <ThemeProvider theme={theme}>
          <Table
            {...makeProps(request, { requestReady: ready })}
            showLimit={true}
          />
        </ThemeProvider>
      </QueryClientProvider>
    );
    const view = render(wrap(true));
    await screen.findByTestId('stateful-cell');
    const before = request.mock.calls.length;

    view.rerender(wrap(false));
    // The hold that arrives after a load hides the cached rows too, instead
    // of painting them underneath the skeletons.
    expect(screen.queryByTestId('stateful-cell')).toBeNull();
    // The reload glyph specifically: the back-to-top arrow is also an svg and
    // sits later in the DOM, so a last-svg pick clicks the wrong control.
    const reload = view.container.querySelector(
      '[class*="IoReloadSharpWrapper"] svg',
    ) as SVGElement;
    fireEvent.click(reload);
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(request.mock.calls).toHaveLength(before);
  });

  /* The positive twin: every manual trigger routes through refetchWhenReady
     now, so a no-op there leaves refresh, pills and paging dead on every list
     page while the blocked-side tests above stay green. */
  it('lets the refresh icon refetch once ready', async () => {
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={theme}>
          <Table {...makeProps(request, {})} showLimit={true} />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await screen.findByTestId('stateful-cell');
    const before = request.mock.calls.length;

    const reload = view.container.querySelector(
      '[class*="IoReloadSharpWrapper"] svg',
    ) as SVGElement;
    fireEvent.click(reload);

    await waitFor(() =>
      expect(request.mock.calls.length).toBeGreaterThan(before),
    );
  });

  it('keeps the interval poll behind the hold too', async () => {
    jest.useFakeTimers();
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    renderTable(
      <Table
        {...makeProps(request, { requestReady: false, interval: 1_000 })}
      />,
    );

    await act(async () => {
      jest.advanceTimersByTime(3_500);
    });

    expect(request).not.toHaveBeenCalled();
  });

  it('runs the request once ready and swaps the rows in', async () => {
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    const { rerenderTable } = renderTable(
      <Table {...makeProps(request, { requestReady: false })} />,
    );
    expect(request).not.toHaveBeenCalled();

    rerenderTable(<Table {...makeProps(request, { requestReady: true })} />);

    await screen.findByTestId('stateful-cell');
    expect(request).toHaveBeenCalled();
  });
});

describe('Table manual triggers', () => {
  /* The limit lives in the URL, so the router write already changes the
     query key. A refetch from the click closure fired first, with the old
     limit, and was superseded before it could paint: request(1, 10) twice,
     then request(1, 20). The push is a no-op in this suite, so the re-render
     lands it by hand. */
  it('issues one request from a page-size pill, at the new limit', async () => {
    const request = jest.fn(async (_page: number, _limit: number) =>
      makeResponse([{ id: 1 }]),
    );
    const { rerenderTable } = renderTable(
      <Table {...makeProps(request, {})} showLimit={true} />,
    );
    await screen.findByTestId('stateful-cell');
    const before = request.mock.calls.length;

    fireEvent.click(screen.getByText('20'));
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    rerenderTable(<Table {...makeProps(request, {})} showLimit={true} />);

    await waitFor(() =>
      expect(request.mock.calls.length).toBeGreaterThan(before),
    );
    expect(request.mock.calls.slice(before)).toEqual([[1, 20]]);
  });

  it('routes the empty-state retry through the readiness guard', async () => {
    const request = jest.fn(async () => makeResponse([]));
    renderTable(<Table {...makeProps(request, {})} />);
    await screen.findByTestId('table-empty');
    const before = request.mock.calls.length;

    fireEvent.click(screen.getByText('Retry'));

    await waitFor(() =>
      expect(request.mock.calls.length).toBeGreaterThan(before),
    );
  });
});

describe('Table loading shape props', () => {
  const realMatchMedia = window.matchMedia;
  const never = () => new Promise<never>(() => undefined);

  const setBelowBreakpoint = (matches: boolean): void => {
    window.matchMedia = ((media: string) => ({
      media,
      matches,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
  };

  const CardSkeletonStub: React.FC<{ index: number }> = ({ index }) => (
    <div data-testid="card-skeleton">{`skeleton:${index}`}</div>
  );
  const CardStub: ITable['MobileCard'] = ({ item }) => (
    <div data-testid="mobile-card">{`card:${item.id}`}</div>
  );

  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it('draws limit card skeletons instead of generic rows while pending with cards', async () => {
    setBelowBreakpoint(true);
    renderTable(
      <Table
        {...makeProps(never, {
          cardBreakpoint: 1240,
          MobileCard: CardStub,
        })}
        MobileCardSkeleton={CardSkeletonStub}
      />,
    );

    expect(await screen.findAllByTestId('card-skeleton')).toHaveLength(10);
    expect(screen.getByText('skeleton:3')).toBeInTheDocument();
    expect(screen.queryByTestId('skeleton')).toBeNull();
  });

  it('keeps the generic loading rows when no card skeleton is given', async () => {
    setBelowBreakpoint(true);
    renderTable(
      <Table
        {...makeProps(never, {
          cardBreakpoint: 1240,
          MobileCard: CardStub,
        })}
      />,
    );

    expect(await screen.findAllByTestId('skeleton')).toHaveLength(40);
    expect(screen.queryByTestId('card-skeleton')).toBeNull();
  });

  it('keeps the generic loading rows on desktop even with a card skeleton', async () => {
    setBelowBreakpoint(false);
    renderTable(
      <Table
        {...makeProps(never, { cardBreakpoint: 1240, MobileCard: CardStub })}
        MobileCardSkeleton={CardSkeletonStub}
      />,
    );

    expect(await screen.findAllByTestId('skeleton')).toHaveLength(40);
    expect(screen.queryByTestId('card-skeleton')).toBeNull();
  });

  it('sizes the single bar per column from skeletonWidths, defaults elsewhere', async () => {
    renderTable(
      <Table
        {...makeProps(never)}
        singleLineSkeleton
        skeletonWidths={['55%']}
      />,
    );

    const bars = await screen.findAllByTestId('skeleton');
    expect(bars).toHaveLength(20);
    expect(bars[0]).toHaveStyle({ width: '55%' });
    expect(bars[1]).toHaveStyle({ width: '40%' });
  });

  it('keeps the 70% and 40% bars without skeletonWidths', async () => {
    renderTable(<Table {...makeProps(never)} singleLineSkeleton />);

    const bars = await screen.findAllByTestId('skeleton');
    expect(bars[0]).toHaveStyle({ width: '70%' });
    expect(bars[1]).toHaveStyle({ width: '40%' });
  });
});

describe('Table empty message', () => {
  const GENERIC = 'Oops! Apparently no data here.';
  const quiet = () => jest.spyOn(console, 'error').mockImplementation();
  afterEach(() => jest.restoreAllMocks());

  it('keeps the generic text and Retry when no message is given', async () => {
    const request = jest.fn(async () => makeResponse([]));
    renderTable(<Table {...makeProps(request, {})} />);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent(GENERIC);
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });

  it('shows the message without Retry for an empty successful answer', async () => {
    const request = jest.fn(async () => makeResponse([]));
    renderTable(
      <Table {...makeProps(request, { emptyMessage: 'Nothing here yet' })} />,
    );
    const empty = await screen.findByTestId('table-empty');
    expect(empty).toHaveTextContent('Nothing here yet');
    expect(empty).not.toHaveTextContent(GENERIC);
    expect(screen.queryByText('Retry')).toBeNull();
  });

  it('keeps the generic text and Retry when the request throws', async () => {
    quiet();
    const request = jest.fn(async () => {
      throw new Error('stubbed failure');
    });
    renderTable(
      <Table {...makeProps(request, { emptyMessage: 'Nothing here yet' })} />,
    );
    expect(await screen.findByTestId('table-empty')).toHaveTextContent(GENERIC);
    expect(screen.getByText('Retry')).toBeInTheDocument();
    expect(screen.queryByText('Nothing here yet')).toBeNull();
  });

  it('keeps the generic text and Retry when the answer carries an error', async () => {
    const request = jest.fn(async () => ({
      ...makeResponse([]),
      error: 'stubbed failure',
    }));
    renderTable(
      <Table {...makeProps(request, { emptyMessage: 'Nothing here yet' })} />,
    );
    expect(await screen.findByTestId('table-empty')).toHaveTextContent(GENERIC);
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });
});

describe('Table query key', () => {
  const settle = () =>
    act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });

  it('does not ask again when only the contract form draft changes', async () => {
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    const { rerenderTable } = renderTable(<Table {...makeProps(request)} />);
    await screen.findByTestId('stateful-cell');
    const before = request.mock.calls.length;

    mockRouter.query = { contract: 'TransferContract' };
    rerenderTable(<Table {...makeProps(request)} />);
    await settle();
    mockRouter.query = {
      contract: 'TransferContract',
      contractDetails: '{"amount":1}',
    };
    rerenderTable(<Table {...makeProps(request)} />);
    await settle();

    expect(request.mock.calls.length).toBe(before);
  });

  it('still asks again when the page or another param changes', async () => {
    const request = jest.fn(async () => makeResponse([{ id: 1 }]));
    const { rerenderTable } = renderTable(<Table {...makeProps(request)} />);
    await screen.findByTestId('stateful-cell');
    const before = request.mock.calls.length;

    mockRouter.query = { page: '2' };
    rerenderTable(<Table {...makeProps(request)} />);
    await waitFor(() =>
      expect(request.mock.calls.length).toBeGreaterThan(before),
    );
    const afterPage = request.mock.calls.length;

    mockRouter.query = { page: '2', asset: 'TESTCOL-ABCD' };
    rerenderTable(<Table {...makeProps(request)} />);
    await waitFor(() =>
      expect(request.mock.calls.length).toBeGreaterThan(afterPage),
    );
  });
});
