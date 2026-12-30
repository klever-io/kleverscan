import { PropsWithChildren } from 'react';
import MultisignComponent from '@/components/MultsignComponent';
import { GetServerSideProps } from 'next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import nextI18nextConfig from '../../../next-i18next.config';

const MultiSign: React.FC<PropsWithChildren> = () => {
  return <MultisignComponent />;
};

export const getServerSideProps: GetServerSideProps = async ({
  locale = 'en',
}) => {
  const props = await serverSideTranslations(
    locale,
    ['common'],
    nextI18nextConfig,
    ['en'],
  );

  return { props };
};

export default MultiSign;
