import theme from '@/styles/theme';
import { IParsedITO } from '@/types';
import { IWhitelistInfo } from '@/types/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import styled, { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockWallet = '';
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: mockWallet }),
}));

// RTL here still calls the legacy ReactDOM.render, which React 19 removed.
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

import {
  assetHref,
  AvailabilityBadge,
  formatPrice,
  ItoAction,
  nowInSeconds,
  useAssetTypeLabel,
} from '../cells';

const ito = (over: Partial<IParsedITO> = {}): IParsedITO => ({
  assetId: 'TST-AB12',
  isActive: true,
  maxAmount: 1000,
  mintedAmount: 250,
  receiverAddress: 'klv1testreceiver',
  packData: [{ key: 'KLV', precision: 6, packs: [{ amount: 1, price: 2 }] }],
  isWhitelistActive: false,
  whitelistInfo: undefined as unknown as IWhitelistInfo[],
  whitelistStartTime: 0,
  whitelistEndTime: 0,
  name: 'Test Token',
  logo: '',
  verified: false,
  ticker: 'TST',
  assetType: 'Fungible',
  precision: 6,
  assetLogo: '',
  royalties: { fixed: 0, percentage: 0 },
  ...over,
});

const WALLET = 'klv1testwalletaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'klv1testwalletbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const listed = (...addresses: string[]): IWhitelistInfo[] =>
  addresses.map(address => ({ address, limit: 10 }));

const renderAction = (item: IParsedITO, onParticipate = jest.fn()) => {
  render(
    <ThemeProvider theme={theme}>
      <ItoAction ito={item} onParticipate={onParticipate} />
    </ThemeProvider>,
  );
  return onParticipate;
};

beforeEach(() => {
  mockWallet = '';
});

describe('assetHref and formatPrice', () => {
  it('links an asset page tagged as coming from the ITO list', () => {
    expect(assetHref('TST-AB12')).toBe('/asset/TST-AB12?reference=ito');
  });

  it.each([
    [{ amount: 2, currency: 'KLV' }, '2 KLV'],
    [{ amount: 0.001, currency: 'KLV' }, '0.001 KLV'],
    [{ amount: 1.5, currency: 'USDX-9ZZZ' }, '1.5 USDX'],
    [{ amount: 1500, currency: 'KFI' }, '1.5 K KFI'],
    [{ amount: 2_500_000, currency: 'KLV' }, '2.5 M KLV'],
    [
      { amount: 150 / 1e8, currency: 'USDX-9ZZZ', precision: 8 },
      '0.0000015 USDX',
    ],
    [{ amount: 4e-9, currency: 'KLV', precision: 8 }, '<0.00000001 KLV'],
    [{ amount: 4e-7, currency: 'KLV' }, '<0.000001 KLV'],
    [{ amount: 1.5, currency: 'KLV', precision: 2.5 }, '1.5 KLV'],
  ])('writes %j as "%s"', (price, expected) => {
    expect(formatPrice(price)).toBe(expected);
  });

  it('reads the clock in whole seconds, not milliseconds', () => {
    const before = Math.floor(Date.now() / 1000);
    const value = nowInSeconds();
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(before);
    expect(value).toBeLessThan(before + 5);
  });
});

describe('AvailabilityBadge', () => {
  it.each([
    ['public', 'Public', 'Anyone can buy from this offering.'],
    [
      'whitelist',
      'Whitelist only',
      'Only wallets on the whitelist can buy right now.',
    ],
    ['soldOut', 'Sold out', 'The full offered amount has been sold.'],
    ['notOnSale', 'Not on sale', 'This offering has no packs to buy.'],
    ['ended', 'Ended', 'This offering has closed.'],
    ['upcoming', 'Not open yet', 'This offering has not started yet.'],
  ] as const)('labels %s and explains it', (availability, label, hint) => {
    render(
      <ThemeProvider theme={theme}>
        <AvailabilityBadge availability={availability} />
      </ThemeProvider>,
    );
    const badge = screen.getByTestId('ito-availability');
    expect(badge.textContent).toBe(label);
    expect(badge.getAttribute('data-availability')).toBe(availability);
    expect(badge.parentElement?.textContent).toBe(`${label}, ${hint}`);
  });
});

describe('AvailabilityBadge in a shared cell', () => {
  // The shared cell rule pins every span to weight 400, below the pill's 700.
  it('puts its label in an element that rule does not match', () => {
    const Cell = styled.div`
      span {
        font-weight: 400;
      }
    `;
    render(
      <ThemeProvider theme={theme}>
        <Cell>
          <AvailabilityBadge availability="public" />
        </Cell>
      </ThemeProvider>,
    );
    const label = screen.getByTestId('ito-availability');
    expect(label.tagName).toBe('B');
    expect(getComputedStyle(label).fontWeight).not.toBe('400');
  });

  it('is matched by that rule when the label is a span, which is what the check detects', () => {
    const Cell = styled.div`
      span {
        font-weight: 400;
      }
    `;
    render(
      <Cell>
        <span data-testid="plain">x</span>
      </Cell>,
    );
    expect(getComputedStyle(screen.getByTestId('plain')).fontWeight).toBe(
      '400',
    );
  });
});

describe('nowInSeconds', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is the clock in whole seconds, not milliseconds', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_999);
    expect(nowInSeconds()).toBe(1_800_000_000);
  });

  it('rounds down, so a window that ends at a second is closed from it', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_800_000_001_000);
    expect(nowInSeconds()).toBe(1_800_000_001);
  });
});

describe('useAssetTypeLabel', () => {
  const Probe: React.FC<{ type: string }> = ({ type }) => {
    const label = useAssetTypeLabel();
    return <span data-testid="label">{label(type)}</span>;
  };

  it.each([
    ['Fungible', 'Fungible'],
    ['NonFungible', 'NFT'],
    ['SemiFungible', 'SFT'],
  ])('shortens %s to %s', (type, expected) => {
    render(<Probe type={type} />);
    expect(screen.getByTestId('label').textContent).toBe(expected);
  });

  it('shows a type it does not know as the chain wrote it', () => {
    render(<Probe type="Bespoke" />);
    expect(screen.getByTestId('label').textContent).toBe('Bespoke');
  });
});

describe('ItoAction', () => {
  it('offers Participate on a public offering and reports the click with the ITO', () => {
    const item = ito();
    const onParticipate = renderAction(item);

    const button = screen.getByTestId('ito-participate');
    expect(button.textContent).toBe('Participate');
    expect(screen.queryByTestId('ito-view-asset')).toBeNull();
    fireEvent.click(button);
    expect(onParticipate).toHaveBeenCalledTimes(1);
    expect(onParticipate).toHaveBeenCalledWith(item);
  });

  it('offers Participate on a whitelist offering when the wallet is listed', () => {
    mockWallet = WALLET;
    renderAction(
      ito({ isWhitelistActive: true, whitelistInfo: listed(OTHER, WALLET) }),
    );
    expect(screen.getByTestId('ito-participate').textContent).toBe(
      'Participate',
    );
  });

  it('sends a wallet that is not listed to the asset page instead', () => {
    mockWallet = WALLET;
    renderAction(
      ito({ isWhitelistActive: true, whitelistInfo: listed(OTHER) }),
    );
    const link = screen.getByTestId('ito-view-asset');
    expect(link.textContent).toBe('View Asset');
    expect(link.getAttribute('href')).toBe('/asset/TST-AB12?reference=ito');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });

  it('sends a visitor without a connected wallet to the asset page on a whitelist offering', () => {
    renderAction(
      ito({ isWhitelistActive: true, whitelistInfo: listed(OTHER) }),
    );
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });

  it('does not admit a disconnected wallet through an empty address in the list', () => {
    renderAction(ito({ isWhitelistActive: true, whitelistInfo: listed('') }));
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });

  it('sends a visitor to the asset page when the whitelist is in force with an empty list', () => {
    mockWallet = WALLET;
    renderAction(ito({ isWhitelistActive: true, whitelistInfo: [] }));
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });

  it('sends a visitor without a wallet to the asset page when the whitelist is in force with no list at all', () => {
    renderAction(ito({ isWhitelistActive: true }));
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });

  it('lets a wallet that is not on a leftover list participate in a public offering', () => {
    mockWallet = WALLET;
    renderAction(
      ito({ isWhitelistActive: false, whitelistInfo: listed(OTHER) }),
    );
    expect(screen.getByTestId('ito-participate').textContent).toBe(
      'Participate',
    );
    expect(screen.queryByTestId('ito-view-asset')).toBeNull();
  });

  it('lets a wallet that is not on the list participate once the whitelist window has ended', () => {
    mockWallet = WALLET;
    renderAction(
      ito({
        isWhitelistActive: true,
        whitelistEndTime: 1,
        whitelistInfo: listed(OTHER),
      }),
    );
    expect(screen.getByTestId('ito-participate').textContent).toBe(
      'Participate',
    );
  });

  it('offers no Participate before the offering has started', () => {
    mockWallet = WALLET;
    const open = ito();
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <ItoAction ito={open} onParticipate={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('ito-participate')).toBeTruthy();
    unmount();
    renderAction(ito({ startTime: nowInSeconds() + 3600 }));
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });

  it.each([
    ['ended by its owner', { isActive: false }],
    ['past its end time', { endTime: 1 }],
    ['sold out', { maxAmount: 1000, mintedAmount: 1000 }],
    ['without packs', { packData: [] }],
  ])(
    'only links to the asset when it is %s, even for a listed wallet',
    (_label, over) => {
      mockWallet = WALLET;
      renderAction(ito({ ...over, whitelistInfo: listed(WALLET) }));
      expect(screen.getByTestId('ito-view-asset').textContent).toBe(
        'View Asset',
      );
      expect(screen.queryByTestId('ito-participate')).toBeNull();
    },
  );
});
