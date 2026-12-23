import { CompactFilterBar } from '@/components/DataList/styles';
import Filter, { IFilter } from '@/components/Filter';
import {
  ITO_STATUSES,
  ItoStatus,
  readItoStatus,
} from '@/services/requests/ito/list';
import { setQueryAndRouter } from '@/utils';
import { useTranslation } from 'next-i18next';
import { useRouter } from 'next/router';
import React from 'react';

const ItoFilters: React.FC = () => {
  const router = useRouter();
  const { t } = useTranslation(['itos']);

  const labels: Record<ItoStatus, string> = {
    active: t('itos:Filters.Active', { defaultValue: 'Active' }),
    ended: t('itos:Filters.Ended', { defaultValue: 'Ended' }),
  };

  const filter: IFilter = {
    title: t('itos:Filters.Status', { defaultValue: 'Status' }),
    testId: 'ito-status',
    data: ITO_STATUSES,
    current: readItoStatus(router.query),
    hideAllOption: true,
    renderLabel: (value: string) => labels[value as ItoStatus] ?? value,
    onClick: (selected: string) => {
      const { status, active, page, ...rest } = router.query;
      setQueryAndRouter(
        selected === 'ended' ? { ...rest, status: 'ended' } : rest,
        router,
      );
    },
  };

  return (
    <CompactFilterBar>
      {router.isReady && <Filter {...filter} />}
    </CompactFilterBar>
  );
};

export default ItoFilters;
