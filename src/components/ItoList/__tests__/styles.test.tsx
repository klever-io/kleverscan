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

import { TableEmptyData } from '@/components/Table/styles';
import { ItoTableWrapper } from '../styles';

const draw = (failed: boolean) =>
  render(
    <ThemeProvider theme={theme}>
      <ItoTableWrapper $failed={failed}>
        <TableEmptyData data-testid="table-empty">Retry</TableEmptyData>
      </ItoTableWrapper>
    </ThemeProvider>,
  );

describe('ItoTableWrapper', () => {
  it('hides the shared empty state while the failure banner is shown', () => {
    draw(true);
    expect(getComputedStyle(screen.getByTestId('table-empty')).display).toBe(
      'none',
    );
  });

  it('leaves the empty state alone when nothing failed', () => {
    draw(false);
    expect(
      getComputedStyle(screen.getByTestId('table-empty')).display,
    ).not.toBe('none');
  });
});
