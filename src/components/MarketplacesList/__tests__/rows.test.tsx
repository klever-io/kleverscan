import theme from '@/styles/theme';
import { IMarketplace } from '@/types/marketplaces';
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
  jest.requireActual('../__mocks__/shims').reactDomShim(),
);
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/shims').i18nShim(),
);
jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('../useOpenListings', () => ({
  useOpenListings: () => ({
    data: { total: 3, byMarketplace: { c0ffee0000000001: 3 }, complete: true },
    pending: false,
    failed: false,
  }),
}));

import { MarketplaceCell, useColumnLabel } from '../cells';
import { MARKETPLACE_COLUMNS, MarketplaceColumnKey } from '../columns';
import { COLUMN_LAYOUT, marketplaceRowSections } from '../rows';

const marketplace = (overrides: Partial<IMarketplace> = {}): IMarketplace => ({
  id: 'c0ffee0000000001',
  name: 'Alpha Market',
  ownerAddress: 'klv1owner0000',
  referralAddress: 'klv1referral0',
  referralPercentage: 200,
  assets: null,
  ...overrides,
});

const renderRow = (item: IMarketplace) =>
  render(
    <ThemeProvider theme={theme}>
      {marketplaceRowSections(item).map((section, index) => (
        <div key={index} data-testid={`cell-${index}`}>
          {section.element({} as never)}
        </div>
      ))}
    </ThemeProvider>,
  );

const expectSelfStandingOwnerBadge = () => {
  const badge = screen.getByTestId('owner-badge');
  expect(badge.childNodes[0].textContent).toBe('Owner');
  const hidden = badge.querySelector('span');
  expect(hidden).not.toBeNull();
  expect(hidden?.textContent).toMatch(/referral address is also the owner/i);
  expect(hidden?.getAttribute('aria-label')).toBeNull();
};

describe('marketplaceRowSections', () => {
  it('survives the header string the shared table passes', () => {
    expect(() => marketplaceRowSections('Marketplace')).not.toThrow();
    expect(marketplaceRowSections('Marketplace')).toBe(COLUMN_LAYOUT);
  });

  it('survives null', () => {
    expect(marketplaceRowSections(null as unknown as string)).toBe(
      COLUMN_LAYOUT,
    );
  });

  it('returns one section per column, with the column widths', () => {
    const sections = marketplaceRowSections(marketplace());
    expect(sections).toHaveLength(MARKETPLACE_COLUMNS.length);
    expect(sections.map(section => section.width)).toEqual(
      MARKETPLACE_COLUMNS.map(column => column.width),
    );
  });

  it('links the name to the absolute marketplace path', () => {
    renderRow(marketplace());
    const link = screen.getByTestId('marketplace-link');
    expect(link).toHaveAttribute('href', '/marketplace/c0ffee0000000001');
    expect(link).toHaveTextContent('Alpha Market');
  });

  it('encodes the id in the path', () => {
    renderRow(marketplace({ id: 'a/b?c' }));
    expect(screen.getByTestId('marketplace-link')).toHaveAttribute(
      'href',
      '/marketplace/a%2Fb%3Fc',
    );
  });

  it('links owner and referral to absolute account paths', () => {
    renderRow(marketplace());
    const links = screen.getAllByTestId('marketplace-address-link');
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/account/klv1owner0000',
      '/account/klv1referral0',
    ]);
  });

  it('shows the fee and the listing count', () => {
    renderRow(marketplace());
    expect(screen.getByTestId('cell-4')).toHaveTextContent('2%');
    expect(screen.getByTestId('cell-5')).toHaveTextContent('3');
  });

  it('badges the referral only when it equals the owner', () => {
    const same = renderRow(marketplace({ referralAddress: 'klv1owner0000' }));
    expect(screen.getAllByTestId('owner-badge')).toHaveLength(1);
    same.unmount();
    renderRow(marketplace());
    expect(screen.queryByTestId('owner-badge')).toBeNull();
  });

  it('shows the empty marker for a missing referral, without a badge', () => {
    renderRow(marketplace({ referralAddress: '' }));
    expect(screen.getByTestId('cell-3')).toHaveTextContent('- -');
    expect(screen.queryByTestId('owner-badge')).toBeNull();
  });
});

describe('MarketplaceCell title', () => {
  it('is just the id when the marketplace has no name', () => {
    render(<MarketplaceCell id="c0ffee0000000001" />);
    expect(screen.getByTestId('marketplace-link')).toHaveAttribute(
      'title',
      'c0ffee0000000001',
    );
  });

  it('is name and id when the marketplace has a name', () => {
    render(<MarketplaceCell id="c0ffee0000000001" name="Alpha Market" />);
    expect(screen.getByTestId('marketplace-link')).toHaveAttribute(
      'title',
      'Alpha Market · c0ffee0000000001',
    );
  });
});

describe('useColumnLabel', () => {
  const Label: React.FC<{ columnKey: string }> = ({ columnKey }) => (
    <span data-testid="label">
      {useColumnLabel()(columnKey as MarketplaceColumnKey)}
    </span>
  );

  it('returns the key itself for an unknown column', () => {
    render(<Label columnKey="nonsense" />);
    expect(screen.getByTestId('label')).toHaveTextContent('nonsense');
  });
});

describe('owner badge accessible text', () => {
  it('keeps the visible label and adds a self standing hidden sentence', () => {
    renderRow(marketplace({ referralAddress: 'klv1owner0000' }));
    expectSelfStandingOwnerBadge();
  });
});
