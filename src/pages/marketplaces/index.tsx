import { Marketplaces as Icon } from '@/assets/title-icons';
import Title from '@/components/Layout/Title';
import MarketplacesList from '@/components/MarketplacesList/List';
import MarketplacesSummary from '@/components/MarketplacesList/Summary';
import { Container, Header } from '@/styles/common';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import React, { PropsWithChildren } from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

const Marketplaces: React.FC<PropsWithChildren> = () => {
  const { t } = useTranslation(['marketPlaces']);

  return (
    <Container>
      <Header>
        <Title title={t('marketPlaces:Marketplaces')} Icon={Icon} />
      </Header>

      <MarketplacesSummary />

      <MarketplacesList />
    </Container>
  );
};

export const getServerSideProps: GetServerSideProps = async ({
  locale = 'en',
}) => {
  const props = await serverSideTranslations(
    locale,
    ['common', 'marketPlaces', 'table'],
    nextI18nextConfig,
    ['en'],
  );

  return { props };
};

export default Marketplaces;
