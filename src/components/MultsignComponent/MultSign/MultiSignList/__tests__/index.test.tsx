import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import theme from '@/styles/theme';
import { MultiSignList, NO_SIGNER_SIGNED_LABEL } from '..';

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
      const root = roots.get(container) ?? client.createRoot(container);
      roots.set(container, root);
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

jest.mock('@/components/InputGlobal', () => 'input');

jest.mock('@/assets/icons', () => ({
  FilterArrowDown: () => <svg data-testid="arrow" />,
}));

const renderList = (selectedHash: string, setSelectedHash = jest.fn()) => {
  render(
    <ThemeProvider theme={theme}>
      <MultiSignList
        hashs={['proposed', 'cosigned']}
        noSignerSignedHashes={['proposed']}
        selectedHash={selectedHash}
        setSelectedHash={setSelectedHash}
      />
    </ThemeProvider>,
  );
  return { setSelectedHash };
};

describe('MultiSignList', () => {
  it('lists every pending transaction and flags the ones no signer has signed', () => {
    const { setSelectedHash } = renderList('cosigned');

    fireEvent.click(screen.getByTestId('selector'));

    const labels = screen
      .getAllByTestId('selector-item')
      .map(item => item.textContent);
    expect(labels).toContain(`proposed (${NO_SIGNER_SIGNED_LABEL})`);
    expect(labels).toContain('cosigned');

    fireEvent.click(screen.getByText(`proposed (${NO_SIGNER_SIGNED_LABEL})`));
    expect(setSelectedHash).toHaveBeenCalledWith('proposed');
  });

  it('shows the flag for the selected transaction when no signer has signed it', () => {
    renderList('proposed');

    expect(screen.getByRole('status')).toHaveTextContent(
      NO_SIGNER_SIGNED_LABEL,
    );
  });

  it('shows no flag for a transaction a signer has signed', () => {
    renderList('cosigned');

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
