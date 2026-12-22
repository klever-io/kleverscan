const mockGet = jest.fn();

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: (...args: unknown[]) => mockGet(...args) },
}));

import { NextRouter } from 'next/router';
import { collectionListCall } from '..';

const routerWith = (contractDetails?: string | string[]): NextRouter =>
  ({ query: { contractDetails } }) as unknown as NextRouter;

let consoleError: jest.SpyInstance;

beforeEach(() => {
  mockGet.mockReset();
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
});

describe('collectionListCall with a contractDetails link', () => {
  it.each([
    ['no contractDetails', undefined],
    ['malformed JSON', '{not-json'],
    ['null', 'null'],
    ['a repeated param', ['{"collection":"A"}', '{"collection":"B"}']],
  ])('sends no request for %s', async (_label, contractDetails) => {
    await expect(
      collectionListCall(routerWith(contractDetails), 'klv1owner'),
    ).resolves.toBeUndefined();

    expect(mockGet).not.toHaveBeenCalled();
  });

  it('requests the collection of a valid link', async () => {
    mockGet.mockResolvedValue({ error: '', data: { collection: [] } });

    await collectionListCall(routerWith('{"collection":"CYB-3CAO"}'), 'klv1o');

    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet.mock.calls[0][0].route).toBe(
      'address/klv1o/collection/CYB-3CAO',
    );
  });
});
