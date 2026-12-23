import { requestVoters } from '@/services/requests/proposals/detail';
import theme from '@/styles/theme';
import { setQueryAndRouter } from '@/utils';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import { IVoterRow } from '../figures';
import Voters from '../Voters';
import VoterFilter from '../Voters/Filter';
import { VotersTableWrapper } from '../styles';
import { VOTER_COLUMNS } from '../Voters/columns';
import VotersMobileCard from '../Voters/MobileCard';
import { voterRowSections } from '../Voters/rows';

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

const mockRouter = {
  pathname: '/proposal/[number]',
  isReady: true,
  query: {} as Record<string, unknown>,
};

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}));

jest.mock('@/utils', () => ({
  setQueryAndRouter: jest.fn(),
}));

jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => `${String(value).slice(0, 8)}...`,
}));

jest.mock('@/services/requests/proposals/detail', () => ({
  requestVoters: jest.fn((number: number, voteType: number) => ({
    number,
    voteType,
  })),
}));

jest.mock('@/components/Filter', () => ({
  __esModule: true,
  default: ({
    data,
    current,
    renderLabel,
    onClick,
  }: {
    data: string[];
    current: string;
    renderLabel: (value: string) => string;
    onClick: (value: string) => void;
  }) => {
    const React = require('react');
    // `bogus` stands for a value the real filter never offers.
    return React.createElement(
      'div',
      null,
      React.createElement(
        'button',
        { type: 'button', onClick: () => onClick('no&page=9') },
        'bogus',
      ),
      data.map((value: string) =>
        React.createElement(
          'button',
          {
            key: value,
            type: 'button',
            'aria-pressed': value === current,
            onClick: () => onClick(value),
          },
          renderLabel(value),
        ),
      ),
    );
  },
}));

jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: (props: any) => {
    const React = require('react');
    const Filters = props.Filters;
    return React.createElement(
      'div',
      { 'data-testid': 'table' },
      React.createElement('span', { 'data-testid': 'type' }, props.type),
      React.createElement(
        'span',
        { 'data-testid': 'request' },
        JSON.stringify(props.request),
      ),
      React.createElement(
        'span',
        { 'data-testid': 'refresh' },
        String(props.refreshKey),
      ),
      React.createElement(
        'span',
        { 'data-testid': 'header' },
        props.header.join('|'),
      ),
      Filters ? React.createElement(Filters) : null,
    );
  },
}));

const row = (over: Partial<IVoterRow> = {}): IVoterRow => ({
  address: 'klv1voteraddress0000000000000000000000000000000000000',
  vote: 'yes',
  amount: '5,000.000000',
  share: '0.500%',
  date: '11/14/2023 22:13',
  ...over,
});

const renderWith = (ui: React.ReactElement) =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

describe('voter row sections', () => {
  it('survives the header string the shared Table passes', () => {
    const sections = voterRowSections('Voter');
    expect(sections).toHaveLength(VOTER_COLUMNS.length);
    sections.forEach(section => expect(section.element({})).toBeNull());
    expect(sections[0].span).toBe(2);
    expect(sections[2].width).toBe(210);
  });

  it('returns the real cells for an object row', () => {
    const sections = voterRowSections(row());
    expect(sections).toHaveLength(VOTER_COLUMNS.length);
    renderWith(
      <>
        {sections.map((section, index) => (
          <div key={index}>{section.element({})}</div>
        ))}
      </>,
    );
    expect(screen.getByTitle(row().address)).toHaveAttribute(
      'href',
      `/account/${row().address}`,
    );
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('5,000.000000 KFI')).toBeInTheDocument();
    expect(screen.getByText('0.500%')).toBeInTheDocument();
    expect(screen.getByText('11/14/2023 22:13')).toBeInTheDocument();
  });

  it('badges a no vote as No', () => {
    const sections = voterRowSections(row({ vote: 'no' }));
    renderWith(<div>{sections[1].element({})}</div>);
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.queryByText('Yes')).toBeNull();
  });
});

describe('voter mobile card', () => {
  it('shows the voter, date, power, vote and share', () => {
    renderWith(<VotersMobileCard item={row()} index={3} />);
    expect(screen.getByTestId('table-row-3')).toBeInTheDocument();
    expect(screen.getByTitle(row().address)).toBeInTheDocument();
    expect(screen.getByText('11/14/2023 22:13')).toBeInTheDocument();
    expect(screen.getByText('5,000.000000 KFI')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
    const label = screen.getByText('Share of stake');
    expect(label.tagName).toBe('DT');
    expect(label.nextElementSibling).toHaveTextContent('0.500%');
    expect(screen.getByText('Vote date').nextElementSibling).toHaveTextContent(
      '11/14/2023 22:13',
    );
  });

  it('puts the vote badge on the address row, not under the power', () => {
    renderWith(<VotersMobileCard item={row()} index={3} />);
    const topRow = screen.getByTitle(row().address).parentElement;
    expect(topRow).toContainElement(screen.getByText('Yes'));
    expect(
      screen.getByText('Voting power').nextElementSibling,
    ).not.toContainElement(screen.getByText('Yes'));
  });
});

describe('voter table alignment', () => {
  const rules = () =>
    Array.from(document.querySelectorAll('style'))
      .map(node => node.textContent ?? '')
      .join('');

  it('right-aligns header and cells of exactly the columns that declare it', () => {
    renderWith(<VotersTableWrapper />);
    const css = rules();
    const expected = VOTER_COLUMNS.map((c, i) =>
      c.rightAligned ? i + 1 : 0,
    ).filter(Boolean);
    expect(expected).toEqual([3, 4, 5]);
    expected.forEach(position => {
      expect(css).toContain(`:nth-child(${position})>span`);
    });
    VOTER_COLUMNS.forEach((c, i) => {
      if (!c.rightAligned) {
        expect(css).not.toContain(`:nth-child(${i + 1})>span`);
      }
    });
  });
});

describe('Voters section', () => {
  const section = () => (
    <ThemeProvider theme={theme}>
      <Voters proposalNumber={7} />
    </ThemeProvider>
  );
  const pressed = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed');
  const writes = () => (setQueryAndRouter as jest.Mock).mock.calls;

  beforeEach(() => {
    (requestVoters as jest.Mock).mockClear();
    (setQueryAndRouter as jest.Mock).mockClear();
    mockRouter.query = { number: '7' };
  });

  it('renders the heading, the votes table type and the column headings', () => {
    render(section());
    expect(screen.getByRole('heading', { name: 'Voters' })).toBeInTheDocument();
    expect(screen.getByTestId('type')).toHaveTextContent('votes');
    expect(screen.getByTestId('header')).toHaveTextContent(
      'Voter|Vote|Voting power|Share of stake|Vote date',
    );
  });

  it('starts on yes and asks for vote type 0 when the URL has no vote', () => {
    render(section());
    expect(pressed('Yes')).toBe('true');
    expect(pressed('No')).toBe('false');
    expect(requestVoters).toHaveBeenLastCalledWith(7, 0);
    expect(screen.getByTestId('request')).toHaveTextContent(
      '{"number":7,"voteType":0}',
    );
  });

  it('reads vote=no from the URL and asks for vote type 1', () => {
    mockRouter.query = { number: '7', vote: 'no' };
    render(section());
    expect(pressed('No')).toBe('true');
    expect(pressed('Yes')).toBe('false');
    expect(requestVoters).toHaveBeenLastCalledWith(7, 1);
    expect(screen.getByTestId('request')).toHaveTextContent(
      '{"number":7,"voteType":1}',
    );
  });

  it.each([
    ['the value yes', 'yes'],
    ['an unknown value', 'maybe'],
    ['another case', 'NO'],
    ['an empty string', ''],
    ['an array holding no', ['no']],
    ['an array of two', ['no', 'yes']],
    ['an empty array', []],
    ['a number', 1],
    ['null', null],
  ])('reads %s in vote as yes', (_label, vote) => {
    mockRouter.query = { number: '7', vote };
    render(section());
    expect(pressed('Yes')).toBe('true');
    expect(pressed('No')).toBe('false');
    const types = (requestVoters as jest.Mock).mock.calls.map(call => call[1]);
    expect(types.length).toBeGreaterThan(0);
    expect(types.every(type => type === 0)).toBe(true);
  });

  it('writes vote=no in one router write that drops page and keeps the rest', () => {
    mockRouter.query = { number: '7', page: '3', limit: '20', sort: 'desc' };
    render(section());
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(writes()).toEqual([
      [{ number: '7', limit: '20', sort: 'desc', vote: 'no' }, mockRouter],
    ]);
    expect(writes()[0][1]).toBe(mockRouter);
    expect(mockRouter.query).toEqual({
      number: '7',
      page: '3',
      limit: '20',
      sort: 'desc',
    });
  });

  it('writes vote=yes in one router write on the way back, again without page', () => {
    mockRouter.query = { number: '7', vote: 'no', page: '2', limit: '50' };
    render(section());
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(writes()).toEqual([
      [{ number: '7', limit: '50', vote: 'yes' }, mockRouter],
    ]);
  });

  it('writes yes, not the raw text, for a value the filter does not offer', () => {
    mockRouter.query = { number: '7', vote: 'no' };
    render(section());
    fireEvent.click(screen.getByRole('button', { name: 'bogus' }));
    expect(writes()).toEqual([[{ number: '7', vote: 'yes' }, mockRouter]]);
  });

  it('changes the request only through the URL, so a click costs one request', () => {
    const view = render(section());
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(writes()).toHaveLength(1);
    expect(screen.getByTestId('request')).toHaveTextContent(
      '{"number":7,"voteType":0}',
    );

    mockRouter.query = writes()[0][0];
    view.rerender(section());
    expect(screen.getByTestId('request')).toHaveTextContent(
      '{"number":7,"voteType":1}',
    );
    expect(pressed('No')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(writes()).toHaveLength(2);
    mockRouter.query = writes()[1][0];
    view.rerender(section());
    expect(screen.getByTestId('request')).toHaveTextContent(
      '{"number":7,"voteType":0}',
    );
    expect(pressed('Yes')).toBe('true');
  });

  // The table keys its query on the whole router.query, vote included.
  it('hands the table no refresh key', () => {
    mockRouter.query = { number: '7', vote: 'no' };
    render(section());
    expect(requestVoters).toHaveBeenLastCalledWith(7, 1);
    expect(screen.getByTestId('refresh')).toHaveTextContent('undefined');
  });
});

describe('voter filter on its own', () => {
  beforeEach(() => {
    (setQueryAndRouter as jest.Mock).mockClear();
  });

  it('shows the choice the URL carries', () => {
    mockRouter.query = { number: '7', vote: 'no' };
    renderWith(<VoterFilter />);
    expect(screen.getByRole('button', { name: 'No' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('shows yes for a URL without a vote', () => {
    mockRouter.query = { number: '7' };
    renderWith(<VoterFilter />);
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
