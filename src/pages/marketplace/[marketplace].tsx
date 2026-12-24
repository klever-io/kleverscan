import Title from '@/components/Layout/Title';
import MarketplaceFacts, {
  IMarketplaceFacts,
} from '@/components/MarketplaceDetail/Facts';
import MarketplaceOrders from '@/components/MarketplaceDetail/Orders';
import MarketplaceUnavailable from '@/components/MarketplaceDetail/Unavailable';
import { marketplaceLookup } from '@/services/requests/marketplace';
import { Container, Header } from '@/styles/common';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import React from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

type IMarketplacePageProps =
  | ({ unavailable?: false } & IMarketplaceFacts)
  | { unavailable: true };

const MarketplaceDetails: React.FC<IMarketplacePageProps> = props => {
  const { t } = useTranslation(['marketPlaces']);

  return (
    <Container>
      <Header>
        <Title title={t('marketPlaces:Detail.Title')} route="/marketplaces" />
      </Header>
      {props.unavailable ? (
        <MarketplaceUnavailable />
      ) : (
        <>
          <MarketplaceFacts {...props} />
          <MarketplaceOrders marketplaceId={props.id} />
        </>
      )}
    </Container>
  );
};

export const getServerSideProps: GetServerSideProps<
  IMarketplacePageProps
> = async ({ params, locale = 'en', res }) => {
  const redirectProps = { redirect: { destination: '/404', permanent: false } };
  const marketplaceId = params?.marketplace;

  if (typeof marketplaceId !== 'string' || marketplaceId.length !== 16) {
    return redirectProps;
  }

  const lookup = await marketplaceLookup(marketplaceId);

  if (lookup.status === 'missing') {
    return redirectProps;
  }

  const translations = await serverSideTranslations(
    locale,
    ['common', 'marketPlaces', 'table'],
    nextI18nextConfig,
    ['en'],
  );

  if (lookup.status === 'unavailable') {
    res.statusCode = 503;
    return { props: { ...translations, unavailable: true } };
  }

  const { marketplace } = lookup;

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
