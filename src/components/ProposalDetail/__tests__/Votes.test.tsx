import theme from '@/styles/theme';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import Votes from '../Votes';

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

const STAKED = '1000000000000'; // 1,000,000 KFI at precision 6

const proposal = (
  yes: string,
  no: string,
  staked: string | null = STAKED,
): Record<string, any> => ({
  proposalId: 1,
  votes: { '0': yes, '1': no },
  totalStakedString: staked,
});

const renderVotes = (
  props: React.ComponentProps<typeof Votes>,
): ReturnType<typeof render> =>
  render(
    <ThemeProvider theme={theme}>
      <Votes {...props} />
    </ThemeProvider>,
  );

describe('Votes with data', () => {
  it('sizes the yes and no segments from their shares', () => {
    renderVotes({
      loading: false,
      proposal: proposal('250000000000', '100000000000'),
    });
    expect(screen.getByTestId('vote-bar-yes')).toHaveStyle('width: 25%');
    expect(screen.getByTestId('vote-bar-no')).toHaveStyle('width: 10%');
    expect(screen.getByText('25.00%')).toBeInTheDocument();
    expect(screen.getByText('10.00%')).toBeInTheDocument();
    expect(screen.getByText('Pass threshold')).toBeInTheDocument();
  });

  it('names the bar for assistive technology', () => {
    renderVotes({
      loading: false,
      proposal: proposal('250000000000', '100000000000'),
    });
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      'Yes 25.00%, no 10.00%, pass threshold 50%',
    );
  });

  it('says how much is still needed below the threshold', () => {
    renderVotes({
      loading: false,
      status: 'ActiveProposal',
      proposal: proposal('250000000000', '0'),
    });
    expect(
      screen.getByText('250,000.000000 KFI more needed'),
    ).toBeInTheDocument();
    expect(screen.queryByText('threshold reached')).toBeNull();
  });

  it.each([
    ['at half of the stake', '500000000000'],
    ['above half of the stake', '600000000000'],
  ])('says the threshold is reached %s', (_label, yes) => {
    renderVotes({
      loading: false,
      status: 'ActiveProposal',
      proposal: proposal(yes, '0'),
    });
    expect(screen.getByText('threshold reached')).toBeInTheDocument();
    expect(screen.queryByText(/more needed/)).toBeNull();
  });

  it('shows the total voted against the stake', () => {
    renderVotes({
      loading: false,
      proposal: proposal('250000000000', '100000000000'),
    });
    expect(screen.getByText('350,000.000000 KFI')).toBeInTheDocument();
    expect(
      screen.getByText('35.00% of 1,000,000 KFI staked'),
    ).toBeInTheDocument();
  });
});

describe('Votes on a proposal that is not open', () => {
  const toPassTile = () => screen.getByText('To pass').parentElement!;

  const CLOSED = [
    ['denied', 'DeniedProposal'],
    ['approved', 'ApprovedProposal'],
    ['unknown', 'SomethingNew'],
    ['missing', undefined],
  ] as const;

  it.each(
    CLOSED.flatMap(([label, status]) => [
      [label, 'below', status, '250000000000'] as const,
      [label, 'at', status, '500000000000'] as const,
    ]),
  )(
    'keeps the To pass tile with -- for a %s proposal %s half',
    (_label, _side, status, yes) => {
      renderVotes({ loading: false, status, proposal: proposal(yes, '0') });
      expect(within(toPassTile()).getByText('50%')).toBeInTheDocument();
      expect(toPassTile().lastElementChild?.textContent).toBe('--');
      expect(screen.queryByText(/more needed/)).toBeNull();
      expect(screen.queryByText('threshold reached')).toBeNull();
    },
  );

  it('still fills the sub line of the tile on an open proposal', () => {
    renderVotes({
      loading: false,
      status: 'ActiveProposal',
      proposal: proposal('250000000000', '0'),
    });
    expect(within(toPassTile()).getByText('50%')).toBeInTheDocument();
    expect(toPassTile().lastElementChild?.textContent).toBe(
      '250,000.000000 KFI more needed',
    );
  });
});

describe('Votes without a stake figure', () => {
  it('shows -- and an empty track, never nothing', () => {
    renderVotes({
      loading: false,
      proposal: proposal('250000000000', '0', null),
    });
    expect(screen.getByTestId('vote-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('vote-bar-yes')).toBeNull();
    expect(screen.queryByTestId('vote-bar-no')).toBeNull();
    expect(screen.getAllByText('--').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('No staking data')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      'No vote data, pass threshold 50%',
    );
  });
});

describe('Votes loading', () => {
  it('keeps the four tiles and the bar, with skeleton values', () => {
    renderVotes({ loading: true });
    expect(screen.getByText('Total voted')).toBeInTheDocument();
    expect(screen.getByText('To pass')).toBeInTheDocument();
    expect(screen.queryByText(/To pass 50/)).toBeNull();
    expect(screen.getByTestId('vote-bar')).toBeInTheDocument();
    expect(screen.getAllByTestId('skeleton')).toHaveLength(8);
  });

  it.each(['ActiveProposal', 'DeniedProposal', undefined])(
    'keeps the same skeleton shape for status %s',
    status => {
      renderVotes({ loading: true, status });
      const tile = screen.getByText('To pass').parentElement!;
      expect(within(tile).getAllByTestId('skeleton')).toHaveLength(2);
      expect(screen.getAllByTestId('skeleton')).toHaveLength(8);
      expect(screen.queryByText('--')).toBeNull();
    },
  );

  it('shows no skeleton once the proposal is there', () => {
    renderVotes({ loading: false, proposal: proposal('0', '0') });
    expect(screen.getByText('Total voted')).toBeInTheDocument();
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
  });

  it('renders children after the bar', () => {
    renderVotes({ loading: false, proposal: proposal('0', '0') });
    expect(screen.queryByText('slot')).toBeNull();
    renderVotes({
      loading: false,
      proposal: proposal('0', '0'),
      children: <p>slot</p>,
    });
    expect(screen.getByText('slot')).toBeInTheDocument();
  });
});
