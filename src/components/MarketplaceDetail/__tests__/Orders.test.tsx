import theme from '@/styles/theme';
import { orderState } from '@/services/requests/marketplace/orderStatus';
import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import { NOW, order } from '../__mocks__/order';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => value,
}));
jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/detailShims').reactDomShim(),
);
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/detailShims').i18nShim(),
);
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ getInteractionsButtons: () => [() => null] }),
}));

const mockTableProps: Record<string, any>[] = [];
jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: (props: Record<string, any>) => {
    mockTableProps.push(props);
    const Filters = props.Filters as React.FC | undefined;
    return <div data-testid="table">{Filters ? <Filters /> : null}</div>;
  },
}));

const mockOrdersCall = jest.fn();
jest.mock('@/services/requests/marketplace', () => ({
  marketplaceOrdersCall: (...args: unknown[]) => mockOrdersCall(...args),
}));

import MarketplaceOrders, { ORDERS_CLOCK_INTERVAL_MS } from '../Orders';
import { ORDERS_ROW_MIN_WIDTH } from '../styles';

const makeUi = () => (
  <ThemeProvider theme={theme}>
    <MarketplaceOrders marketplaceId="c0ffee0000000001" />
  </ThemeProvider>
);

const lastProps = () => mockTableProps[mockTableProps.length - 1];

beforeEach(() => {
  mockTableProps.length = 0;
  mockOrdersCall.mockReset();
});

afterEach(() => jest.useRealTimers());

describe('MarketplaceOrders', () => {
  it('renders the heading and sub line through the table Filters prop', () => {
    render(makeUi());
    expect(screen.getByTestId('marketplace-orders')).toBeInTheDocument();
    expect(screen.getByTestId('table')).toHaveTextContent('Orders');
    expect(typeof lastProps().Filters).toBe('function');
    expect(screen.getByRole('heading', { name: 'Orders' })).toBeInTheDocument();
  });

  it('passes the same Filters component across a re-render', () => {
    const { rerender } = render(makeUi());
    const first = lastProps().Filters;
    const before = mockTableProps.length;
    rerender(makeUi());
    expect(mockTableProps.length).toBeGreaterThan(before);
    expect(lastProps().Filters).toBe(first);
  });

  it('has seven headers and an empty one for the action column only', () => {
    render(makeUi());
    const { header } = lastProps();
    expect(header).toHaveLength(7);
    expect(header[6]).toBe('');
    header
      .slice(0, 6)
      .forEach((heading: string) => expect(heading).not.toBe(''));
  });

  it('requests the orders of this marketplace for the asked page', () => {
    render(makeUi());
    lastProps().request(2, 20);
    expect(mockOrdersCall).toHaveBeenCalledWith('c0ffee0000000001', 2, 20);
  });

  it('survives the header string and returns seven sections per order', () => {
    render(makeUi());
    const { rowSections } = lastProps();
    expect(Array.isArray(rowSections('NFT'))).toBe(true);
    expect(rowSections(order())).toHaveLength(7);
  });

  it('passes the empty message of the marketplace to the table', () => {
    render(makeUi());
    expect(lastProps().emptyMessage).toBe('No sell orders yet');
  });

  it('hands the table its card, skeleton and breakpoint settings', () => {
    render(makeUi());
    const props = lastProps();
    expect(props.cardBreakpoint).toBe(ORDERS_ROW_MIN_WIDTH);
    expect(props.MobileCard).toBeDefined();
    expect(props.MobileCardSkeleton).toBeDefined();
    expect(props.skeletonWidths).toHaveLength(7);
  });
});

describe('MarketplaceOrders clock', () => {
  const renderStatus = () => {
    const [, , , , status] = lastProps().rowSections(
      order({ endTime: NOW + 60 }),
    );
    return render(
      <ThemeProvider theme={theme}>
        {status.element({} as never)}
      </ThemeProvider>,
    );
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW * 1000);
  });

  it('flips an order from open to expired once its end time has passed', () => {
    const ending = order({ endTime: NOW + 60 });
    render(makeUi());
    expect(lastProps().mobileCardProps.nowSeconds).toBe(NOW);
    expect(orderState(ending, lastProps().mobileCardProps.nowSeconds)).toBe(
      'open',
    );

    act(() => {
      jest.advanceTimersByTime(ORDERS_CLOCK_INTERVAL_MS * 3);
    });

    const { nowSeconds } = lastProps().mobileCardProps;
    expect(nowSeconds).toBeGreaterThan(ending.endTime);
    expect(orderState(ending, nowSeconds)).toBe('expired');
  });

  it('renders the status of the row against the moved clock', () => {
    render(makeUi());
    const before = renderStatus();
    expect(screen.getByTestId('order-status')).toHaveTextContent('Open');
    before.unmount();

    act(() => {
      jest.advanceTimersByTime(ORDERS_CLOCK_INTERVAL_MS * 3);
    });

    renderStatus();
    expect(screen.getByTestId('order-status')).toHaveTextContent('Expired');
  });
});
