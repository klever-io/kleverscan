import { CompactFilterBar } from '@/components/DataList/styles';
import Filter from '@/components/Filter';
import { setQueryAndRouter } from '@/utils';
import { NextParsedUrlQuery } from 'next/dist/server/request-meta';
import { useTranslation } from 'next-i18next';
import { useRouter } from 'next/router';
import React from 'react';

type VoteChoice = 'yes' | 'no';

const CHOICES: VoteChoice[] = ['yes', 'no'];

/** Reads the `vote` query value: only the exact string `no` is no. */
export const voteChoice = (raw: unknown): VoteChoice =>
  raw === 'no' ? 'no' : 'yes';

const VoterFilter: React.FC = () => {
  const router = useRouter();
  const { t } = useTranslation(['proposals']);

  const select = (selected: string): void => {
    const updated: NextParsedUrlQuery = {
      ...router.query,
      vote: voteChoice(selected),
    };
    // Yes and No page apart; no `page` reads as page 1.
    delete updated.page;
    setQueryAndRouter(updated, router);
  };

  return (
    <CompactFilterBar>
      <Filter
        title={t('proposals:Detail.VoteFilter')}
        testId="vote-type"
        data={CHOICES}
        current={voteChoice(router.query.vote)}
        hideAllOption
        renderLabel={(value: string) =>
          value === 'yes' ? t('proposals:Detail.Yes') : t('proposals:Detail.No')
        }
        onClick={select}
      />
    </CompactFilterBar>
  );
};

export default VoterFilter;
