import React from 'react';
import theme from '@/styles/theme';
import { render } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/shims').reactDomShim(),
);
jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => value,
}));
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/shims').i18nShim(),
);

const mockTableProps: Record<string, any>[] = [];
jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: (props: Record<string, any>) => {
    mockTableProps.push(props);
    return <div data-testid="table" />;
  },
}));

const mockListCall = jest.fn();
jest.mock('@/services/requests/marketplace', () => ({
  marketplacesListCall: (...args: unknown[]) => mockListCall(...args),
}));

import MarketplacesList from '../List';
import { MARKETPLACES_ROW_MIN_WIDTH } from '../styles';

const lastProps = () => mockTableProps[mockTableProps.length - 1];

const renderList = () =>
  render(
    <ThemeProvider theme={theme}>
      <MarketplacesList />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockTableProps.length = 0;
  mockListCall.mockReset();
});

describe('MarketplacesList', () => {
  it('passes both the page and the limit through to the list call', () => {
    renderList();
    lastProps().request(3, 20);
    expect(mockListCall).toHaveBeenCalledWith(3, 20);
  });

  it('wires the marketplaces data name, card and breakpoint to the table', () => {
    renderList();
    const props = lastProps();
    expect(props.dataName).toBe('marketplaces');
    expect(props.cardBreakpoint).toBe(MARKETPLACES_ROW_MIN_WIDTH);
    expect(props.MobileCard).toBeDefined();
    expect(props.MobileCardSkeleton).toBeDefined();
    expect(props.skeletonWidths).toHaveLength(6);
  });
});
