import theme from '@/styles/theme';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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

import ItoInfoBlocks from '../InfoBlocks';

const drawBlocks = () =>
  render(
    <ThemeProvider theme={theme}>
      <ItoInfoBlocks />
    </ThemeProvider>,
  );

// The test translator returns the key, so a question reads as its key.
const toggle = (key: string) =>
  screen.getByRole('button', { name: `itos:Faq.${key}.Question` });

describe('ItoInfoBlocks FAQ', () => {
  it('lists the five questions collapsed, with no answer in the page', () => {
    drawBlocks();
    const keys = ['WhatIs', 'Why', 'Types', 'Risks', 'Prepare'];
    expect(screen.getAllByRole('button')).toHaveLength(5);
    keys.forEach(key => {
      expect(toggle(key).getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByText(`itos:Faq.${key}.Answer`)).toBeNull();
    });
  });

  it('opens an answer on click and ties the button to it', () => {
    drawBlocks();
    fireEvent.click(toggle('Types'));
    expect(toggle('Types').getAttribute('aria-expanded')).toBe('true');
    const answer = screen.getByText('itos:Faq.Types.Answer');
    expect(answer.closest('[id]')?.id).toBe('ito-faq-Types');
    expect(toggle('Types').getAttribute('aria-controls')).toBe('ito-faq-Types');
  });

  it('closes the open answer when its question is clicked again', () => {
    drawBlocks();
    fireEvent.click(toggle('Types'));
    expect(screen.getByText('itos:Faq.Types.Answer')).toBeTruthy();
    fireEvent.click(toggle('Types'));
    expect(toggle('Types').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('itos:Faq.Types.Answer')).toBeNull();
  });

  it('keeps one answer open at a time', () => {
    drawBlocks();
    fireEvent.click(toggle('Why'));
    expect(screen.getByText('itos:Faq.Why.Answer')).toBeTruthy();
    fireEvent.click(toggle('Risks'));
    expect(screen.getByText('itos:Faq.Risks.Answer')).toBeTruthy();
    expect(screen.queryByText('itos:Faq.Why.Answer')).toBeNull();
    expect(toggle('Why').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('Risks').getAttribute('aria-expanded')).toBe('true');
  });
});

describe('ItoInfoBlocks links', () => {
  const link = (name: string) =>
    screen.getByRole('link', { name }) as HTMLAnchorElement;

  it('opens each guide on the forum in a new tab without leaking the opener', () => {
    drawBlocks();
    const expected: [string, string][] = [
      [
        'WhatIs',
        'https://forum.klever.org/t/understanding-initial-token-offerings-itos-a-comprehensive-guide/1049',
      ],
      [
        'Why',
        'https://forum.klever.org/t/unleash-your-potential-launch-your-ito-on-kleverchain/1050',
      ],
      [
        'How',
        'https://forum.klever.org/t/how-to-create-your-initial-token-offering-ito-on-kleverchain-using-kleverscan/36',
      ],
    ];
    expected.forEach(([key, href]) => {
      const anchor = link(`itos:Info.Guides.${key}.Link ›`);
      expect(anchor.getAttribute('href')).toBe(href);
      expect(anchor.getAttribute('target')).toBe('_blank');
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
    });
  });

  it('points the two create actions at the transaction builder, in the same tab', () => {
    drawBlocks();
    const configure = link('itos:Info.Configure');
    expect(configure.getAttribute('href')).toBe(
      '/create-transaction?contract=ConfigITOContract',
    );
    expect(configure.getAttribute('target')).toBeNull();
    expect(link('itos:Info.CreateAsset').getAttribute('href')).toBe(
      '/create-transaction?contract=CreateAssetContract',
    );
  });

  it('links the three wallet stores in a new tab with nofollow', () => {
    drawBlocks();
    const expected: [string, string][] = [
      ['AppStore', 'https://apps.apple.com/tt/app/klever-wallet/id1615064243'],
      [
        'GooglePlay',
        'https://play.google.com/store/apps/details?id=finance.klever.bitcoin.wallet',
      ],
      [
        'WebStore',
        'https://chromewebstore.google.com/detail/klever-wallet/ifclboecfhkjbpmhgehodcjpciihhmif',
      ],
    ];
    expected.forEach(([key, href]) => {
      const anchor = link(`itos:Info.Stores.${key}`);
      expect(anchor.getAttribute('href')).toBe(href);
      expect(anchor.getAttribute('target')).toBe('_blank');
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    });
  });
});
