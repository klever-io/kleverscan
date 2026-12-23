import { IVoterRow } from '@/components/ProposalDetail/figures';
import { AddressLink, MobileListCard } from '@/components/DataList/styles';
import { Mono } from '@/styles/common';
import { parseAddress } from '@/utils/parseValues';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { VoterMetaGrid, VoterTopRow } from '../styles';
import VoteBadge from './VoteBadge';

const VotersMobileCard: React.FC<{ item: IVoterRow; index: number }> = ({
  item,
  index,
}) => {
  const { t } = useTranslation(['proposals']);
  return (
    <MobileListCard data-testid={`table-row-${index}`}>
      <VoterTopRow>
        <AddressLink href={`/account/${item.address}`} title={item.address}>
          <Mono>{parseAddress(item.address, 14)}</Mono>
        </AddressLink>
        <VoteBadge vote={item.vote} />
      </VoterTopRow>

      <VoterMetaGrid>
        <div>
          <dt>{t('proposals:Detail.ColPower')}</dt>
          <dd>{`${item.amount} KFI`}</dd>
        </div>
        <div>
          <dt>{t('proposals:Detail.ColShare')}</dt>
          <dd>{item.share}</dd>
        </div>
        <div>
          <dt>{t('proposals:Detail.ColDate')}</dt>
          <dd>{item.date}</dd>
        </div>
      </VoterMetaGrid>
    </MobileListCard>
  );
};

export default VotersMobileCard;
