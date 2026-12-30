import theme from '@/styles/theme';
import { render } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockCaptured: Array<Record<string, unknown>> = [];
const mockRouter = {
  pathname: '/ito',
  isReady: true,
  query: {} as Record<string, unknown>,
};

// The generic Filter has its own suite; here it only hands back the props this
// wrapper builds, which are the wrapper's whole behavior.
jest.mock('@/components/Filter', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockCaptured.push(props);
    return null;
  },
}));

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}));

jest.mock('@/utils', () => ({
  setQueryAndRouter: jest.fn(),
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

import { setQueryAndRouter } from '@/utils';
import ItoFilters from '../Filters';

const drawFilters = () =>
  render(
    <ThemeProvider theme={theme}>
      <ItoFilters />
    </ThemeProvider>,
  );

const status = (): Record<string, any> => {
  const found = mockCaptured[mockCaptured.length - 1];
  if (!found) throw new Error('no filter rendered');
  return found;
};

beforeEach(() => {
  mockCaptured.length = 0;
  mockRouter.isReady = true;
  Object.keys(mockRouter.query).forEach(key => delete mockRouter.query[key]);
  (setQueryAndRouter as jest.Mock).mockClear();
});

describe('ItoFilters', () => {
  it('offers Active and Ended without an All entry, on Active by default', () => {
    drawFilters();
    expect(mockCaptured).toHaveLength(1);
    expect(status().testId).toBe('ito-status');
    expect(status().title).toBe('Status');
    expect(status().data).toEqual(['active', 'ended']);
    expect(status().hideAllOption).toBe(true);
    expect(status().current).toBe('active');
  });

  it('reads Ended from the URL', () => {
    mockRouter.query.status = 'ended';
    drawFilters();
    expect(status().current).toBe('ended');
  });

  it('reads anything else a hand-edited URL carries as Active', () => {
    mockRouter.query.status = 'Ended';
    drawFilters();
    expect(status().current).toBe('active');
  });

  it('draws no filter until the router has the query', () => {
    mockRouter.isReady = false;
    drawFilters();
    expect(mockCaptured).toHaveLength(0);
  });

  it('labels the values and hands an unknown one back unchanged', () => {
    drawFilters();
    expect(status().renderLabel('active')).toBe('Active');
    expect(status().renderLabel('ended')).toBe('Ended');
    expect(status().renderLabel('bogus')).toBe('bogus');
  });

  it('writes status=ended to the query and drops the page when Ended is picked', () => {
    mockRouter.query = { status: 'active', page: '3', asset: 'TST-AB12' };
    drawFilters();
    status().onClick('ended');
    expect(setQueryAndRouter).toHaveBeenCalledTimes(1);
    expect(setQueryAndRouter).toHaveBeenCalledWith(
      { asset: 'TST-AB12', status: 'ended' },
      mockRouter,
    );
  });

  it('clears status and page from the query when Active is picked', () => {
    mockRouter.query = { status: 'ended', page: '2', asset: 'TST-AB12' };
    drawFilters();
    status().onClick('active');
    expect(setQueryAndRouter).toHaveBeenCalledTimes(1);
    expect(setQueryAndRouter).toHaveBeenCalledWith(
      { asset: 'TST-AB12' },
      mockRouter,
    );
    expect(
      Object.keys((setQueryAndRouter as jest.Mock).mock.calls[0][0]),
    ).not.toContain('status');
  });

  it('shows the old ended link as Ended and drops it when Active is picked', () => {
    mockRouter.query = { active: 'false', asset: 'TST-AB12' };
    drawFilters();
    expect(status().current).toBe('ended');
    status().onClick('active');
    expect(setQueryAndRouter).toHaveBeenCalledWith(
      { asset: 'TST-AB12' },
      mockRouter,
    );
  });
});
