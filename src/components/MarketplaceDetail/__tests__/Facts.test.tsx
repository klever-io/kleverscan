import theme from '@/styles/theme';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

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

// Facts only borrows OwnerBadge from the list cells; keep their request chain out.
jest.mock('@/components/MarketplacesList/useOpenListings', () => ({
  useOpenListings: jest.fn(),
}));

const mockUseActiveListings = jest.fn();
jest.mock('../useActiveListings', () => ({
  useActiveListings: (...args: unknown[]) => mockUseActiveListings(...args),
}));

import MarketplaceFacts, { IMarketplaceFacts } from '../Facts';

const facts = (overrides: Partial<IMarketplaceFacts> = {}) => ({
  id: 'c0ffee0000000001',
  name: 'Alpha Market',
  ownerAddress: 'klv1owner0000',
  referralAddress: 'klv1referral0',
  referralPercentage: 200,
  ...overrides,
});

const renderFacts = (props: IMarketplaceFacts) =>
  render(
    <ThemeProvider theme={theme}>
      <MarketplaceFacts {...props} />
    </ThemeProvider>,
  );

const row = (label: string) =>
  screen.getByText(label).parentElement as HTMLElement;

beforeEach(() => {
  mockUseActiveListings.mockReset();
  mockUseActiveListings.mockReturnValue({ count: 4, pending: false });
});

const expectSelfStandingOwnerBadge = () => {
  const badge = screen.getByTestId('owner-badge');
  expect(badge.childNodes[0].textContent).toBe('Owner');
  const hidden = badge.querySelector('span');
  expect(hidden).not.toBeNull();
  expect(hidden?.textContent).toMatch(/referral address is also the owner/i);
  expect(hidden?.getAttribute('aria-label')).toBeNull();
};

describe('MarketplaceFacts', () => {
  it('shows every fact with the full owner address', () => {
    renderFacts(facts());
    expect(screen.getByTestId('marketplace-overview')).toBeInTheDocument();
    expect(row('Name')).toHaveTextContent('Alpha Market');
    expect(row('ID')).toHaveTextContent('c0ffee0000000001');
    expect(row('Owner')).toHaveTextContent('klv1owner0000');
    expect(screen.getByText('klv1owner0000').closest('a')).toHaveAttribute(
      'href',
      '/account/klv1owner0000',
    );
    expect(row('Referral fee')).toHaveTextContent('2%');
  });

  it('shows the Owner badge only when the referral is the owner', () => {
    renderFacts(facts({ referralAddress: 'klv1owner0000' }));
    expect(screen.getByTestId('owner-badge')).toBeInTheDocument();
  });

  it('gives the Owner badge a self standing hidden sentence', () => {
    renderFacts(facts({ referralAddress: 'klv1owner0000' }));
    expectSelfStandingOwnerBadge();
  });

  it('shows no Owner badge when the referral differs from the owner', () => {
    renderFacts(facts());
    expect(screen.queryByTestId('owner-badge')).toBeNull();
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
  ])('shows the empty marker for a %s referral', (_name, referralAddress) => {
    renderFacts(facts({ referralAddress }));
    expect(row('Referral')).toHaveTextContent('- -');
    expect(screen.queryByTestId('owner-badge')).toBeNull();
  });

  it.each([
    ['null', null],
    ['whitespace only', '   '],
    ['non-text', 42 as unknown as string],
  ])('shows the empty marker for a %s name', (_name, name) => {
    renderFacts(facts({ name }));
    expect(row('Name')).toHaveTextContent('- -');
  });

  it('shows a fee of 0% when the percentage is omitted', () => {
    renderFacts(facts({ referralPercentage: undefined }));
    expect(row('Referral fee')).toHaveTextContent('0%');
  });

  it('shows 0% when the server sent null for an omitted percentage', () => {
    renderFacts(facts({ referralPercentage: null }));
    expect(row('Referral fee')).toHaveTextContent('0%');
  });

  it('asks for the listings of this marketplace', () => {
    renderFacts(facts());
    expect(mockUseActiveListings).toHaveBeenCalledWith('c0ffee0000000001');
    expect(row('Active listings')).toHaveTextContent('4');
  });

  it('shows the number 0 as a number, not as missing', () => {
    mockUseActiveListings.mockReturnValue({ count: 0, pending: false });
    renderFacts(facts());
    expect(row('Active listings')).toHaveTextContent(/^Active listings0$/);
  });

  it('shows a skeleton and no number while pending', () => {
    mockUseActiveListings.mockReturnValue({ count: undefined, pending: true });
    renderFacts(facts());
    expect(row('Active listings')).not.toHaveTextContent(/\d|- -/);
  });

  it('shows the empty marker when the count failed', () => {
    mockUseActiveListings.mockReturnValue({ count: undefined, pending: false });
    renderFacts(facts());
    expect(row('Active listings')).toHaveTextContent('- -');
  });
});
