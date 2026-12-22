import Title from '@/components/Layout/Title';
import MarketplaceFacts, {
  IMarketplaceFacts,
} from '@/components/MarketplaceDetail/Facts';
import MarketplaceOrders from '@/components/MarketplaceDetail/Orders';
import { getMarketplace } from '@/services/requests/marketplace';
import { Container, Header } from '@/styles/common';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import React from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

const MarketplaceDetails: React.FC<IMarketplaceFacts> = props => {
  const { t } = useTranslation(['marketPlaces']);

  return (
    <Container>
      <Header>
        <Title title={t('marketPlaces:Detail.Title')} route="/marketplaces" />
      </Header>
      <MarketplaceFacts {...props} />
      <MarketplaceOrders marketplaceId={props.id} />
    </Container>
  );
};

export const getServerSideProps: GetServerSideProps<
  IMarketplaceFacts
> = async ({ params, locale = 'en' }) => {
  const redirectProps = { redirect: { destination: '/404', permanent: false } };
  const marketplaceId = params?.marketplace;

  if (typeof marketplaceId !== 'string' || marketplaceId.length !== 16) {
    return redirectProps;
  }

  const marketplaceResponse = await getMarketplace(marketplaceId, 1);
  const marketplace = marketplaceResponse?.data?.assets;

  if (!marketplace) {
    return redirectProps;
  }

  const translations = await serverSideTranslations(
    locale,
    ['common', 'marketPlaces', 'table'],
    nextI18nextConfig,
    ['en'],
  );

  return {
    props: {
      ...translations,
      id: marketplace.id,
      name: marketplace.name ?? null,
      ownerAddress: marketplace.ownerAddress,
      referralAddress: marketplace.referralAddress ?? null,
      referralPercentage: marketplace.referralPercentage ?? null,
    },
  };
};

export default MarketplaceDetails;
