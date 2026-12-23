import { HashComponent } from '@/components/Contract';
import Title from '@/components/Layout/Title';
import CardFailure from '@/components/ProposalDetail/CardFailure';
import { parseProposalNumber } from '@/components/ProposalDetail/figures';
import Overview from '@/components/ProposalDetail/Overview';
import {
  FactsCard,
  SectionBar,
  SectionLabel,
} from '@/components/ProposalDetail/styles';
import VotePanel from '@/components/ProposalDetail/VotePanel';
import Voters from '@/components/ProposalDetail/Voters';
import Votes from '@/components/ProposalDetail/Votes';
import {
  dataNetworkParams,
  dataOverviewCall,
} from '@/services/requests/proposals';
import {
  fetchProposal,
  ProposalFetch,
} from '@/services/requests/proposals/detail';
import { Container, Header } from '@/styles/common';
import { useQuery } from '@tanstack/react-query';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import React, { useEffect, useState } from 'react';
import nextI18nextConfig from '../../../next-i18next.config';

interface IProposalPageProps {
  number: number;
  proposal: Record<string, any> | null;
}

const PROPOSAL_STALE_MS = 30000;

type LoadedProposal = Exclude<ProposalFetch, { status: 'error' }>;

const withoutNumber = (hashes: Record<number, string>, number: number) => {
  const rest = { ...hashes };
  delete rest[number];
  return rest;
};

const ProposalDetails: React.FC<IProposalPageProps> = ({
  number,
  proposal: initialProposal,
}) => {
  const { t } = useTranslation(['common', 'proposals']);
  const [hashes, setHashes] = useState<Record<number, string>>({});
  const [shownNumber, setShownNumber] = useState(number);

  // _app renders this page without a key: leaving a proposal drops its hash,
  // and a vote that settles later is filed under the number it was cast on.
  if (shownNumber !== number) {
    setShownNumber(number);
    setHashes(current => withoutNumber(current, shownNumber));
  }
  const txHash = hashes[number] ?? null;
  const showHash = (votedNumber: number, hash: string) =>
    setHashes(current => ({ ...current, [votedNumber]: hash }));
  const closeHash = () => setHashes(current => withoutNumber(current, number));

  const {
    data: result,
    refetch,
    isFetching,
    isError,
  } = useQuery<LoadedProposal>({
    queryKey: ['proposalDetail', number],
    // Thrown, so a failed refetch keeps the loaded proposal and gets retried.
    queryFn: async () => {
      const fetched = await fetchProposal(number);
      if (fetched.status === 'error') {
        throw new Error('The proposal request failed.');
      }
      return fetched;
    },
    initialData: initialProposal
      ? { status: 'ok', proposal: initialProposal }
      : undefined,
    staleTime: PROPOSAL_STALE_MS,
  });
  const { data: overview } = useQuery({
    queryKey: ['proposalOverview'],
    // react-query rejects undefined as data, which a failed call answers.
    queryFn: async () => (await dataOverviewCall()) ?? null,
  });
  const { data: params } = useQuery({
    queryKey: ['networkParameters'],
    queryFn: dataNetworkParams,
  });

  useEffect(() => {
    if (txHash) {
      window.scrollTo(0, 0);
    }
  }, [txHash]);

  const proposal = result?.status === 'ok' ? result.proposal : undefined;
  const loading = !proposal && (isFetching || (!result && !isError));
  const failed = !loading && !proposal;
  const retry = () => {
    refetch();
  };

  return (
    <Container>
      <Header>
        <Title
          route={'/proposals'}
          title={t('common:Titles.Proposal Details')}
        />
      </Header>
      {txHash && <HashComponent hash={txHash} setHash={closeHash} />}

      <FactsCard aria-label={t('proposals:Detail.Overview')}>
        <SectionBar>
          <SectionLabel>{t('proposals:Detail.Overview')}</SectionLabel>
        </SectionBar>
        {failed ? (
          <CardFailure onRetry={retry} />
        ) : (
          <Overview
            loading={loading}
            proposal={proposal}
            overview={overview}
            currentParams={params}
          />
        )}
      </FactsCard>

      <FactsCard aria-label={t('proposals:Detail.Votes')}>
        <SectionBar>
          <SectionLabel>{t('proposals:Detail.Votes')}</SectionLabel>
        </SectionBar>
        {failed ? (
          <CardFailure onRetry={retry} />
        ) : (
          <Votes
            loading={loading}
            status={proposal?.proposalStatus}
            proposal={proposal}
          >
            <VotePanel
              proposalId={number}
              status={proposal?.proposalStatus}
              onBroadcast={showHash}
            />
          </Votes>
        )}
      </FactsCard>

      <Voters proposalNumber={number} />
    </Container>
  );
};

export const getServerSideProps: GetServerSideProps<
  IProposalPageProps
> = async ({ params, locale = 'en' }) => {
  const number = parseProposalNumber(params?.number);
  if (number === null) return { notFound: true };

  const fetched = await fetchProposal(number);
  if (fetched.status === 'missing') return { notFound: true };

  const translations = await serverSideTranslations(
    locale,
    ['common', 'proposals', 'table'],
    nextI18nextConfig,
    ['en'],
  );

  return {
    props: {
      ...translations,
      number,
      proposal: fetched.status === 'ok' ? fetched.proposal : null,
    },
  };
};

export default ProposalDetails;
