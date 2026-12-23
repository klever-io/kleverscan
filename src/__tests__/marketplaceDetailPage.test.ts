const mockLookup = jest.fn();
jest.mock('@/services/requests/marketplace', () => ({
  marketplaceLookup: (...args: unknown[]) => mockLookup(...args),
}));
jest.mock('@/components/MarketplaceDetail/Unavailable', () => ({
  __esModule: true,
  default: () => null,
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

let res: { statusCode: number };

const run = (marketplace: unknown) =>
  getServerSideProps({
    params: { marketplace },
    locale: 'en',
    res,
  } as never);

const found = (assets: Record<string, unknown>) => ({
  status: 'found',
  marketplace: assets,
});

beforeEach(() => {
  mockLookup.mockReset();
  res = { statusCode: 200 };
});

describe('marketplace detail getServerSideProps', () => {
  it('redirects a param that is not a string without a request', async () => {
    await expect(run([ID])).resolves.toEqual(NOT_FOUND);
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it.each([15, 17])(
    'redirects a %d character id without a request',
    async length => {
      await expect(run('a'.repeat(length))).resolves.toEqual(NOT_FOUND);
      expect(mockLookup).not.toHaveBeenCalled();
    },
  );

  it('redirects a marketplace the API reports as missing', async () => {
    mockLookup.mockResolvedValue({ status: 'missing' });
    await expect(run(ID)).resolves.toEqual(NOT_FOUND);
    expect(mockLookup).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(200);
  });

  it('renders the unavailable page with status 503, not a redirect', async () => {
    mockLookup.mockResolvedValue({ status: 'unavailable' });
    const result = (await run(ID)) as { props: Record<string, unknown> };
    expect(result).not.toHaveProperty('redirect');
    expect(result.props).toEqual({ _nextI18Next: {}, unavailable: true });
    expect(res.statusCode).toBe(503);
  });

  it('keeps status 200 for a found marketplace', async () => {
    mockLookup.mockResolvedValue(
      found({ id: ID, ownerAddress: 'klv1owner0000' }),
    );
    await run(ID);
    expect(res.statusCode).toBe(200);
  });

  it('returns only the five fields and the translations', async () => {
    mockLookup.mockResolvedValue(
      found({
        id: ID,
        name: 'Alpha Market',
        ownerAddress: 'klv1owner0000',
        referralAddress: 'klv1referral0',
        referralPercentage: 200,
        assets: [],
        extra: 'x',
      }),
    );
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
    mockLookup.mockResolvedValue(
      found({ id: ID, ownerAddress: 'klv1owner0000' }),
    );
    const result = (await run(ID)) as { props: Record<string, unknown> };
    expect(result.props.name).toBeNull();
    expect(result.props.referralAddress).toBeNull();
    expect(result.props.referralPercentage).toBeNull();
  });
});
