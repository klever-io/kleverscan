import { Accounts as Icon } from '@/assets/title-icons';
import { MARKETPLACES_ROW_MIN_WIDTH } from '@/components/MarketplacesList/styles';
import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import Title from '@/components/Layout/Title';
import {
  MARKETPLACE_COLUMNS,
  RIGHT_ALIGNED_COLUMNS,
} from '@/components/MarketplacesList/columns';
import MarketplacesMobileCard from '@/components/MarketplacesList/MobileCard';
import MarketplacesMobileCardSkeleton from '@/components/MarketplacesList/MobileCardSkeleton';
import { marketplaceRowSections } from '@/components/MarketplacesList/rows';
import { MarketplacesTableWrapper } from '@/components/MarketplacesList/styles';
import MarketplacesSummary from '@/components/MarketplacesList/Summary';
import Table, { ITable } from '@/components/Table';
import { marketplacesListCall } from '@/services/requests/marketplace';
import { Container, Header } from '@/styles/common';
import { IMarketplace } from '@/types/marketplaces';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import React, { PropsWithChildren } from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

const SKELETON_WIDTHS = ['60%', '72%', '75%', '65%', '35%', '25%'];

const Marketplaces: React.FC<PropsWithChildren> = () => {
  const { t } = useTranslation(['marketPlaces']);
  const header = useColumnHeaders(MARKETPLACE_COLUMNS);

  const tableProps: ITable = {
    type: 'marketplaces',
    header,
    rowSections: (marketplace: IMarketplace | string) =>
      marketplaceRowSections(marketplace),
    dataName: 'marketplaces',
    request: (page, limit) => marketplacesListCall(page, limit),
    MobileCard: MarketplacesMobileCard,
    MobileCardSkeleton: MarketplacesMobileCardSkeleton,
    singleLineSkeleton: true,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
    skeletonWidths: SKELETON_WIDTHS,
    cardBreakpoint: MARKETPLACES_ROW_MIN_WIDTH,
  };

  return (
    <Container>
      <Header>
        <Title title={t('marketPlaces:Marketplaces')} Icon={Icon} />
      </Header>

      <MarketplacesSummary />

      <MarketplacesTableWrapper>
        <Table {...tableProps} />
      </MarketplacesTableWrapper>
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
