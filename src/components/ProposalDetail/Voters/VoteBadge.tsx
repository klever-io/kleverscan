import { BadgePill } from '@/components/DataList/styles';
import { useTranslation } from 'next-i18next';
import React from 'react';

const VoteBadge: React.FC<{ vote: 'yes' | 'no' }> = ({ vote }) => {
  const { t } = useTranslation(['proposals']);
  return (
    <BadgePill $variant={vote === 'yes' ? 'success' : 'danger'}>
      {vote === 'yes' ? t('proposals:Detail.Yes') : t('proposals:Detail.No')}
    </BadgePill>
  );
};

export default VoteBadge;
