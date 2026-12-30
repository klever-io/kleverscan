import { ROW_LAYOUT_MIN_WIDTH } from '@/components/DataList/layout';
import theme from '@/styles/theme';
import { render } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import { PROPOSAL_COLUMNS, RIGHT_ALIGNED_COLUMNS } from '../columns';
import ProposalsTab from '../ProposalsTab';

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
  return null;
});

jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: (props: unknown) => mockTable(props),
}));
jest.mock('@/services/requests/proposals', () => ({
  requestProposals: jest.fn(),
}));
import { requestProposals } from '@/services/requests/proposals';
jest.mock('../Filters', () => ({ __esModule: true, default: () => null }));
jest.mock('../rows', () => ({ proposalRowSections: jest.fn() }));
jest.mock('../MobileCard', () => ({ __esModule: true, default: () => null }));
const mockRouter = { query: { status: 'ActiveProposal' } };
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? _key,
  }),
}));

const tableProps = (): Record<string, unknown> => {
  mockTable.mockClear();
  render(
    <ThemeProvider theme={theme}>
      <ProposalsTab />
    </ThemeProvider>,
  );
  return mockTable.mock.calls[0][0] as Record<string, unknown>;
};

describe('ProposalsTab', () => {
  it('switches the table to cards below the row layout width', () => {
    expect(tableProps().cardBreakpoint).toBe(ROW_LAYOUT_MIN_WIDTH);
  });

  it('keeps all eight headings and the right-aligned columns for the row layout', () => {
    const props = tableProps();

    expect(props.header).toEqual(PROPOSAL_COLUMNS.map(c => c.header));
    expect(props.rightAlignedSkeletonColumns).toEqual(RIGHT_ALIGNED_COLUMNS);
  });

  it('requests the page and limit it is given, with the current router', async () => {
    const answer = { data: { proposals: [] } };
    (requestProposals as jest.Mock).mockResolvedValue(answer);
    const { request } = tableProps() as {
      request: (page: number, limit: number) => Promise<unknown>;
    };

    expect(await request(3, 25)).toBe(answer);
    expect(requestProposals).toHaveBeenCalledWith(3, 25, mockRouter);
  });
});
