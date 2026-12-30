import theme from '@/styles/theme';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/detailShims').reactDomShim(),
);
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/detailShims').i18nShim(),
);

const mockGetInteractionsButtons = jest.fn();
const stableGetInteractionsButtons = (...args: unknown[]) =>
  mockGetInteractionsButtons(...args);
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({
    getInteractionsButtons: stableGetInteractionsButtons,
  }),
}));

import { NOW, order } from '../__mocks__/order';
import BuyCell, { BuyButton } from '../BuyCell';

const Button = ({ children }: React.PropsWithChildren) => (
  <button data-testid="buy-button">
    {children}
    <span>Place Buy Order</span>
  </button>
);

beforeEach(() => {
  mockGetInteractionsButtons.mockReset();
  mockGetInteractionsButtons.mockReturnValue([Button]);
});

const LISTING = {
  orderId: 'c0ffee0000000001',
  currencyId: 'TESTCUR-WXYZ',
  price: 12_500_000_000,
  precision: 6,
};

const lastDefaults = () =>
  mockGetInteractionsButtons.mock.calls.at(-1)?.[0][0].defaultValues;

const renderCell = (overrides = {}, now = NOW) =>
  render(
    <ThemeProvider theme={theme}>
      <BuyCell order={order(overrides)} nowSeconds={now} />
    </ThemeProvider>,
  );

describe('BuyCell', () => {
  it('renders the button for an open order', () => {
    renderCell();
    expect(screen.getByTestId('buy-button')).toBeInTheDocument();
  });

  it('prefills the order id, the currency and the display price', () => {
    renderCell(LISTING);
    expect(mockGetInteractionsButtons).toHaveBeenCalledTimes(1);
    expect(mockGetInteractionsButtons).toHaveBeenCalledWith([
      {
        title: 'Place Buy Order',
        contractType: 'BuyContract',
        defaultValues: {
          buyType: 1,
          id: 'c0ffee0000000001',
          currencyId: 'TESTCUR-WXYZ',
          amount: 12500,
        },
      },
    ]);
  });

  it('prefills no price when the precision is unknown', () => {
    renderCell({ ...LISTING, precision: undefined });
    expect(lastDefaults()).toStrictEqual({
      buyType: 1,
      id: 'c0ffee0000000001',
      currencyId: 'TESTCUR-WXYZ',
    });
  });

  it('prefills no price for a zero price', () => {
    renderCell({ ...LISTING, price: 0 });
    expect(lastDefaults()).toStrictEqual({
      buyType: 1,
      id: 'c0ffee0000000001',
      currencyId: 'TESTCUR-WXYZ',
    });
  });

  it('prefills no currency when the order has none', () => {
    renderCell({ ...LISTING, currencyId: '' });
    expect(lastDefaults()).toStrictEqual({
      buyType: 1,
      id: 'c0ffee0000000001',
    });
  });

  it('does not render the button for an expired order', () => {
    renderCell({ endTime: NOW - 10 });
    expect(screen.queryByTestId('buy-button')).toBeNull();
  });

  it('does not render the button for a sold order', () => {
    renderCell({ status: 'fulfilled' });
    expect(screen.queryByTestId('buy-button')).toBeNull();
  });

  it('does not render the button for a canceled order', () => {
    renderCell({ status: 'canceled' });
    expect(screen.queryByTestId('buy-button')).toBeNull();
  });

  it('does not render the button for an unknown status', () => {
    renderCell({ status: 'pending' as never });
    expect(screen.queryByTestId('buy-button')).toBeNull();
  });

  it('does not render the button without an end time', () => {
    renderCell({ endTime: undefined as never });
    expect(screen.queryByTestId('buy-button')).toBeNull();
  });

  it('keeps the same button component across re-renders', () => {
    const view = renderCell();
    const first = screen.getByTestId('buy-button');
    view.rerender(
      <ThemeProvider theme={theme}>
        <BuyCell order={order()} nowSeconds={NOW} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('buy-button')).toBe(first);
    expect(mockGetInteractionsButtons).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['price', { price: 9_000_000 }, { amount: 9 }],
    ['precision', { precision: 8 }, { amount: 125 }],
    [
      'currency',
      { currencyId: 'TESTCUR-QRST' },
      { currencyId: 'TESTCUR-QRST' },
    ],
    ['order id', { orderId: 'c0ffee0000000002' }, { id: 'c0ffee0000000002' }],
  ])('rebuilds the button when the %s changes', (_name, change, expected) => {
    const view = renderCell(LISTING);
    view.rerender(
      <ThemeProvider theme={theme}>
        <BuyCell order={order({ ...LISTING, ...change })} nowSeconds={NOW} />
      </ThemeProvider>,
    );
    expect(mockGetInteractionsButtons).toHaveBeenCalledTimes(2);
    expect(lastDefaults()).toStrictEqual({
      buyType: 1,
      id: 'c0ffee0000000001',
      currencyId: 'TESTCUR-WXYZ',
      amount: 12500,
      ...expected,
    });
  });
});

describe('BuyCell for auctions', () => {
  it('still renders the button for an open BuyItNow order', () => {
    renderCell({ marketType: 'BuyItNow' });
    expect(screen.getByTestId('buy-button')).toBeInTheDocument();
  });

  it.each([
    ['open', {}],
    ['open with a bid', { currentBid: 4_000_000 }],
    ['open with an instant-buy price', { price: 9_000_000 }],
    ['expired', { endTime: NOW - 10 }],
    ['sold', { status: 'fulfilled' }],
  ])('renders no button for a %s auction', (_name, overrides) => {
    renderCell({ marketType: 'Auction', ...overrides });
    expect(screen.queryByTestId('buy-button')).toBeNull();
    expect(screen.queryByTestId('order-buy')).toBeNull();
  });
});

describe('BuyCell accessible name', () => {
  it('names each button after its NFT, keeping the visible label', () => {
    renderCell({ collectionId: 'TESTCOL-ABCD', assetId: '7' });
    const button = screen.getByRole('button', {
      name: /TESTCOL-ABCD\/7.*Place Buy Order/,
    });
    expect(button).toHaveTextContent('TESTCOL-ABCD/7');
    expect(button.querySelector('span:last-child')).toHaveTextContent(
      /^Place Buy Order$/,
    );
  });

  it('tells two rows apart by their NFT', () => {
    render(
      <ThemeProvider theme={theme}>
        <BuyCell order={order({ assetId: '7' })} nowSeconds={NOW} />
        <BuyCell order={order({ assetId: '8' })} nowSeconds={NOW} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole('button', { name: /TESTCOL-ABCD\/7/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /TESTCOL-ABCD\/8/ }),
    ).toBeInTheDocument();
  });
});
