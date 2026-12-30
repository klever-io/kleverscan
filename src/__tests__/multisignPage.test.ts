jest.mock('@/components/MultsignComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('next-i18next/serverSideTranslations', () => ({
  serverSideTranslations: jest.fn(async () => ({ _nextI18Next: {} })),
}));

import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { getServerSideProps } from '../pages/multisign';

describe('multisign getServerSideProps', () => {
  it('loads the common namespace for the requested locale', async () => {
    const result = await getServerSideProps({ locale: 'pt-BR' } as never);

    expect(result).toEqual({ props: { _nextI18Next: {} } });
    expect(serverSideTranslations).toHaveBeenCalledWith(
      'pt-BR',
      ['common'],
      expect.anything(),
      ['en'],
    );
  });
});
