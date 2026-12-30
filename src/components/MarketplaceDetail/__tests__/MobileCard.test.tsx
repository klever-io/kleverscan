import theme from '@/styles/theme';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => `${String(value).slice(0, 8)}...`,
}));
jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/detailShims').reactDomShim(),
);
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/detailShims').i18nShim(),
);
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({
    getInteractionsButtons: () => [
      ({ children }: React.PropsWithChildren) => (
        <button data-testid="buy-button">{children}</button>
      ),
    ],
  }),
}));

import { NOW, order } from '../__mocks__/order';
import OrdersMobileCard from '../MobileCard';
import OrdersMobileCardSkeleton from '../MobileCardSkeleton';

const renderCard = (overrides = {}) =>
  render(
    <ThemeProvider theme={theme}>
      <OrdersMobileCard item={order(overrides)} index={0} nowSeconds={NOW} />
    </ThemeProvider>,
  );

describe('OrdersMobileCard', () => {
  it('shows the nft, status, price, type, seller and end', () => {
    renderCard();
    const card = screen.getByTestId('table-row-0');
    expect(card).toHaveTextContent('TESTCOL-ABCD/7');
    expect(card).toHaveTextContent('Open');
    expect(card).toHaveTextContent('12,500 KLV');
    expect(card).toHaveTextContent('Buy it now');
    expect(card).toHaveTextContent('klv1sell');
    expect(card).toHaveTextContent('Ends');
    expect(card).toHaveTextContent('in 8 days');
  });

  it('names the buy button after the NFT through hidden text', () => {
    renderCard({ collectionId: 'TESTCOL-ABCD', assetId: '9' });
    expect(screen.getByTestId('buy-button')).toHaveTextContent(
      'TESTCOL-ABCD/9',
    );
  });

  it('shows the buy button for an open order', () => {
    renderCard();
    expect(screen.getByTestId('buy-button')).toBeInTheDocument();
  });

  it.each([
    ['expired', { endTime: NOW - 10 }],
    ['sold', { status: 'fulfilled' }],
    ['canceled', { status: 'canceled' }],
    ['unknown', { status: 'weird' }],
  ])('shows no buy button for a %s order', (_name, overrides) => {
    renderCard(overrides);
    expect(screen.queryByTestId('buy-button')).toBeNull();
  });

  it('labels the end line Ended once the order is not open', () => {
    renderCard({ endTime: NOW - 3 * 86400 });
    const card = screen.getByTestId('table-row-0');
    expect(card).toHaveTextContent('Ended');
    expect(card).toHaveTextContent('3 days ago');
  });

  it.each([
    ['open', {}],
    ['canceled', { status: 'canceled' }],
    ['sold', { status: 'fulfilled' }],
  ])(
    'labels the end line Ends for a %s order that ends in the future',
    (_name, overrides) => {
      renderCard(overrides);
      const card = screen.getByTestId('table-row-0');
      expect(card).toHaveTextContent('Ends');
      expect(card).not.toHaveTextContent('Ended');
    },
  );

  it('labels the end line Ended, not Ends, for an order that ended', () => {
    renderCard({ endTime: NOW - 86400 });
    const card = screen.getByTestId('table-row-0');
    expect(card).toHaveTextContent('Ended');
    expect(card).not.toHaveTextContent('Ends');
  });

  it('shows the empty marker for the price without a precision', () => {
    renderCard({ precision: undefined });
    expect(screen.getByTestId('table-row-0')).toHaveTextContent('- -');
    expect(screen.getByTestId('table-row-0')).not.toHaveTextContent('12,500');
  });
});

describe('OrdersMobileCardSkeleton', () => {
  it('uses the same labels as the card and has no buy button', () => {
    render(
      <ThemeProvider theme={theme}>
        <OrdersMobileCardSkeleton index={0} />
      </ThemeProvider>,
    );
    const skeleton = screen.getByTestId('table-row-skeleton-0');
    ['Price', 'Type', 'Seller', 'Ends'].forEach(label =>
      expect(skeleton).toHaveTextContent(label),
    );
    expect(screen.queryByTestId('buy-button')).toBeNull();
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
  });
});

describe('OrdersMobileCard auctions', () => {
  it('shows no buy button for an open auction, and one for an open BuyItNow', () => {
    renderCard({ marketType: 'Auction', currentBid: 4_000_000 });
    expect(screen.queryByTestId('buy-button')).toBeNull();
    expect(screen.queryByTestId('order-buy')).toBeNull();
  });

  it('keeps the buy button for an open BuyItNow order', () => {
    renderCard({ marketType: 'BuyItNow' });
    expect(screen.getByTestId('buy-button')).toBeInTheDocument();
  });

  it('labels a bid amount Current bid and shows the bid', () => {
    renderCard({ marketType: 'Auction', price: 0, currentBid: 4_000_000 });
    const card = screen.getByTestId('table-row-0');
    expect(card).toHaveTextContent('Current bid');
    expect(card).toHaveTextContent('4 KLV');
    expect(card).not.toHaveTextContent('Price');
  });

  it('labels a reserve amount Reserve price and shows the reserve', () => {
    renderCard({ marketType: 'Auction', price: 0, reservePrice: 1_000_000 });
    const card = screen.getByTestId('table-row-0');
    expect(card).toHaveTextContent('Reserve price');
    expect(card).toHaveTextContent('1 KLV');
  });

  it('keeps the Price label for a BuyItNow order', () => {
    renderCard();
    expect(screen.getByTestId('table-row-0')).toHaveTextContent('Price');
  });
});

describe('OrdersMobileCard end line by state', () => {
  const cases = [
    ['open with a future end', {}, 'Ends', 'in 8 days'],
    ['expired with a past end', { endTime: NOW - 86400 }, 'Ended', '1 day ago'],
    [
      'ended auction with a bid',
      { endTime: NOW - 86400, marketType: 'Auction', currentBid: 1_000_000 },
      'Ended',
      '1 day ago',
    ],
    ['sold with a future end', { status: 'fulfilled' }, 'Ends', '- -'],
    ['canceled with a future end', { status: 'canceled' }, 'Ends', '- -'],
    [
      'sold with a past end',
      { status: 'fulfilled', endTime: NOW - 86400 },
      'Ends',
      '- -',
    ],
  ] as const;

  it.each(cases)('%s', (_name, overrides, label, value) => {
    renderCard(overrides);
    const card = screen.getByTestId('table-row-0');
    expect(card).toHaveTextContent(label);
    if (label === 'Ends') expect(card).not.toHaveTextContent('Ended');
    if (value === '- -') {
      expect(card).not.toHaveTextContent(/\d+ (minute|hour|day)s? ago/);
      expect(card).not.toHaveTextContent(/in \d+ (minute|hour|day)/);
      expect(card).toHaveTextContent('- -');
    } else {
      expect(card).toHaveTextContent(value);
    }
  });
});
