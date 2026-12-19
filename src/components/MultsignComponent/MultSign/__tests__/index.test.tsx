import { fireEvent, render, screen } from '@testing-library/react';
import React, { act } from 'react';
import { ThemeProvider } from 'styled-components';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import theme from '@/styles/theme';
import api from '@/services/api';
import MultisignComponent from '..';
import { NO_SIGNER_SIGNED_LABEL } from '../MultiSignList';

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

jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn().mockResolvedValue(6),
}));

jest.mock('@/views/proposals/detail', () => ({
  PassThresholdContainer: 'div',
  ProgressBar: 'div',
  ProgressBarContent: 'div',
  ProgressBarVotes: 'div',
}));

jest.mock('@/components/TransactionDetails/OverviewDetails', () => ({
  __esModule: true,
  default: ({ MultiSignList }: { MultiSignList: React.FC }) => (
    <MultiSignList />
  ),
}));

jest.mock('../ButtonsComponent', () => ({ ButtonsComponent: () => null }));

jest.mock('@/components/Modals/MultisignJSON', () => () => null);

jest.mock('../DecodedRawData', () => ({ DecodedRawData: () => null }));

jest.mock('@/components/Contract/styles', () => ({
  LoadingBackground: 'div',
}));

jest.mock('@/components/Loader/styles', () => ({ Loader: 'div' }));

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: 'klv1owner' }),
}));

jest.mock('@/contexts/theme', () => ({
  useTheme: () => ({ isDarkTheme: false }),
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));

const record = (hash: string, Signature: string[], signed: boolean) => ({
  hash,
  address: 'klv1owner',
  threshold: 2,
  signers: [{ address: 'klv1signer', weight: 1, signed }],
  raw: { hash, RawData: { Nonce: 1 }, Signature },
});

const renderPage = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>
        <MultisignComponent setTxHash={jest.fn()} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
};

const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

const waitForList = async () => {
  for (let i = 0; i < 20; i++) {
    if (screen.getByTestId('selector').textContent?.includes('cosigned')) {
      return;
    }
    await settle();
  }
  expect(screen.getByTestId('selector')).toHaveTextContent('cosigned');
};

describe('MultisignComponent pending list', () => {
  beforeEach(() => {
    (api.get as jest.Mock).mockResolvedValue([
      record('cosigned', ['c2ln'], true),
      record('proposed', [], false),
    ]);
    (api.post as jest.Mock).mockResolvedValue({ data: { tx: {} } });
  });

  it('flags only the record no signer has signed', async () => {
    renderPage();

    await waitForList();
    expect(api.get).toHaveBeenCalledWith(
      expect.objectContaining({ route: 'transaction/by-address/klv1owner' }),
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('selector'));
    const labels = screen
      .getAllByTestId('selector-item')
      .map(item => item.textContent);
    expect(labels).toContain(`proposed (${NO_SIGNER_SIGNED_LABEL})`);
    expect(labels).toContain('cosigned');
    expect(labels).not.toContain(`cosigned (${NO_SIGNER_SIGNED_LABEL})`);
  });

  it('shows the flag once the unsigned record is selected', async () => {
    renderPage();

    await waitForList();
    fireEvent.click(screen.getByTestId('selector'));
    fireEvent.click(screen.getByText(`proposed (${NO_SIGNER_SIGNED_LABEL})`));
    await settle();

    expect(screen.getByRole('status')).toHaveTextContent(
      NO_SIGNER_SIGNED_LABEL,
    );
  });
});
