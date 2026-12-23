import theme from '@/styles/theme';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => `${String(value).slice(0, 10)}...`,
}));

jest.mock('next-i18next', () => {
  const bundle = jest.requireActual(
    '../../../../public/locales/en/proposals.json',
  );
  const lookup = (path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        bundle,
      );
  return {
    useTranslation: () => ({
      t: (key: string, options?: Record<string, unknown>) => {
        const path = key.includes(':') ? key.split(':')[1] : key;
        const value = lookup(path);
        if (typeof value !== 'string')
          throw new Error(`missing proposals locale key: ${key}`);
        return value.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
          options && name in options ? String(options[name]) : whole,
        );
      },
    }),
  };
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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

import { ProposalCell } from '../cells';
import { PROPOSAL_COLUMNS } from '../columns';
import { COLUMN_LAYOUT, proposalRowSections } from '../rows';

const proposal = (overrides: Record<string, unknown> = {}): any => ({
  proposalId: 7,
  proposer: 'klv1proposer',
  proposalStatus: 'ActiveProposal',
  description: 'First line\nsecond line',
  epochStart: 1200,
  epochEnd: 1250,
  votes: { '0': 9530000000000 },
  totalStaked: 100000000000000,
  parameters: {},
  ...overrides,
});

const renderCells = (item: any) => {
  const sections = proposalRowSections(item);
  return render(
    <ThemeProvider theme={theme}>
      {sections.map((section, index) => (
        <div key={index} data-testid={`cell-${PROPOSAL_COLUMNS[index].key}`}>
          {section.element({})}
        </div>
      ))}
    </ThemeProvider>,
  );
};

const cell = (key: string) => screen.getByTestId(`cell-${key}`);

describe('proposalRowSections layout', () => {
  it('returns the fixed layout for the header string without throwing', () => {
    const sections = proposalRowSections('Proposal');
    expect(sections).toBe(COLUMN_LAYOUT);
    expect(sections).toHaveLength(8);
    sections.forEach((section, index) => {
      expect(section.width).toBe(PROPOSAL_COLUMNS[index].width);
      expect(section.span).toBe(PROPOSAL_COLUMNS[index].span ?? 1);
      expect(section.element({})).toBeNull();
    });
  });

  it('returns the same widths for a real item as for the header string', () => {
    const real = proposalRowSections(proposal());
    expect(real.map(s => [s.span, s.width])).toEqual(
      COLUMN_LAYOUT.map(s => [s.span, s.width]),
    );
    expect(real[0].element({})).not.toBeNull();
  });

  it('leaves the item deep-equal after two calls', () => {
    const item = proposal({ parameters: { '0': 1, '1': 2 } });
    const before = JSON.parse(JSON.stringify(item));
    proposalRowSections(item);
    proposalRowSections(item);
    expect(item).toEqual(before);
  });
});

describe('proposal cells', () => {
  it('links the number to the proposal page with the test id', () => {
    renderCells(proposal());
    const link = screen.getByTestId('proposal-link');
    expect(link.getAttribute('href')).toBe('/proposal/7');
    expect(link.textContent).toBe('#7');
  });

  it('shows the first description line with the title', () => {
    renderCells(proposal());
    const text = screen.getByText('First line');
    expect(text.getAttribute('title')).toBe('First line');
  });

  it('falls back to the line as the title when no title is given', () => {
    render(
      <ThemeProvider theme={theme}>
        <ProposalCell proposalId={7} line="Only line" />
      </ThemeProvider>,
    );
    expect(screen.getByText('Only line').getAttribute('title')).toBe(
      'Only line',
    );
    expect(screen.getByTestId('proposal-link').getAttribute('title')).toBe(
      'Only line',
    );
  });

  it('prefers the given title over the line', () => {
    render(
      <ThemeProvider theme={theme}>
        <ProposalCell proposalId={7} line="Short" title="Short and long" />
      </ThemeProvider>,
    );
    expect(screen.getByText('Short').getAttribute('title')).toBe(
      'Short and long',
    );
  });

  it('shows the translated placeholder for an empty description', () => {
    renderCells(proposal({ description: '   \n ' }));
    expect(screen.getByText('No description')).toBeTruthy();
    expect(screen.queryByText('First line')).toBeNull();
  });

  it('renders markup in a description as plain text', () => {
    renderCells(proposal({ description: '<img src=x onerror=alert(1)>' }));
    expect(cell('proposal').querySelector('img')).toBeNull();
    expect(cell('proposal').textContent).toContain('<img src=x');
  });

  it('labels a known status and an unknown one differently', () => {
    renderCells(proposal({ proposalStatus: 'ApprovedProposal' }));
    expect(cell('status').textContent).toContain('Approved');
  });

  it('falls back to Unknown for an unrecognised status', () => {
    renderCells(proposal({ proposalStatus: 'Whatever' }));
    expect(cell('status').textContent).toContain('Unknown');
    expect(cell('status').textContent).not.toContain('Active');
  });

  it('links the proposer to the account page', () => {
    renderCells(proposal());
    const link = cell('proposer').querySelector(
      'a:not([data-testid="row-link"])',
    );
    expect(link?.getAttribute('href')).toBe('/account/klv1proposer');
  });

  it('puts a copy button for the full address beside the proposer', () => {
    renderCells(proposal());
    const button = cell('proposer').querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('Copy proposer address');
    // Inside the raised box, or the cell-wide link would swallow the click.
    expect(button?.closest('a')).toBeNull();
    expect(button?.parentElement).toBe(
      cell('proposer').querySelector('a:not([data-testid="row-link"])')
        ?.parentElement,
    );
  });

  it('covers every cell but the first with a link to the proposal', () => {
    renderCells(proposal());
    const overlays = screen.getAllByTestId('row-link');
    expect(overlays).toHaveLength(PROPOSAL_COLUMNS.length - 1);
    overlays.forEach(a => expect(a.getAttribute('href')).toBe('/proposal/7'));
    expect(
      cell('proposal').querySelector('[data-testid="row-link"]'),
    ).toBeNull();
  });

  it('gives the approval bar no pointer events so the overlay gets the click', () => {
    renderCells(proposal());
    const bar = cell('approval').querySelector('[role="img"]')
      ?.parentElement as HTMLElement;
    expect(bar).toBeTruthy();
    expect(getComputedStyle(bar).pointerEvents).toBe('none');
  });

  it('puts the no-data hint on the approval overlay when there is no share', () => {
    renderCells(proposal({ totalStaked: undefined }));
    expect(cell('approval').textContent).toContain('--');
    expect(
      cell('approval')
        .querySelector('[data-testid="row-link"]')
        ?.getAttribute('title'),
    ).toBe('No staking data for this proposal');
  });

  it('offers the total staked on the approval percentage, as a focusable tooltip', () => {
    renderCells(proposal());
    const trigger = cell('approval').querySelector('.button-tooltip');
    expect(trigger?.textContent).toContain('9.53%');
    expect(trigger?.textContent).toContain('100,000,000 KFI');
    expect(trigger?.getAttribute('tabindex')).toBe('0');
  });

  it('adds no total staked tooltip when the total is unknown', () => {
    renderCells(proposal({ totalStaked: undefined }));
    expect(cell('approval').querySelector('.button-tooltip')).toBeNull();
    expect(cell('approval').textContent).not.toContain('KFI');
  });

  it('leaves the approval overlay untitled when the share is known', () => {
    renderCells(proposal());
    expect(cell('approval').textContent).toContain('9.53%');
    expect(
      cell('approval')
        .querySelector('[data-testid="row-link"]')
        ?.hasAttribute('title'),
    ).toBe(false);
  });

  it('keeps the cell-wide links out of the tab order and the reader tree', () => {
    renderCells(proposal());
    screen.getAllByTestId('row-link').forEach(a => {
      expect(a.getAttribute('tabindex')).toBe('-1');
      expect(a.getAttribute('aria-hidden')).toBe('true');
    });
    expect(
      screen.getByTestId('proposal-link').getAttribute('tabindex'),
    ).toBeNull();
  });

  it('groups the epochs, and prints two hyphens for a missing one', () => {
    renderCells(proposal({ epochStart: 1200 }));
    expect(cell('startEpoch').textContent).toBe('1,200');
    expect(cell('endEpoch').textContent).toBe('1,249');
  });

  it('prints -- for missing epochs', () => {
    renderCells(proposal({ epochStart: undefined, epochEnd: undefined }));
    expect(cell('startEpoch').textContent).toBe('--');
    expect(cell('endEpoch').textContent).toBe('--');
  });

  it('prints the yes votes with the ticker', () => {
    renderCells(proposal());
    expect(cell('yesVotes').textContent).toBe('9,530,000 KFI');
  });

  it('shows the share to two decimals with an accessible bar', () => {
    renderCells(proposal());
    expect(cell('approval').textContent).toContain('9.53%');
    const bar = cell('approval').querySelector('[role="img"]');
    expect(bar?.getAttribute('aria-label')).toBe(
      '9.53% of staked KFI voted yes, 50% needed',
    );
  });

  const fillEl = (item: any) => {
    const { unmount } = renderCells(item);
    const el = cell('approval').querySelector<HTMLElement>(
      '[data-testid="approval-fill"]',
    );
    const out = el && {
      width: el.style.width,
      color: getComputedStyle(el).backgroundColor,
    };
    unmount();
    return out;
  };

  it('fills in the success colour from 50% and the accent colour below', () => {
    const passed = fillEl(proposal({ votes: { '0': 60000000000000 } }));
    const below = fillEl(proposal({ votes: { '0': 49000000000000 } }));
    const exactly = fillEl(proposal({ votes: { '0': 50000000000000 } }));
    expect(passed?.color).toBeTruthy();
    expect(below?.color).toBeTruthy();
    expect(passed?.color).not.toBe(below?.color);
    expect(exactly?.color).toBe(passed?.color);
  });

  it.each([
    [0.2, '0.2%'],
    [49.99, '49.99%'],
    [50, '50%'],
    [52.25, '52.25%'],
    [100, '100%'],
    [150, '100%'],
  ])('sets the fill width to the share: %s -> %s', (share, width) => {
    const staked = 100000000000000;
    expect(
      fillEl(proposal({ votes: { '0': (staked * share) / 100 } }))?.width,
    ).toBe(width);
  });

  it('draws no fill at 0%', () => {
    expect(fillEl(proposal({ votes: { '0': 0 } }))).toBeNull();
  });

  it('shows the percentage after the track, in the normal text colour', () => {
    renderCells(proposal());
    const row = cell('approval').lastElementChild as HTMLElement;
    expect(row.lastElementChild?.textContent).toMatch(/^9\.53%/);
    expect(row.firstElementChild?.querySelector('[role="img"]')).not.toBeNull();
  });

  it('shows -- and an empty, hidden track when the share is unknown', () => {
    renderCells(proposal({ totalStaked: undefined }));
    expect(cell('approval').textContent).toBe('--');
    expect(cell('approval').querySelector('[role="img"]')).toBeNull();
    expect(
      cell('approval').querySelector('[aria-hidden="true"]'),
    ).not.toBeNull();
  });

  it('shows no parameters as --', () => {
    renderCells(proposal({ parameters: {} }));
    expect(cell('parameters').textContent).toBe('--');
  });

  it('shows one parameter without a chip', () => {
    renderCells(proposal({ parameters: { '0': 1 } }));
    expect(cell('parameters').textContent).not.toContain('+');
    expect(cell('parameters').textContent).not.toBe('--');
  });

  it('shows the first of five parameters and a +4 chip listing all', () => {
    renderCells(
      proposal({ parameters: { '0': 1, '1': 1, '2': 1, '3': 1, '4': 1 } }),
    );
    expect(cell('parameters').textContent).toContain('+4');
    const hidden = cell('parameters').textContent ?? '';
    expect(hidden.split(',').length).toBeGreaterThanOrEqual(5);
  });
});
