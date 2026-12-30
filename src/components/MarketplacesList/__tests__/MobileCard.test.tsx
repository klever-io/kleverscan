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

const mockUseOpenListings = jest.fn();
jest.mock('../useOpenListings', () => ({
  useOpenListings: () => mockUseOpenListings(),
}));

const open = (byMarketplace: Record<string, number>, complete = true) => ({
  data: { total: 0, byMarketplace, complete },
  pending: false,
  failed: false,
});

import MarketplacesMobileCard from '../MobileCard';
import MarketplacesMobileCardSkeleton from '../MobileCardSkeleton';

const item = (overrides: Partial<IMarketplace> = {}): IMarketplace => ({
  id: 'c0ffee0000000001',
  name: 'Alpha Market',
  ownerAddress: 'klv1owner0000',
  referralAddress: 'klv1referral0',
  referralPercentage: 200,
  assets: null,
  ...overrides,
});

const renderCard = (marketplace: IMarketplace) =>
  render(
    <ThemeProvider theme={theme}>
      <MarketplacesMobileCard item={marketplace} index={0} />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockUseOpenListings.mockReset();
  mockUseOpenListings.mockReturnValue(open({ c0ffee0000000001: 4 }));
});

const expectSelfStandingOwnerBadge = () => {
  const badge = screen.getByTestId('owner-badge');
  expect(badge.childNodes[0].textContent).toBe('Owner');
  const hidden = badge.querySelector('span');
  expect(hidden).not.toBeNull();
  expect(hidden?.textContent).toMatch(/referral address is also the owner/i);
  expect(hidden?.getAttribute('aria-label')).toBeNull();
};

describe('MarketplacesMobileCard', () => {
  it('shows the name as a link and keeps the id visible', () => {
    renderCard(item());
    expect(screen.getByTestId('table-row-0')).toBeInTheDocument();
    expect(screen.getByTestId('marketplace-link')).toHaveTextContent(
      'Alpha Market',
    );
    expect(screen.getByText('c0ffee0000000001')).toBeInTheDocument();
  });

  it.each(['', '   '])('falls back to the id for the name %j', name => {
    renderCard(item({ name }));
    expect(screen.getByTestId('marketplace-link')).toHaveTextContent(
      'c0ffee0000000001',
    );
    expect(screen.getByTestId('marketplace-link')).toHaveAttribute(
      'href',
      '/marketplace/c0ffee0000000001',
    );
  });

  it('badges a referral equal to the owner', () => {
    renderCard(item({ referralAddress: 'klv1owner0000' }));
    expect(screen.getByTestId('owner-badge')).toBeInTheDocument();
  });

  it('gives the badge a self standing hidden sentence next to the visible label', () => {
    renderCard(item({ referralAddress: 'klv1owner0000' }));
    expectSelfStandingOwnerBadge();
  });

  it('shows no badge when the referral differs from the owner', () => {
    renderCard(item());
    expect(screen.queryByTestId('owner-badge')).toBeNull();
  });

  it('shows no badge and the empty marker when the referral is missing', () => {
    renderCard(item({ referralAddress: '' }));
    expect(screen.queryByTestId('owner-badge')).toBeNull();
    expect(screen.getByText('- -')).toBeInTheDocument();
  });

  it('shows zero active listings as 0', () => {
    mockUseOpenListings.mockReturnValue(open({ other: 2 }));
    renderCard(item());
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('shows the empty marker when the shared request failed', () => {
    mockUseOpenListings.mockReturnValue({
      data: undefined,
      pending: false,
      failed: true,
    });
    renderCard(item());
    expect(screen.getByText('- -')).toBeInTheDocument();
  });

  it('shows the empty marker when the tally is incomplete', () => {
    mockUseOpenListings.mockReturnValue(open({ c0ffee0000000001: 1 }, false));
    renderCard(item());
    expect(screen.getByText('- -')).toBeInTheDocument();
    expect(screen.queryByText('1')).toBeNull();
  });

  it('shows a skeleton while the count is pending', () => {
    mockUseOpenListings.mockReturnValue({
      data: undefined,
      pending: true,
      failed: false,
    });
    renderCard(item());
    expect(screen.getAllByTestId('skeleton')).toHaveLength(1);
    expect(screen.queryByText('- -')).toBeNull();
  });

  it('shows the zero fee for a marketplace without a percentage', () => {
    renderCard(item({ referralPercentage: undefined }));
    expect(screen.getByText('0%')).toBeInTheDocument();
  });
});

describe('MarketplacesMobileCardSkeleton', () => {
  const labelsOf = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('span'))
      .map(node => node.textContent)
      .filter(text =>
        ['Owner', 'Referral', 'Referral fee', 'Active listings'].includes(
          text ?? '',
        ),
      );

  it('renders the same labels as the loaded card', () => {
    const loaded = renderCard(item());
    const loadedLabels = labelsOf(loaded.container);
    loaded.unmount();

    const { container } = render(
      <ThemeProvider theme={theme}>
        <MarketplacesMobileCardSkeleton index={0} />
      </ThemeProvider>,
    );
    expect(labelsOf(container)).toEqual(loadedLabels);
    expect(loadedLabels).toHaveLength(4);
  });

  it('puts bars only where values go', () => {
    render(
      <ThemeProvider theme={theme}>
        <MarketplacesMobileCardSkeleton index={0} />
      </ThemeProvider>,
    );
    expect(screen.getAllByTestId('skeleton')).toHaveLength(6);
  });
});
