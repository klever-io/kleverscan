import theme from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import {
  HEADED_COLUMNS,
  PARAMS_DATA_NAME,
  RIGHT_ALIGNED_COLUMNS,
} from '../columns';
import NetworkParamsTab from '../NetworkParamsTab';
import { paramRowSections } from '../rows';
import { requestNetworkParamRows } from '@/services/requests/proposals';
import NetworkParamMobileCard from '../MobileCard';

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

const mockTable = jest.fn((props: unknown) => {
  void props;
});

jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: (props: { Filters?: React.ComponentType }) => {
    mockTable(props);
    const Filters = props.Filters;
    return Filters ? <Filters /> : null;
  },
}));
jest.mock('@/services/requests/proposals', () => ({
  requestNetworkParamRows: jest.fn(),
}));
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ getInteractionsButtons: jest.fn() }),
}));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? _key,
  }),
}));

type TableProps = Record<string, unknown>;
const lastProps = (): TableProps =>
  mockTable.mock.calls[mockTable.mock.calls.length - 1][0] as TableProps;

const draw = () => {
  mockTable.mockClear();
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>
        <NetworkParamsTab />
      </ThemeProvider>
    </QueryClientProvider>,
  );
};

describe('NetworkParamsTab', () => {
  it('shows every parameter on one page, without a page size or pager', () => {
    draw();
    expect(lastProps().showLimit).toBe(false);
    expect(lastProps().showPagination).toBe(false);
  });

  it('hands the table the parameter layout and its query-key name', () => {
    draw();
    const props = lastProps();
    expect(props.type).toBe('networkParams');
    expect(props.dataName).toBe(PARAMS_DATA_NAME);
    expect(props.rowSections).toBe(paramRowSections);
    expect(props.MobileCard).toBe(NetworkParamMobileCard);
    expect(props.singleLineSkeleton).toBe(true);
    expect(props.rightAlignedSkeletonColumns).toEqual(RIGHT_ALIGNED_COLUMNS);
  });

  it('ends the headings with an empty one for the action column', () => {
    draw();
    expect(lastProps().header).toEqual([
      ...HEADED_COLUMNS.map(column => column.header),
      '',
    ]);
  });

  it('fetches the parameter rows whatever page and limit the table asks for', async () => {
    const answer = { data: { parameters: [] } };
    (requestNetworkParamRows as jest.Mock).mockResolvedValue(answer);
    draw();
    const request = lastProps().request as (
      page: number,
      limit: number,
    ) => Promise<unknown>;

    expect(await request(4, 50)).toBe(answer);
    expect(requestNetworkParamRows).toHaveBeenCalledWith();
  });

  it('bumps the refresh key once per refresh click, and not before', () => {
    draw();
    expect(lastProps().refreshKey).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(lastProps().refreshKey).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(lastProps().refreshKey).toBe(2);
  });

  it('keeps the same Filters component across renders, so the button is not remounted', () => {
    draw();
    const first = lastProps().Filters;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(lastProps().Filters).toBe(first);
  });
});
