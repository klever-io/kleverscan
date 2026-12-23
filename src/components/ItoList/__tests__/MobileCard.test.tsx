import theme from '@/styles/theme';
import { IParsedITO } from '@/types';
import { IWhitelistInfo } from '@/types/contracts';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
}));

// The shared mock does not fill in {{placeholders}}; the price line needs them.
jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      String(options?.defaultValue ?? key).replace(
        /\{\{(\w+)\}\}/g,
        (whole, name) =>
          name in (options ?? {}) ? String(options?.[name]) : whole,
      ),
  }),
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

import ItoMobileCard from '../MobileCard';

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

const onParticipate = jest.fn();

const drawCard = (item: IParsedITO, index = 0) =>
  render(
    <ThemeProvider theme={theme}>
      <ItoMobileCard item={item} index={index} onParticipate={onParticipate} />
    </ThemeProvider>,
  );

const priced = (...entries: [string, number][]) =>
  entries.map(([key, price]) => ({
    key,
    precision: 6,
    packs: [{ amount: 1, price }],
  }));

beforeEach(() => onParticipate.mockClear());

describe('ItoMobileCard', () => {
  it('shows the asset, its availability, the sold share and the price line', () => {
    drawCard(ito({ maxAmount: 1000, mintedAmount: 250 }), 4);

    expect(screen.getByTestId('table-row-4')).toBeTruthy();
    const link = screen.getByTestId('ito-asset-link');
    expect(link.getAttribute('href')).toBe('/asset/TST-AB12?reference=ito');
    expect(link.textContent).toContain('Test Token');
    expect(link.textContent).toContain('TST-AB12');
    expect(
      screen.getByTestId('ito-availability').getAttribute('data-availability'),
    ).toBe('public');
    expect(screen.getByTestId('ito-sold').textContent).toBe('25%');
    expect(screen.getByTestId('table-row-4').textContent).toContain(
      '250 / 1 K TST',
    );
    expect(screen.getByTestId('ito-price').textContent).toBe(
      'Fungible · from 2 KLV',
    );
  });

  it('names the type as NFT or SFT and counts the other currencies', () => {
    drawCard(
      ito({
        assetType: 'NonFungible',
        packData: priced(['USDX-9ZZZ', 5], ['KLV', 2], ['KFI', 3]),
      }),
    );
    expect(screen.getByTestId('ito-price').textContent).toBe(
      'NFT · from 2 KLV +2',
    );
  });

  it('says no price is set for an offering without packs', () => {
    drawCard(ito({ packData: [] }));
    expect(screen.getByTestId('ito-price').textContent).toBe(
      'Fungible · no price set',
    );
  });

  it('draws the bar with a fill for a sold share and holds the line without one', () => {
    const { container } = drawCard(ito({ maxAmount: 1000, mintedAmount: 500 }));
    expect(
      (container.querySelector('[style*="width"]') as HTMLElement).style.width,
    ).toBe('50%');
    expect(container.querySelector('[style*="visibility"]')).toBeNull();
  });

  it('reads a missing minted amount as nothing sold', () => {
    drawCard(ito({ maxAmount: 1000, mintedAmount: undefined }));
    expect(screen.getByTestId('ito-sold').textContent).toBe('0%');
    expect(screen.getByTestId('table-row-0').textContent).toContain(
      '0 / 1 K TST',
    );
  });

  it('draws no fill when nothing is sold', () => {
    const { container } = drawCard(ito({ maxAmount: 1000, mintedAmount: 0 }));
    expect(screen.getByTestId('ito-sold').textContent).toBe('0%');
    expect(container.querySelector('[style*="width"]')).toBeNull();
  });

  it('shows the minted amount and "no maximum" over a hidden track for an uncapped offering', () => {
    const { container } = drawCard(ito({ maxAmount: 0, mintedAmount: 250 }));
    expect(screen.getByTestId('ito-sold').textContent).toBe('250 TST');
    expect(screen.getByTestId('table-row-0').textContent).toContain(
      'no maximum',
    );
    expect(
      container.querySelector('[style*="visibility: hidden"]'),
    ).not.toBeNull();
    expect(container.querySelector('[style*="width"]')).toBeNull();
  });

  it('offers Participate on a buyable offering and View Asset on an ended one', () => {
    const item = ito();
    const first = drawCard(item);
    screen.getByTestId('ito-participate').click();
    expect(onParticipate).toHaveBeenCalledWith(item);
    first.unmount();

    drawCard(ito({ isActive: false, whitelistInfo: [] as IWhitelistInfo[] }));
    expect(
      screen.getByTestId('ito-availability').getAttribute('data-availability'),
    ).toBe('ended');
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });
});
