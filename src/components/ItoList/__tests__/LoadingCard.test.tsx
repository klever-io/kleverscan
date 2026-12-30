import { render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import theme from '@/styles/theme';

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

import ItoSummaryLoading from '../LoadingCard';

describe('ItoSummaryLoading', () => {
  it('is a busy region carrying the label it was given', () => {
    render(
      <ThemeProvider theme={theme}>
        <ItoSummaryLoading label="ITO overview" />
      </ThemeProvider>,
    );
    const card = screen.getByLabelText('ITO overview');
    expect(card.getAttribute('aria-busy')).toBe('true');
  });

  it('holds the space of four tiles of three lines plus a bar and three legend entries', () => {
    render(
      <ThemeProvider theme={theme}>
        <ItoSummaryLoading label="ITO overview" />
      </ThemeProvider>,
    );
    // 4 tiles x 3 lines, 1 bar, 3 legend entries.
    expect(screen.getAllByTestId('skeleton')).toHaveLength(16);
  });

  it('shows no figures or text of its own', () => {
    render(
      <ThemeProvider theme={theme}>
        <ItoSummaryLoading label="ITO overview" />
      </ThemeProvider>,
    );
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(
      screen.getByLabelText('ITO overview').textContent?.replace(/\u200B/g, ''),
    ).toBe('');
  });
});
