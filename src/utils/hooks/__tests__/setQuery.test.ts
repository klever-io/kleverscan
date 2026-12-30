import { setQueryAndRouter } from '@/utils';
import { NextRouter } from 'next/router';
import { setQuery } from '../contract';

jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));

const mockedSetQueryAndRouter = setQueryAndRouter as jest.Mock;

const routerWith = (contractDetails?: string | string[]): NextRouter =>
  ({
    isReady: true,
    query: { contract: 'TransferContract', contractDetails },
  }) as unknown as NextRouter;

const writtenDetails = (): unknown =>
  JSON.parse(mockedSetQueryAndRouter.mock.calls[0][0].contractDetails);

beforeEach(() => {
  mockedSetQueryAndRouter.mockReset();
});

describe('setQuery', () => {
  it.each([
    ['malformed JSON', '{not-json'],
    ['null', 'null'],
    ['an array', '[1,2]'],
    ['a repeated param', ['{"a":1}', '{"a":2}']],
  ])('writes only the new key over %s', async (_label, contractDetails) => {
    await expect(
      setQuery('collection', 'KLV', routerWith(contractDetails)),
    ).resolves.toBeUndefined();

    expect(mockedSetQueryAndRouter).toHaveBeenCalledTimes(1);
    expect(writtenDetails()).toEqual({ collection: 'KLV' });
  });

  it.each([
    ['malformed JSON', '{not-json'],
    ['null', 'null'],
  ])('clears a key without throwing on %s', async (_label, contractDetails) => {
    await expect(
      setQuery('collection', '', routerWith(contractDetails)),
    ).resolves.toBeUndefined();

    expect(mockedSetQueryAndRouter).not.toHaveBeenCalled();
  });

  it('merges a new key into valid details', async () => {
    await setQuery('collection', 'KLV', routerWith('{"amount":1.5}'));

    expect(writtenDetails()).toEqual({ amount: 1.5, collection: 'KLV' });
  });

  it('removes a key from valid details', async () => {
    await setQuery(
      'collection',
      '',
      routerWith('{"amount":1.5,"collection":"KLV"}'),
    );

    expect(writtenDetails()).toEqual({ amount: 1.5 });
  });
});
