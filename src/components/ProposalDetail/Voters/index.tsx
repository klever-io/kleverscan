import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import Table, { ITable } from '@/components/Table';
import { requestVoters } from '@/services/requests/proposals/detail';
import { useTranslation } from 'next-i18next';
import { useRouter } from 'next/router';
import React, { useMemo } from 'react';
import { VotersSection, VotersHeading, VotersTableWrapper } from '../styles';
import { RIGHT_ALIGNED_COLUMNS, VOTER_COLUMNS } from './columns';
import VoterFilter, { voteChoice } from './Filter';
import VotersMobileCard from './MobileCard';
import { voterRowSections } from './rows';

const VOTE_TYPE = { yes: 0, no: 1 } as const;

const Voters: React.FC<{ proposalNumber: number }> = ({ proposalNumber }) => {
  const { t } = useTranslation(['proposals']);
  const router = useRouter();
  const header = useColumnHeaders(VOTER_COLUMNS);
  const voteType = VOTE_TYPE[voteChoice(router.query.vote)];

  const request = useMemo(
    () => requestVoters(proposalNumber, voteType),
    [proposalNumber, voteType],
  );

  const tableProps: ITable = {
    type: 'votes',
    header,
    rowSections: voterRowSections,
    dataName: 'voters',
    request: request as ITable['request'],
    Filters: VoterFilter,
    MobileCard: VotersMobileCard,
    singleLineSkeleton: true,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
  };

  return (
    <VotersSection aria-label={t('proposals:Detail.Voters')}>
      <VotersHeading>{t('proposals:Detail.Voters')}</VotersHeading>
      <VotersTableWrapper>
        <Table {...tableProps} />
      </VotersTableWrapper>
    </VotersSection>
  );
};

export default Voters;
