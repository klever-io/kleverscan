const mockGetMarketplace = jest.fn();
jest.mock('@/services/requests/marketplace', () => ({
  getMarketplace: (...args: unknown[]) => mockGetMarketplace(...args),
}));
jest.mock('next-i18next/serverSideTranslations', () => ({
  serverSideTranslations: jest.fn(async () => ({ _nextI18Next: {} })),
}));
jest.mock('@/components/MarketplaceDetail/Facts', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/MarketplaceDetail/Orders', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Layout/Title', () => ({
  __esModule: true,
  default: () => null,
}));

import { getServerSideProps } from '../pages/marketplace/[marketplace]';

const NOT_FOUND = { redirect: { destination: '/404', permanent: false } };
const ID = 'c0ffee0000000001';

const run = (marketplace: unknown) =>
  getServerSideProps({
    params: { marketplace },
    locale: 'en',
  } as never);

beforeEach(() => mockGetMarketplace.mockReset());

describe('marketplace detail getServerSideProps', () => {
  it('redirects a param that is not a string without a request', async () => {
    await expect(run([ID])).resolves.toEqual(NOT_FOUND);
    expect(mockGetMarketplace).not.toHaveBeenCalled();
  });

  it.each([15, 17])(
    'redirects a %d character id without a request',
    async length => {
      await expect(run('a'.repeat(length))).resolves.toEqual(NOT_FOUND);
      expect(mockGetMarketplace).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['null data', { data: null }],
    ['an undefined response', undefined],
  ])('redirects a 16 character id the API answers with %s', async (_n, res) => {
    mockGetMarketplace.mockResolvedValue(res);
    await expect(run(ID)).resolves.toEqual(NOT_FOUND);
    expect(mockGetMarketplace).toHaveBeenCalledTimes(1);
  });

  it('returns only the five fields and the translations', async () => {
    mockGetMarketplace.mockResolvedValue({
      data: {
        assets: {
          id: ID,
          name: 'Alpha Market',
          ownerAddress: 'klv1owner0000',
          referralAddress: 'klv1referral0',
          referralPercentage: 200,
          assets: [],
          extra: 'x',
        },
      },
    });
    const result = (await run(ID)) as { props: Record<string, unknown> };
    expect(Object.keys(result.props).sort()).toEqual(
      [
        '_nextI18Next',
        'id',
        'name',
        'ownerAddress',
        'referralAddress',
        'referralPercentage',
      ].sort(),
    );
    expect(result.props).toMatchObject({
      id: ID,
      name: 'Alpha Market',
      ownerAddress: 'klv1owner0000',
      referralAddress: 'klv1referral0',
      referralPercentage: 200,
    });
  });

  it('turns a missing name, referral and percentage into null', async () => {
    mockGetMarketplace.mockResolvedValue({
      data: { assets: { id: ID, ownerAddress: 'klv1owner0000' } },
    });
    const result = (await run(ID)) as { props: Record<string, unknown> };
    expect(result.props.name).toBeNull();
    expect(result.props.referralAddress).toBeNull();
    expect(result.props.referralPercentage).toBeNull();
  });
});
