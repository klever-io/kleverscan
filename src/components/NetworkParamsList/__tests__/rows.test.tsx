import theme from '@/styles/theme';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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

const mockGetButtons = jest.fn();
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ getInteractionsButtons: mockGetButtons }),
}));

import { PARAM_COLUMNS } from '../columns';
import { INetworkParamRow } from '../paramRows';
import { COLUMN_LAYOUT, paramRowSections } from '../rows';

const row = (overrides: Partial<INetworkParamRow> = {}): INetworkParamRow => ({
  number: 4,
  name: 'MinSelfDelegation',
  parameter: 'Min Self Delegation Amount',
  currentValue: '1,500,000 KLV',
  ...overrides,
});

const renderCells = (item: INetworkParamRow) => {
  const sections = paramRowSections(item);
  return render(
    <ThemeProvider theme={theme}>
      {sections.map((section, index) => (
        <div key={index} data-testid={`cell-${PARAM_COLUMNS[index].key}`}>
          {section.element({} as never)}
        </div>
      ))}
    </ThemeProvider>,
  );
};

beforeEach(() => {
  mockGetButtons.mockReset();
  mockGetButtons.mockImplementation((params: { title: string }[]) =>
    params.map(param => {
      const Button: React.FC = () => <button>{param.title}</button>;
      return Button;
    }),
  );
});

describe('paramRowSections', () => {
  it('survives the header string the shared table passes for widths', () => {
    expect(() => paramRowSections('Number')).not.toThrow();
    expect(paramRowSections('Number')).toBe(COLUMN_LAYOUT);
  });

  it('gives the header layout placeholder cells that render nothing', () => {
    expect(COLUMN_LAYOUT.length).toBeGreaterThan(0);
    COLUMN_LAYOUT.forEach(section => expect(section.element({})).toBeNull());
  });

  it('survives a null row as well', () => {
    expect(paramRowSections(null as never)).toBe(COLUMN_LAYOUT);
  });

  it('lays out one section per column with the column widths', () => {
    const sections = paramRowSections(row());
    expect(sections).toHaveLength(PARAM_COLUMNS.length);
    expect(sections.map(s => s.width)).toEqual(PARAM_COLUMNS.map(c => c.width));
  });

  it('renders the number, name and value in their cells', () => {
    renderCells(row());

    expect(screen.getByTestId('cell-number')).toHaveTextContent('#4');
    expect(screen.getByTestId('cell-parameter')).toHaveTextContent(
      'Min Self Delegation Amount',
    );
    expect(screen.getByTestId('cell-currentValue')).toHaveTextContent(
      '1,500,000 KLV',
    );
  });

  it('renders parameter number 0 as #0, not an empty cell', () => {
    renderCells(row({ number: 0 }));

    expect(screen.getByTestId('cell-number')).toHaveTextContent('#0');
  });

  it('asks the modal for a proposal change carrying the row number as label', () => {
    renderCells(row({ number: 7 }));

    expect(mockGetButtons).toHaveBeenCalledTimes(1);
    expect(mockGetButtons.mock.calls[0][0]).toEqual([
      {
        title: 'Propose change',
        contractType: 'ProposalContract',
        defaultValues: { parameters: [{ label: 7, value: '' }] },
        buttonStyle: 'secondary',
      },
    ]);
    expect(screen.getByRole('button')).toHaveTextContent('Propose change');
  });

  it('keeps the button mounted between renders of the same row and rebuilds it for another', () => {
    const action = (number: number) => (
      <ThemeProvider theme={theme}>
        {paramRowSections(row({ number }))[3].element({} as never)}
      </ThemeProvider>
    );
    const view = render(action(7));
    const first = screen.getByRole('button');

    view.rerender(action(7));
    expect(mockGetButtons).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button')).toBe(first);

    view.rerender(action(8));
    expect(mockGetButtons).toHaveBeenCalledTimes(2);
    expect(mockGetButtons.mock.calls[1][0][0].defaultValues).toEqual({
      parameters: [{ label: 8, value: '' }],
    });
  });

  it('does not mutate the row it renders', () => {
    const item = row();
    const copy = { ...item };
    renderCells(item);

    expect(item).toEqual(copy);
  });

  it('names the action group after the parameter', () => {
    renderCells(row());

    expect(
      screen.getByRole('group', {
        name: 'Propose a change to Min Self Delegation Amount',
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
  });
});
