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
jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: ({ msg, children }: { msg: string; children: React.ReactNode }) => (
    <span data-testid="tooltip" title={msg}>
      {children}
    </span>
  ),
}));
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ getInteractionsButtons: () => [() => null] }),
}));

import {
  EndsCell,
  orderCells,
  priceText,
  SellerCell,
  TypeText,
  useColumnLabel,
} from '../cells';
import { OrderColumnKey } from '../columns';
import { NOW, order } from '../__mocks__/order';

const renderCell = (node: React.ReactNode) =>
  render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);

describe('priceText', () => {
  it('shows the amount and currency at precision 6', () => {
    expect(priceText(order({ price: 12_500_000_000, precision: 6 }))).toBe(
      '12,500 KLV',
    );
  });

  it('shows the amount as is at precision 0', () => {
    expect(
      priceText(
        order({ price: 1500, precision: 0, currencyId: 'TESTCUR-WXYZ' }),
      ),
    ).toBe('1,500 TESTCUR-WXYZ');
  });

  it('shows the empty marker, never a number, without a precision', () => {
    const text = priceText(
      order({ price: 12_500_000_000, precision: undefined }),
    );
    expect(text).toBe('- -');
    expect(text).not.toMatch(/\d/);
  });
});

describe('type cell', () => {
  it.each([
    ['BuyItNow', 'Buy it now'],
    ['Auction', 'Auction'],
    ['Raffle', 'Raffle'],
  ])('labels %s as %s', (marketType, label) => {
    const cells = orderCells(order({ marketType: marketType as never }), NOW);
    renderCell(<>{cells.type()}</>);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('nft cell', () => {
  it('links to the nonce page', () => {
    renderCell(<>{orderCells(order(), NOW).nft()}</>);
    const link = screen.getByTestId('order-nft-link');
    expect(link).toHaveAttribute('href', '/asset/TESTCOL-ABCD/7');
  });
});

describe('ends cell', () => {
  it('shows a future end with the absolute date in the tooltip', () => {
    renderCell(<EndsCell endTime={NOW + 86400} nowSeconds={NOW} />);
    expect(screen.getByText('in 1 day')).toBeInTheDocument();
    expect(screen.getByTestId('tooltip').title).toMatch(/UTC$/);
  });

  it('shows a past end as ago', () => {
    renderCell(<EndsCell endTime={NOW - 3 * 86400} nowSeconds={NOW} />);
    expect(screen.getByText('3 days ago')).toBeInTheDocument();
  });

  it('shows the empty marker and no tooltip for a missing end time', () => {
    renderCell(<EndsCell endTime={0} nowSeconds={NOW} />);
    expect(screen.getByText('- -')).toBeInTheDocument();
    expect(screen.queryByTestId('tooltip')).toBeNull();
  });
});

describe('status cell', () => {
  it.each([
    ['created', NOW + 100, 'Open'],
    ['created', NOW - 100, 'Expired'],
    ['created', NOW - 100, 'Ended', { marketType: 'Auction', currentBid: 1 }],
    ['fulfilled', NOW + 100, 'Sold'],
    ['canceled', NOW + 100, 'Canceled'],
  ])('%s ending at %d reads %s', (status, endTime, label, extra = {}) => {
    renderCell(
      <>
        {orderCells(
          order({ status: status as never, endTime, ...extra }),
          NOW,
        ).status()}
      </>,
    );
    expect(screen.getByTestId('order-status')).toHaveTextContent(label);
  });
});

describe('seller cell', () => {
  it('links to the account page and offers a copy control', () => {
    renderCell(<SellerCell address="klv1seller000" />);
    expect(screen.getByTestId('marketplace-address-link')).toHaveAttribute(
      'href',
      '/account/klv1seller000',
    );
    expect(
      screen.getByRole('button', { name: 'Copy seller address' }),
    ).toBeInTheDocument();
  });
});

describe('TypeText', () => {
  it('renders the translated label for a known type', () => {
    renderCell(<TypeText marketType="BuyItNow" />);
    expect(screen.getByText('Buy it now')).toBeInTheDocument();
  });

  it('falls back to the raw type for an unknown one', () => {
    renderCell(<TypeText marketType="Lottery" />);
    expect(screen.getByText('Lottery')).toBeInTheDocument();
  });
});

describe('useColumnLabel', () => {
  const Label: React.FC<{ columnKey: string }> = ({ columnKey }) => (
    <span data-testid="label">
      {useColumnLabel()(columnKey as OrderColumnKey)}
    </span>
  );

  it('returns the key itself for an unknown column', () => {
    renderCell(<Label columnKey="nonsense" />);
    expect(screen.getByTestId('label')).toHaveTextContent('nonsense');
  });

  it('returns the translated heading for a known column', () => {
    renderCell(<Label columnKey="nft" />);
    expect(screen.getByTestId('label')).not.toHaveTextContent('nft');
  });
});

describe('priceText for auctions', () => {
  it('shows the current bid, not the instant-buy price', () => {
    expect(
      priceText(
        order({
          marketType: 'Auction',
          price: 0,
          currentBid: 4_000_000,
          reservePrice: 1_000_000,
        }),
      ),
    ).toBe('4 KLV');
  });

  it('shows the reserve when there is no bid', () => {
    expect(
      priceText(
        order({ marketType: 'Auction', price: 0, reservePrice: 1_000_000 }),
      ),
    ).toBe('1 KLV');
  });

  it('shows the empty marker for an auction without amounts', () => {
    expect(priceText(order({ marketType: 'Auction', price: 9_000_000 }))).toBe(
      '- -',
    );
  });

  it('shows the empty marker for a bid without a precision', () => {
    const text = priceText(
      order({
        marketType: 'Auction',
        currentBid: 4_000_000,
        precision: undefined,
      }),
    );
    expect(text).toBe('- -');
    expect(text).not.toMatch(/\d/);
  });
});

describe('price cell naming', () => {
  const priceOf = (overrides = {}) => {
    renderCell(<>{orderCells(order(overrides), NOW).price()}</>);
    return screen.getByTestId('order-price');
  };

  it('shows Current bid as visible text before a bid amount', () => {
    const cell = priceOf({ marketType: 'Auction', currentBid: 4_000_000 });
    expect(cell).toHaveTextContent('Current bid 4 KLV');
    const label = screen.getByText('Current bid');
    expect(label.closest('[data-testid="order-price"]')).toBe(cell);
    expect(getComputedStyle(label).position).not.toBe('absolute');
    expect(screen.getAllByText(/Current bid/)).toHaveLength(1);
  });

  it('shows Reserve price as visible text before a reserve amount', () => {
    const cell = priceOf({ marketType: 'Auction', reservePrice: 1_000_000 });
    expect(cell).toHaveTextContent('Reserve price 1 KLV');
    const label = screen.getByText('Reserve price');
    expect(getComputedStyle(label).position).not.toBe('absolute');
    expect(screen.getAllByText(/Reserve price/)).toHaveLength(1);
  });

  it('carries no extra words for a BuyItNow price', () => {
    const cell = priceOf();
    expect(cell).toHaveTextContent(/^12,500 KLV$/);
    expect(screen.queryByText('Current bid')).toBeNull();
    expect(screen.queryByText('Reserve price')).toBeNull();
  });
});

describe('ends cell by state', () => {
  const cases = [
    ['open with a future end', {}, 'in 8 days'],
    ['expired with a past end', { endTime: NOW - 86400 }, '1 day ago'],
    ['sold with a future end', { status: 'fulfilled' }, '- -'],
    ['canceled with a future end', { status: 'canceled' }, '- -'],
    [
      'sold with a past end',
      { status: 'fulfilled', endTime: NOW - 86400 },
      '- -',
    ],
  ] as const;

  it.each(cases)('%s', (_name, overrides, text) => {
    renderCell(<>{orderCells(order(overrides), NOW).ends()}</>);
    expect(screen.getByTestId('order-ends')).toHaveTextContent(
      new RegExp(`^${text}$`),
    );
    if (text === '- -') expect(screen.queryByTestId('tooltip')).toBeNull();
  });
});
