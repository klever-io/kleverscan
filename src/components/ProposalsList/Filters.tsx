import { CompactFilterBar } from '@/components/DataList/styles';
import Filter, { IFilter } from '@/components/Filter';
import { setQueryAndRouter } from '@/utils';
import { NextParsedUrlQuery } from 'next/dist/server/request-meta';
import { useTranslation } from 'next-i18next';
import { useRouter } from 'next/router';
import React from 'react';

const ALL_VALUE = 'All';

const STATUS_VALUES = [
  'ActiveProposal',
  'ApprovedProposal',
  'DeniedProposal',
] as const;

type StatusValue = (typeof STATUS_VALUES)[number];

const isStatus = (value: unknown): value is StatusValue =>
  typeof value === 'string' &&
  (STATUS_VALUES as readonly string[]).includes(value);

const ProposalsFilters: React.FC = () => {
  const router = useRouter();
  const { t } = useTranslation(['proposals']);

  const labels: Record<string, string> = {
    [ALL_VALUE]: t('proposals:Filters.All', { defaultValue: 'All' }),
    ActiveProposal: t('proposals:Filters.Active', { defaultValue: 'Active' }),
    ApprovedProposal: t('proposals:Filters.Approved', {
      defaultValue: 'Approved',
    }),
    DeniedProposal: t('proposals:Filters.Denied', { defaultValue: 'Denied' }),
  };

  const select = (selected: string): void => {
    const updated: NextParsedUrlQuery = { ...router.query };
    if (isStatus(selected)) {
      updated.status = selected;
    } else {
      delete updated.status;
    }
    // A narrower set has fewer pages; no `page` reads as page 1.
    delete updated.page;
    setQueryAndRouter(updated, router);
  };

  const filters: IFilter[] = [
    {
      title: t('proposals:Filters.Status', { defaultValue: 'Status' }),
      testId: 'proposal-status',
      data: [...STATUS_VALUES],
      current: isStatus(router.query.status) ? router.query.status : undefined,
      inputType: 'button',
      isHiddenInput: false,
      renderLabel: (value: string) => labels[value] ?? value,
      onClick: select,
    },
  ];

  return (
    <CompactFilterBar>
      {router.isReady &&
        filters.map(filter => <Filter key={filter.testId} {...filter} />)}
    </CompactFilterBar>
  );
};

export default ProposalsFilters;
