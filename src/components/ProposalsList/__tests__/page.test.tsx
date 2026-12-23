import theme from '@/styles/theme';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('next-i18next', () => {
  const bundles: Record<string, unknown> = {
    proposals: jest.requireActual(
      '../../../../public/locales/en/proposals.json',
    ),
    common: jest.requireActual('../../../../public/locales/en/common.json'),
  };
  const lookup = (bundle: unknown, path: string): unknown =>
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
        const [namespace, path] = key.split(':');
        const value = lookup(bundles[namespace], path);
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

const mockPush = jest.fn();
const mockRouter: {
  isReady: boolean;
  query: Record<string, string | string[] | undefined>;
  pathname: string;
  push: jest.Mock;
} = { isReady: true, query: {}, pathname: '/proposals', push: mockPush };
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('next-i18next/serverSideTranslations', () => ({
  serverSideTranslations: jest.fn(async () => ({ _nextI18Next: {} })),
}));

jest.mock('@/assets/title-icons', () => ({ Proposals: () => null }));
jest.mock('@/components/Layout/Title', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
jest.mock('@/components/ProposalsList/Summary', () => ({
  __esModule: true,
  default: () => <div data-testid="summary" />,
}));
jest.mock('@/components/ProposalsList/ProposalsTab', () => ({
  __esModule: true,
  default: () => <div data-testid="proposals-tab-content" />,
}));
jest.mock('@/components/NetworkParamsList/NetworkParamsTab', () => ({
  __esModule: true,
  default: () => <div data-testid="parameters-tab-content" />,
}));

import Proposals, { getServerSideProps } from '@/pages/proposals';

const renderPage = () =>
  render(
    <ThemeProvider theme={theme}>
      <Proposals />
    </ThemeProvider>,
  );

const tabs = () => screen.getAllByTestId('tab');
const selected = () =>
  screen
    .getByTestId(/tab-content-/)
    .getAttribute('data-testid')
    ?.replace('tab-content-', '');

beforeEach(() => {
  mockPush.mockReset();
  mockRouter.isReady = true;
  mockRouter.query = {};
});

describe('proposals page', () => {
  it('opens the Proposals tab when there is no tab in the address', () => {
    renderPage();

    expect(screen.getByTestId('proposals-tab-content')).toBeInTheDocument();
    expect(screen.queryByTestId('parameters-tab-content')).toBeNull();
    expect(selected()).toBe('0');
  });

  it.each(['parameters', 'Network Parameters'])(
    'opens the Network Parameters tab for ?tab=%s',
    tab => {
      mockRouter.query = { tab };
      renderPage();

      expect(screen.getByTestId('parameters-tab-content')).toBeInTheDocument();
      expect(screen.queryByTestId('proposals-tab-content')).toBeNull();
      expect(selected()).toBe('1');
    },
  );

  it('opens the first tab for an unknown value', () => {
    mockRouter.query = { tab: 'nonsense' };
    renderPage();

    expect(screen.getByTestId('proposals-tab-content')).toBeInTheDocument();
    expect(selected()).toBe('0');
  });

  it('mounts no tab and highlights none before the router is ready', () => {
    mockRouter.isReady = false;
    renderPage();

    expect(selected()).toBe('-1');
    expect(screen.queryByTestId('proposals-tab-content')).toBeNull();
    expect(screen.queryByTestId('parameters-tab-content')).toBeNull();
  });

  it('does not push to the router on mount', () => {
    renderPage();

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('puts the tab KEY in the address and drops page, limit and status', () => {
    mockRouter.query = { page: '3', limit: '20', status: 'ActiveProposal' };
    renderPage();
    expect(tabs()).toHaveLength(2);

    fireEvent.click(tabs()[1]);

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).toEqual({
      pathname: '/proposals',
      query: { tab: 'parameters' },
    });
  });

  it('keeps unrelated query keys when switching back', () => {
    mockRouter.query = { tab: 'parameters', foo: 'bar' };
    renderPage();

    fireEvent.click(tabs()[0]);

    expect(mockPush.mock.calls[0][0].query).toEqual({
      tab: 'proposals',
      foo: 'bar',
    });
  });

  it('loads the table namespace on the server', async () => {
    const { serverSideTranslations } = jest.requireMock(
      'next-i18next/serverSideTranslations',
    );
    await getServerSideProps({ locale: 'en' } as never);

    expect(serverSideTranslations.mock.calls[0][1]).toEqual([
      'common',
      'proposals',
      'table',
    ]);
  });

  it('falls back to the en locale when the request carries none', async () => {
    const { serverSideTranslations } = jest.requireMock(
      'next-i18next/serverSideTranslations',
    );
    serverSideTranslations.mockClear();
    await getServerSideProps({} as never);

    expect(serverSideTranslations.mock.calls[0][0]).toBe('en');
  });
});
