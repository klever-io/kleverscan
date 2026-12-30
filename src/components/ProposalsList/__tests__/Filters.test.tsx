import { render } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockCaptured: Array<Record<string, any>> = [];
const mockRouter = {
  pathname: '/proposals',
  isReady: true,
  query: {} as Record<string, unknown>,
};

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

jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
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

import theme from '@/styles/theme';
import { setQueryAndRouter } from '@/utils';
import ProposalsFilters from '../Filters';

const draw = () =>
  render(
    <ThemeProvider theme={theme}>
      <ProposalsFilters />
    </ThemeProvider>,
  );

const status = (): Record<string, any> => {
  const found = [...mockCaptured]
    .reverse()
    .find(p => p.testId === 'proposal-status');
  if (!found) throw new Error('no status filter rendered');
  return found;
};

beforeEach(() => {
  mockCaptured.length = 0;
  mockRouter.isReady = true;
  Object.keys(mockRouter.query).forEach(key => delete mockRouter.query[key]);
  (setQueryAndRouter as jest.Mock).mockClear();
});

describe('ProposalsFilters', () => {
  it('writes the API name and drops page when a status is picked', () => {
    mockRouter.query.page = '4';
    mockRouter.query.limit = '25';
    draw();
    status().onClick('ApprovedProposal');
    expect(setQueryAndRouter).toHaveBeenCalledWith(
      { status: 'ApprovedProposal', limit: '25' },
      mockRouter,
    );
  });

  it('offers the three API names and translated labels', () => {
    draw();
    expect(status().data).toEqual([
      'ActiveProposal',
      'ApprovedProposal',
      'DeniedProposal',
    ]);
    expect(status().renderLabel('DeniedProposal')).toBe(
      'proposals:Filters.Denied',
    );
    expect(status().renderLabel('All')).toBe('proposals:Filters.All');
  });

  it('returns an unrecognised value unchanged from renderLabel', () => {
    draw();
    expect(status().renderLabel('Mystery')).toBe('Mystery');
  });

  it('removes status and page on All', () => {
    mockRouter.query.status = 'ActiveProposal';
    mockRouter.query.page = '2';
    draw();
    status().onClick('All');
    expect(setQueryAndRouter).toHaveBeenCalledWith({}, mockRouter);
  });

  it('does not write an arbitrary value into the URL', () => {
    draw();
    status().onClick('Active&page=9');
    const [query] = (setQueryAndRouter as jest.Mock).mock.calls[0];
    expect(query.status).toBeUndefined();
  });

  it('shows the current status when the URL carries a known one', () => {
    mockRouter.query.status = 'DeniedProposal';
    draw();
    expect(status().current).toBe('DeniedProposal');
  });

  it('shows All for an unknown status in the URL', () => {
    mockRouter.query.status = 'Bogus';
    draw();
    expect(status().current).toBeUndefined();
  });

  it('renders nothing until the router is ready', () => {
    mockRouter.isReady = false;
    draw();
    expect(mockCaptured).toHaveLength(0);
  });
});
