import { ROW_LAYOUT_MIN_WIDTH } from '@/components/DataList/layout';
import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import Table, { ITable } from '@/components/Table';
import { requestProposals } from '@/services/requests/proposals';
import { useRouter } from 'next/router';
import React from 'react';
import { PROPOSAL_COLUMNS, RIGHT_ALIGNED_COLUMNS } from './columns';
import ProposalsFilters from './Filters';
import ProposalsMobileCard from './MobileCard';
import { proposalRowSections } from './rows';
import { ProposalsTableWrapper } from './styles';

const ProposalsTab: React.FC = () => {
  const router = useRouter();
  const header = useColumnHeaders(PROPOSAL_COLUMNS);

  const tableProps: ITable = {
    type: 'proposals',
    header,
    rowSections: proposalRowSections,
    dataName: 'proposals',
    request: (page, limit) => requestProposals(page, limit, router),
    Filters: ProposalsFilters,
    MobileCard: ProposalsMobileCard,
    singleLineSkeleton: true,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
    cardBreakpoint: ROW_LAYOUT_MIN_WIDTH,
  };

  return (
    <ProposalsTableWrapper>
      <Table {...tableProps} />
    </ProposalsTableWrapper>
  );
};

export default ProposalsTab;
