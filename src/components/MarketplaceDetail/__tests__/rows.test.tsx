import theme from '@/styles/theme';
import { IMarketplaceOrderRow } from '@/types/marketplaces';
import { render, screen, within } from '@testing-library/react';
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
jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: ({ msg, children }: { msg: string; children: React.ReactNode }) => (
    <span title={msg}>{children}</span>
  ),
}));
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({
    getInteractionsButtons: () => [() => <button>buy</button>],
  }),
}));

import { NOW, order } from '../__mocks__/order';
import { ORDER_COLUMNS } from '../columns';
import { COLUMN_LAYOUT, orderRowSections } from '../rows';

const renderRow = (item: IMarketplaceOrderRow) =>
  render(
    <ThemeProvider theme={theme}>
      {orderRowSections(item, { nowSeconds: NOW }).map((section, index) => (
        <div key={index} data-testid={`cell-${index}`}>
          {section.element({} as never)}
        </div>
      ))}
    </ThemeProvider>,
  );

describe('orderRowSections', () => {
  it('survives the header string the shared table passes', () => {
    expect(() => orderRowSections('NFT')).not.toThrow();
    expect(orderRowSections('NFT')).toBe(COLUMN_LAYOUT);
  });

  it('survives null', () => {
    expect(orderRowSections(null as unknown as string)).toBe(COLUMN_LAYOUT);
  });

  it('returns one section per column, seven in all', () => {
    const sections = orderRowSections(order(), { nowSeconds: NOW });
    expect(sections).toHaveLength(7);
    expect(sections).toHaveLength(ORDER_COLUMNS.length);
    expect(COLUMN_LAYOUT).toHaveLength(7);
  });

  it('renders the cells in column order', () => {
    renderRow(order());
    expect(
      within(screen.getByTestId('cell-0')).getByTestId('order-nft-link'),
    ).toHaveTextContent('TESTCOL-ABCD/7');
    expect(screen.getByTestId('cell-1')).toHaveTextContent('Buy it now');
    expect(screen.getByTestId('cell-3')).toHaveTextContent('in 8 days');
    expect(screen.getByTestId('cell-4')).toHaveTextContent('Open');
    expect(screen.getByTestId('cell-5')).toHaveTextContent('12,500 KLV');
  });

  it('right-aligns the price inside its amount wrapper', () => {
    renderRow(order());
    const price = within(screen.getByTestId('cell-5')).getByTestId(
      'order-price',
    );
    expect(price.parentElement).toHaveStyle('justify-content: flex-end');
  });
});
