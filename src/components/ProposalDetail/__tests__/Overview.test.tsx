import theme from '@/styles/theme';
import darkTheme from '@/styles/theme/dark';
import { mix } from 'polished';
import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import Overview, { IOverviewProps } from '../Overview';

jest.mock('@/components/ExplorerLink', () => ({
  __esModule: true,
  default: ({ type, value }: { type: string; value: string }) =>
    jest
      .requireActual('react')
      .createElement(
        'a',
        { href: `/${type}/${value}`, title: value, 'data-explorer': type },
        value,
      ),
}));

jest.mock('@/components/FittedText/useMiddleFit', () => ({
  useMiddleFit: (value: string) => ({ ref: { current: null }, shown: value }),
}));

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

jest.mock('next-i18next', () => {
  const bundle = require('../../../../public/locales/en/proposals.json');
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
        const value = lookup(key.includes(':') ? key.split(':')[1] : key);
        if (typeof value !== 'string') {
          throw new Error(`missing proposals locale key: ${key}`);
        }
        return value.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
          options && name in options ? String(options[name]) : whole,
        );
      },
    }),
  };
});

const proposer = 'klv1proposeraddress000000000000000000000000000000000000';
const txHash =
  'aa11bb22cc33dd44ee55ff66aa11bb22cc33dd44ee55ff66aa11bb22cc33dd44';

const base = (over: Record<string, unknown> = {}): Record<string, any> => ({
  proposalId: 1234,
  proposalStatus: 'ActiveProposal',
  proposer,
  txHash,
  epochStart: 4300,
  epochEnd: 4311,
  description: 'Short text',
  parameters: {},
  ...over,
});

const renderOverview = (props: Partial<IOverviewProps> = {}) =>
  render(
    <ThemeProvider theme={theme}>
      <Overview
        loading={false}
        proposal={base()}
        overview={{ epochNumber: 4310 }}
        {...props}
      />
    </ThemeProvider>,
  );

const LABELS = [
  'Proposal',
  'Status',
  'Proposer',
  'Hash',
  'Created epoch',
  'Ending epoch',
  'Current epoch',
  'Parameters',
  'Description',
];

describe('Overview rows', () => {
  it('shows every row with grouped numbers', () => {
    renderOverview();
    LABELS.forEach(label =>
      expect(screen.getByText(label)).toBeInTheDocument(),
    );
    expect(screen.getByText('#1,234')).toBeInTheDocument();
    expect(screen.getByText('4,300')).toBeInTheDocument();
    expect(screen.getAllByText('4,310')).toHaveLength(2);
  });

  it('links the proposer to the account and the hash to the transaction', () => {
    renderOverview();
    expect(screen.getByTitle(proposer)).toHaveAttribute(
      'href',
      `/account/${proposer}`,
    );
    expect(screen.getByTitle(txHash)).toHaveAttribute(
      'href',
      `/transaction/${txHash}`,
    );
    expect(screen.getByTitle(proposer)).toHaveAttribute(
      'data-explorer',
      'account',
    );
    expect(screen.getByTitle(txHash)).toHaveAttribute(
      'data-explorer',
      'transaction',
    );
  });

  it('shows -- when the proposer and hash are absent', () => {
    renderOverview({ proposal: base({ proposer: undefined, txHash: '' }) });
    expect(screen.getByText('Proposer')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy address' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy hash' })).toBeNull();
    expect(screen.getAllByText('--')).toHaveLength(2);
  });
});

describe('Overview fields of the wrong type', () => {
  it('treats a non-string hash as absent, not as a link', () => {
    renderOverview({ proposal: base({ txHash: 12345 }) });
    expect(screen.queryByText('12345')).toBeNull();
    expect(document.querySelector('[data-explorer="transaction"]')).toBeNull();
    expect(screen.getAllByText('--')).toHaveLength(1);
  });

  it('treats a non-string description as no description', () => {
    renderOverview({ proposal: base({ description: 42 }) });
    expect(screen.getByText('No description')).toBeInTheDocument();
    expect(screen.queryByText('42')).toBeNull();
  });

  it('shows -- for a proposal number that is not a finite number', () => {
    renderOverview({ proposal: base({ proposalId: 'abc' }) });
    expect(screen.queryByText(/^#/)).toBeNull();
    expect(screen.queryByText('#NaN')).toBeNull();
    expect(screen.getAllByText('--')).toHaveLength(1);
  });
});

describe('Overview status', () => {
  it.each([
    ['ActiveProposal', 'Active'],
    ['ApprovedProposal', 'Approved'],
    ['DeniedProposal', 'Denied'],
    ['SomethingElse', 'Unknown'],
    [undefined, 'Unknown'],
  ])('maps %s to %s', (status, label) => {
    renderOverview({ proposal: base({ proposalStatus: status }) });
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('never prints the raw API status name', () => {
    renderOverview({ proposal: base({ proposalStatus: 'ApprovedProposal' }) });
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.queryByText('ApprovedProposal')).toBeNull();
    expect(screen.queryByText('Effective')).toBeNull();
  });
});

describe('Overview ending epoch note', () => {
  it('notes an active proposal that ends in the current epoch', () => {
    renderOverview({ proposal: base({ epochEnd: 4311 }) });
    expect(screen.getByText('ends this epoch')).toBeInTheDocument();
  });

  it('does not note it once the proposal is no longer active', () => {
    renderOverview({
      proposal: base({ epochEnd: 4311, proposalStatus: 'ApprovedProposal' }),
    });
    expect(screen.getByText('Ending epoch')).toBeInTheDocument();
    expect(screen.queryByText('ends this epoch')).toBeNull();
  });
});

describe('Overview description', () => {
  it('says so when there is no description', () => {
    renderOverview({ proposal: base({ description: '' }) });
    expect(screen.getByText('No description')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('has no toggle for a short description', () => {
    renderOverview();
    expect(screen.getByText('Short text')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('collapses a long description, then expands it with its line breaks', () => {
    const long = Array.from({ length: 8 }, (_, i) => `Line ${i}`).join('\n');
    renderOverview({ proposal: base({ description: long }) });
    const toggle = screen.getByRole('button', { name: 'Show more' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const text = screen.getByText(/Line 0/);
    expect(text.textContent).toBe(long);
    expect(text).toHaveStyle('white-space: pre-line');
    expect(text).toHaveStyle('max-height: 4lh');
    expect(text).toHaveStyle('overflow: hidden');

    fireEvent.click(toggle);
    const open = screen.getByRole('button', { name: 'Show less' });
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Line 0/).textContent).toBe(long);
    expect(screen.getByText(/Line 0/)).toHaveStyle('max-height: 20lh');
    expect(screen.getByText(/Line 0/)).toHaveStyle('overflow: auto');
  });

  it('renders markup in the description as text', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const { container } = renderOverview({
      proposal: base({ description: hostile }),
    });
    expect(screen.getByText(hostile)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('Overview parameters', () => {
  it('shows current and proposed side by side', () => {
    renderOverview({
      proposal: base({
        parameters: { '0': '1000000' },
        oldParameters: { '0': '2000000' },
      }),
    });
    expect(screen.getByText('Parameter')).toBeInTheDocument();
    const cells = screen.getAllByRole('cell');
    expect(cells).toHaveLength(3);
    expect(cells[1]).not.toHaveTextContent('--');
    expect(cells[2]).not.toHaveTextContent('--');
    expect(cells[1].textContent).not.toBe(cells[2].textContent);
  });

  const heads = () =>
    screen.getAllByRole('columnheader').map(node => node.textContent);
  const changed = {
    parameters: { '0': '1000000' },
    oldParameters: { '0': '2000000' },
  };

  it('heads the middle column Current for an active proposal', () => {
    renderOverview({ proposal: base(changed) });
    expect(heads()).toEqual(['Parameter', 'Current', 'Proposed']);
  });

  it('heads it Before for a closed proposal with recorded values', () => {
    renderOverview({
      proposal: base({ ...changed, proposalStatus: 'ApprovedProposal' }),
    });
    expect(heads()).toEqual(['Parameter', 'Before', 'Proposed']);
  });

  it('keeps Current for a closed proposal without recorded values', () => {
    renderOverview({
      proposal: base({
        parameters: { '0': '1000000' },
        proposalStatus: 'ApprovedProposal',
      }),
    });
    expect(heads()).toEqual(['Parameter', 'Current', 'Proposed']);
  });

  it('shows -- for a null proposed or current value', () => {
    renderOverview({ proposal: base({ parameters: { '0': '' } }) });
    const cells = screen.getAllByRole('cell');
    expect(cells).toHaveLength(3);
    expect(cells[1]).toHaveTextContent('--');
    expect(cells[2]).toHaveTextContent('--');
  });

  it.each([
    ['one parameter', { '0': '1000000' }, 1],
    ['three parameters', { '0': '1000000', '3': '5000', '7': '0' }, 3],
  ])(
    'owns the header and the cells of %s by a row each',
    (_label, parameters, count) => {
      renderOverview({ proposal: base({ parameters }) });
      const table = screen.getByRole('table');
      const rows = within(table).getAllByRole('row');
      expect(rows).toHaveLength(count + 1);
      rows.forEach(row => expect(row.parentElement).toBe(table));
      expect(within(rows[0]).getAllByRole('columnheader')).toHaveLength(3);
      expect(within(rows[0]).queryAllByRole('cell')).toHaveLength(0);
      rows.slice(1).forEach(row => {
        expect(within(row).getAllByRole('cell')).toHaveLength(3);
        expect(within(row).queryAllByRole('columnheader')).toHaveLength(0);
      });

      const owned = [
        ...screen.getAllByRole('columnheader'),
        ...screen.getAllByRole('cell'),
      ];
      expect(owned).toHaveLength(3 * (count + 1));
      owned.forEach(node => {
        expect(node.closest('[role="row"]')).not.toBeNull();
        expect(table).toContainElement(node.closest('[role="row"]'));
      });
    },
  );

  it('keeps the grid: rows take no box, cells keep their padding, body rows get the rule', () => {
    renderOverview({
      proposal: base({ parameters: { '0': '1000000', '3': '5000' } }),
    });
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(3);
    rows.forEach(row => expect(row).toHaveStyle('display: contents'));
    const [head, first, second] = rows.map(
      row => row.firstElementChild as HTMLElement,
    );
    [head, first, second].forEach(cell =>
      expect(cell).toHaveStyle('padding: 8px 12px'),
    );
    expect(head).toHaveStyle('white-space: nowrap');
    expect(getComputedStyle(head).borderTopStyle).toBe('');
    expect(getComputedStyle(first).borderTopStyle).toBe('solid');
    expect(getComputedStyle(second).borderTopStyle).toBe('solid');
  });

  it('tints the table head differently in the dark theme', () => {
    const headBackground = (appTheme: typeof theme): string => {
      const { unmount } = render(
        <ThemeProvider theme={appTheme}>
          <Overview
            loading={false}
            proposal={base({
              parameters: { '0': '1000000' },
              oldParameters: { '0': '2000000' },
            })}
            overview={{ epochNumber: 4310 }}
          />
        </ThemeProvider>,
      );
      const value = getComputedStyle(
        screen.getByText('Parameter'),
      ).backgroundColor;
      unmount();
      return value;
    };
    const toRgb = (color: string): string => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = color;
      return probe.style.backgroundColor;
    };

    expect(headBackground(darkTheme as typeof theme)).toBe(
      toRgb(mix(0.05, '#FFFFFF', darkTheme.white)),
    );
    expect(headBackground(theme)).toBe(
      toRgb(mix(0.03, theme.black, theme.white)),
    );
  });

  it('says so when nothing changes', () => {
    renderOverview();
    expect(screen.getByText('No parameter changes')).toBeInTheDocument();
    expect(screen.queryAllByRole('cell')).toHaveLength(0);
  });
});

describe('Overview loading', () => {
  it('renders the same rows as the loaded state, with skeletons', () => {
    renderOverview({ loading: true, proposal: undefined });
    LABELS.forEach(label =>
      expect(screen.getByText(label)).toBeInTheDocument(),
    );
    expect(screen.getAllByTestId('skeleton')).toHaveLength(LABELS.length);
    expect(screen.queryByText('#1,234')).toBeNull();
  });

  it('shows no skeleton once loaded', () => {
    renderOverview();
    expect(screen.getByText('#1,234')).toBeInTheDocument();
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
  });
});
