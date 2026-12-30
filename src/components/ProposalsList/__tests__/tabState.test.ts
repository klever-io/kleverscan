import { queryForTab, tabFromQuery } from '../tabState';

describe('tabFromQuery', () => {
  it('accepts the keys', () => {
    expect(tabFromQuery('proposals')).toBe('proposals');
    expect(tabFromQuery('parameters')).toBe('parameters');
  });

  it('accepts the legacy labels in any case', () => {
    expect(tabFromQuery('Proposals')).toBe('proposals');
    expect(tabFromQuery('Network Parameters')).toBe('parameters');
    expect(tabFromQuery('NETWORK PARAMETERS')).toBe('parameters');
  });

  it.each(['nope', '', ' ', ['parameters'], [], undefined, null, 3, {}])(
    'falls back to proposals for %p',
    bad => {
      expect(tabFromQuery(bad)).toBe('proposals');
    },
  );

  it('does not read inherited object keys', () => {
    expect(tabFromQuery('constructor')).toBe('proposals');
    expect(tabFromQuery('__proto__')).toBe('proposals');
  });
});

describe('queryForTab', () => {
  it('sets the tab and drops page, limit and status', () => {
    const query = {
      page: '3',
      limit: '20',
      status: 'x',
      tab: 'Proposals',
      q: '1',
    };
    expect(queryForTab(query, 'parameters')).toEqual({
      tab: 'parameters',
      q: '1',
    });
  });

  it('returns a new object and leaves the input alone', () => {
    const query = { page: '3', tab: 'proposals' };
    const out = queryForTab(query, 'proposals');
    expect(out).not.toBe(query);
    expect(query).toEqual({ page: '3', tab: 'proposals' });
    expect(out).toEqual({ tab: 'proposals' });
  });
});
