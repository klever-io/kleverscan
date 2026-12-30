import theme from '@/styles/theme';
import { IParsedITO } from '@/types';
import { IWhitelistInfo } from '@/types/contracts';
import { render, screen } from '@testing-library/react';
import { TFunction } from 'next-i18next';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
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

import { ITO_COLUMNS, ItoColumnKey } from '../columns';
import { COLUMN_LAYOUT, itoRowSections, soldCaption } from '../rows';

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

const t = ((key: string, options?: { defaultValue?: string }) =>
  options?.defaultValue ?? key) as unknown as TFunction;
const typeLabel = jest.fn((assetType: string) => `type:${assetType}`);
const onParticipate = jest.fn();

const sections = (value: IParsedITO | string) =>
  itoRowSections(value, { t, typeLabel, onParticipate });

const drawCell = (item: IParsedITO, key: ItoColumnKey) => {
  const index = ITO_COLUMNS.findIndex(column => column.key === key);
  const section = sections(item)[index];
  return render(
    <ThemeProvider theme={theme}>{section.element({} as never)}</ThemeProvider>,
  );
};

const priced = (...entries: [string, number][]) =>
  entries.map(([key, price]) => ({
    key,
    precision: 6,
    packs: [{ amount: 1, price }],
  }));

beforeEach(() => {
  typeLabel.mockClear();
  onParticipate.mockClear();
});

describe('itoRowSections', () => {
  // The shared Table reads the layout by calling the builder with the header
  // string; a builder that dereferences it takes the page down.
  it('answers the header-string probe with the bare layout', () => {
    expect(sections('Asset')).toBe(COLUMN_LAYOUT);
    expect(COLUMN_LAYOUT).toHaveLength(6);
    COLUMN_LAYOUT.forEach(section => {
      expect(section.span).toBe(1);
      expect(section.element({} as never)).toBeNull();
    });
  });

  it.each([
    ['an empty string', ''],
    ['null', null],
    ['undefined', undefined],
    ['a number', 7],
  ])('survives %s without throwing', (_label, value) => {
    expect(() => sections(value as unknown as string)).not.toThrow();
    expect(sections(value as unknown as string)).toBe(COLUMN_LAYOUT);
  });

  it('builds a fresh section per column for a real offering, not the probe layout', () => {
    const built = sections(ito());
    expect(built).not.toBe(COLUMN_LAYOUT);
    expect(built).toHaveLength(6);
    expect(built.map(section => section.span)).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe('itoRowSections cells', () => {
  it('shows the asset as a link to its page with copy and open actions', () => {
    drawCell(ito(), 'asset');
    const link = screen.getByTestId('ito-asset-link');
    expect(link.getAttribute('href')).toBe('/asset/TST-AB12?reference=ito');
    expect(link.textContent).toContain('Test Token');
    expect(link.textContent).toContain('TST-AB12');
    expect(screen.getByLabelText('Copy asset ID')).toBeTruthy();
    expect(screen.getByLabelText('Open asset').getAttribute('href')).toBe(
      '/asset/TST-AB12?reference=ito',
    );
  });

  it('writes the type through the label function it was given', () => {
    drawCell(ito({ assetType: 'NonFungible' }), 'type');
    expect(screen.getByText('type:NonFungible')).toBeTruthy();
    expect(typeLabel).toHaveBeenCalledWith('NonFungible');
  });

  it('shows the KLV price first with the count of other currencies, all in the title', () => {
    drawCell(ito({ packData: priced(['USDX-9ZZZ', 5], ['KLV', 2]) }), 'price');
    const cell = screen.getByTestId('ito-price');
    expect(cell.textContent).toBe('2 KLV+1');
    expect(cell.getAttribute('title')).toBe('5 USDX · 2 KLV');
  });

  it('shows a single currency without a count', () => {
    drawCell(ito({ packData: priced(['USDX-9ZZZ', 1.5]) }), 'price');
    const cell = screen.getByTestId('ito-price');
    expect(cell.textContent).toBe('1.5 USDX');
    expect(cell.getAttribute('title')).toBe('1.5 USDX');
  });

  it('says n/a for an offering without prices', () => {
    drawCell(ito({ packData: [] }), 'price');
    const cell = screen.getByTestId('ito-price');
    expect(cell.textContent).toBe('n/a');
    expect(cell.getAttribute('title')).toBeNull();
  });

  it('shows the sold share, its caption and a bar filled to that share', () => {
    const { container } = drawCell(
      ito({ maxAmount: 1000, mintedAmount: 250 }),
      'sold',
    );
    const cell = screen.getByTestId('ito-sold');
    expect(cell.textContent).toContain('25%');
    expect(cell.textContent).toContain('250 / 1 K TST');
    const segment = container.querySelector('[style*="width"]') as HTMLElement;
    expect(segment.style.width).toBe('25%');
  });

  it('draws no fill when nothing is sold, while the track stays', () => {
    const { container } = drawCell(
      ito({ maxAmount: 1000, mintedAmount: 0 }),
      'sold',
    );
    expect(screen.getByTestId('ito-sold').textContent).toContain('0 / 1 K TST');
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('[style*="width"]')).toBeNull();
  });

  it('reads a missing minted amount as zero sold', () => {
    drawCell(ito({ maxAmount: 1000, mintedAmount: undefined }), 'sold');
    expect(screen.getByTestId('ito-sold').textContent).toContain('0 / 1 K TST');
  });

  it('shows the minted amount and "no maximum" for an offering without a cap', () => {
    const { container } = drawCell(
      ito({ maxAmount: 0, mintedAmount: 250 }),
      'sold',
    );
    const cell = screen.getByTestId('ito-sold');
    expect(cell.textContent).toContain('250 TST');
    expect(cell.textContent).toContain('no maximum');
    expect(cell.textContent).not.toContain('%');
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('badges availability from the offering state', () => {
    drawCell(ito({ isActive: false }), 'availability');
    expect(
      screen.getByTestId('ito-availability').getAttribute('data-availability'),
    ).toBe('ended');
  });

  it('badges an open offering as public', () => {
    drawCell(ito(), 'availability');
    expect(
      screen.getByTestId('ito-availability').getAttribute('data-availability'),
    ).toBe('public');
  });

  it('puts Participate in the action cell and hands the offering to the callback', () => {
    const item = ito();
    drawCell(item, 'action');
    screen.getByTestId('ito-participate').click();
    expect(onParticipate).toHaveBeenCalledWith(item);
  });

  it('puts a View Asset link in the action cell of an ended offering', () => {
    drawCell(ito({ isActive: false }), 'action');
    expect(screen.getByTestId('ito-view-asset').textContent).toBe('View Asset');
    expect(screen.queryByTestId('ito-participate')).toBeNull();
  });
});

describe('soldCaption', () => {
  it('writes minted over maximum with the ticker', () => {
    expect(soldCaption(ito({ maxAmount: 2_000_000, mintedAmount: 500 }))).toBe(
      '500 / 2 M TST',
    );
  });

  it('reads a missing minted amount as zero', () => {
    expect(soldCaption(ito({ maxAmount: 1000, mintedAmount: undefined }))).toBe(
      '0 / 1 K TST',
    );
  });
});
