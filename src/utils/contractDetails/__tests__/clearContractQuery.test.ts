import type { NextRouter } from 'next/router';
import { clearContractQuery } from '../clearContractQuery';

const routerWith = (query: NextRouter['query']) => {
  const router = {
    pathname: '/account/[account]',
    query,
    push: jest.fn(),
    replace: jest.fn(),
  };
  return router as typeof router & NextRouter;
};

describe('clearContractQuery', () => {
  it('drops contract and contractDetails and keeps every other key', () => {
    const router = routerWith({
      account: 'klv1abc',
      tab: 'Assets',
      page: '2',
      status: ['success', 'fail'],
      contract: 'TransferContract',
      contractDetails: '{"collection":"X-1234"}',
    });
    const rest = {
      account: 'klv1abc',
      tab: 'Assets',
      page: '2',
      status: ['success', 'fail'],
    };

    clearContractQuery(router);

    expect(router.query).toEqual(rest);
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith(
      { pathname: '/account/[account]', query: rest },
      undefined,
      { shallow: true, scroll: false },
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    ['only contractDetails', { contractDetails: '{"amount":1}' }],
    ['only contract', { contract: 'FreezeContract' }],
    ['a repeated param', { contractDetails: ['{"a":1}', '{"a":2}'] }],
    ['an empty value', { contract: '' }],
  ])('drops %s', (_label, popupQuery) => {
    const router = routerWith({ account: 'klv1abc', ...popupQuery });

    clearContractQuery(router);

    expect(router.query).toEqual({ account: 'klv1abc' });
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it('leaves the URL alone when the popup left nothing in it', () => {
    const query = { account: 'klv1abc', tab: 'Assets' };
    const router = routerWith(query);

    clearContractQuery(router);

    expect(router.query).toBe(query);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});
