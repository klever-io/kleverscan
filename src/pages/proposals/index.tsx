import { Proposals as Icon } from '@/assets/title-icons';
import Title from '@/components/Layout/Title';
import NetworkParamsTab from '@/components/NetworkParamsList/NetworkParamsTab';
import ProposalsTab from '@/components/ProposalsList/ProposalsTab';
import { ProposalsPageContainer } from '@/components/ProposalsList/styles';
import ProposalsSummary from '@/components/ProposalsList/Summary';
import {
  queryForTab,
  tabFromQuery,
  type ProposalsTab as TabKey,
} from '@/components/ProposalsList/tabState';
import Tabs, { ITabs } from '@/components/Tabs';
import { Header } from '@/styles/common';
import { setQueryAndRouter } from '@/utils';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, ReactNode } from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

const TAB_ORDER: TabKey[] = ['proposals', 'parameters'];

const Proposals: React.FC<PropsWithChildren> = () => {
  const { t } = useTranslation(['common', 'proposals']);
  const router = useRouter();

  // Null until the router has read the address bar: no tab painted on a guess.
  const activeTab: TabKey | null = router.isReady
    ? tabFromQuery(router.query.tab)
    : null;

  const tabProps: ITabs = {
    headers: [t('common:Titles.Proposals'), t('proposals:NetworkParameters')],
    selectedIndex: activeTab === null ? -1 : TAB_ORDER.indexOf(activeTab),
    onClick: (_header, index) =>
      setQueryAndRouter(queryForTab(router.query, TAB_ORDER[index]), router),
  };

  // Elements, not a component defined in render: a new identity remounts the tab.
  const renderSelectedTab = (): ReactNode => {
    switch (activeTab) {
      case 'proposals':
        return <ProposalsTab />;
      case 'parameters':
        return <NetworkParamsTab />;
      default:
        return null;
    }
  };

  return (
    <ProposalsPageContainer>
      <Header>
        <Title title={t('common:Titles.Proposals')} Icon={Icon} />
      </Header>

      <ProposalsSummary />

      <Tabs {...tabProps}>{renderSelectedTab()}</Tabs>
    </ProposalsPageContainer>
  );
};

export const getServerSideProps: GetServerSideProps = async ({
  locale = 'en',
}) => {
  const props = await serverSideTranslations(
    locale,
    ['common', 'proposals', 'table'],
    nextI18nextConfig,
    ['en'],
  );

  return { props };
};

export default Proposals;
