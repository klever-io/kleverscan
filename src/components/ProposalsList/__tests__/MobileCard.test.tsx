import theme from '@/styles/theme';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => `${String(value).slice(0, 8)}...`,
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

import ProposalsMobileCard from '../MobileCard';

const base: any = {
  proposalId: 12,
  proposer: 'klv1proposerxxxx',
  proposalStatus: 'ApprovedProposal',
  description: 'Raise the fee\nmore text',
  epochStart: 100,
  epochEnd: 151,
  votes: { '0': 60000000 },
  totalStaked: 100000000,
  parameters: { '0': 1, '1': 1 },
};

const draw = (item: any, index = 3) =>
  render(
    <ThemeProvider theme={theme}>
      <ProposalsMobileCard item={item} index={index} />
    </ThemeProvider>,
  );

describe('ProposalsMobileCard', () => {
  it('carries the row test ids and the link', () => {
    draw(base);
    expect(screen.getByTestId('table-row-3')).toBeTruthy();
    expect(screen.getByTestId('proposal-link').getAttribute('href')).toBe(
      '/proposal/12',
    );
  });

  it('puts the full first description line on the stretched number link', () => {
    draw({ ...base, description: 'Raise the fee\nmore text' });
    expect(screen.getByTestId('proposal-link').getAttribute('title')).toBe(
      'Raise the fee',
    );
  });

  it('gives the number link no title for an empty description', () => {
    draw({ ...base, description: '  \n ' });
    expect(screen.getByText('No description')).toBeTruthy();
    expect(screen.getByTestId('proposal-link').hasAttribute('title')).toBe(
      false,
    );
  });

  it('labels the meta grid from the column headers', () => {
    draw(base);
    const labels = [
      ...screen.getByTestId('table-row-3').querySelectorAll('dt'),
    ].map(dt => dt.textContent);
    expect(labels).toEqual(['Yes votes', 'Epochs', 'Proposer', 'Parameters']);
  });

  it('shows status, description line, share and the meta grid', () => {
    draw(base);
    const card = screen.getByTestId('table-row-3').textContent ?? '';
    expect(card).toContain('Approved');
    expect(card).toContain('Raise the fee');
    expect(card).toContain('60.00%');
    expect(card).toContain('60 KFI');
    expect(card).toContain('100 to 150');
    expect(card).toContain('klv1prop...');
  });

  it('shows the first parameter and the rest as +N', () => {
    draw(base);
    const card = screen.getByTestId('table-row-3');
    expect(card.textContent).toMatch(/\+1/);
    // The chip opens the full list on tap, so it must be a focusable trigger.
    const trigger = [...card.querySelectorAll('.button-tooltip')].find(el =>
      el.textContent?.startsWith('+1'),
    );
    expect(trigger?.getAttribute('tabindex')).toBe('0');
  });

  it('offers the total staked on the approval percentage of the card', () => {
    draw({ ...base, totalStaked: 2500000000 });
    const card = screen.getByTestId('table-row-3');
    const trigger = [...card.querySelectorAll('.button-tooltip')].find(el =>
      el.textContent?.includes('%'),
    );
    expect(trigger?.textContent).toContain('2,500 KFI');
    expect(trigger?.getAttribute('tabindex')).toBe('0');
  });

  it('shows no +N for a single parameter and -- for none', () => {
    draw({ ...base, parameters: { '0': 1 } });
    expect(screen.getByTestId('table-row-3').textContent).not.toMatch(/\+\d/);
  });

  it('prints -- for no parameters, missing epochs and unknown share', () => {
    draw({
      ...base,
      parameters: {},
      epochStart: undefined,
      epochEnd: undefined,
      totalStaked: undefined,
    });
    const card = screen.getByTestId('table-row-3').textContent ?? '';
    expect(card).toContain('-- to --');
    expect(card).not.toContain('%');
  });

  it('shows the placeholder for an empty description', () => {
    draw({ ...base, description: '' });
    expect(screen.getByText('No description')).toBeTruthy();
  });
});
