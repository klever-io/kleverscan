import ExplorerLink from '@/components/ExplorerLink';
import { NUMBER_LOCALE } from '@/components/DataList/format';
import { BadgePill } from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import { useTranslation } from 'next-i18next';
import React, { useState } from 'react';
import {
  detailStatus,
  epochs,
  IEpochs,
  IParameterChange,
  parameterChanges,
  showsRecordedValues,
} from './figures';
import {
  DescriptionColumn,
  DescriptionText,
  FactLabel,
  FactRow,
  FactValue,
  FactValueRow,
  MutedNote,
  ParamHead,
  ParamRow,
  ParamTable,
  TextButton,
  WideFactRow,
} from './styles';

export interface IOverviewProps {
  loading: boolean;
  proposal?: Record<string, any>;
  overview?: unknown;
  currentParams?: unknown;
}

const NO_VALUE = '--';
const LONG_DESCRIPTION_CHARS = 200;
const LONG_DESCRIPTION_LINES = 4;

const grouped = (value: number | null): string =>
  value === null ? NO_VALUE : value.toLocaleString(NUMBER_LOCALE);

const isLong = (description: string): boolean =>
  description.length > LONG_DESCRIPTION_CHARS ||
  description.split('\n').length > LONG_DESCRIPTION_LINES;

const STATUS_LABELS = {
  active: 'Detail.StatusActive',
  approved: 'Detail.StatusApproved',
  denied: 'Detail.StatusDenied',
  unknown: 'Detail.StatusUnknown',
} as const;

const Description: React.FC<{ text: string }> = ({ text }) => {
  const { t } = useTranslation(['proposals']);
  const [expanded, setExpanded] = useState(false);
  const long = isLong(text);
  return (
    <DescriptionColumn>
      <DescriptionText $collapsed={long && !expanded}>{text}</DescriptionText>
      {long && (
        <TextButton
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
        >
          {expanded
            ? t('proposals:Detail.ShowLess')
            : t('proposals:Detail.ShowMore')}
        </TextButton>
      )}
    </DescriptionColumn>
  );
};

const Parameters: React.FC<{
  changes: IParameterChange[];
  recorded: boolean;
}> = ({ changes, recorded }) => {
  const { t } = useTranslation(['proposals']);
  if (changes.length === 0) {
    return <FactValue>{t('proposals:Detail.NoParameters')}</FactValue>;
  }
  return (
    <ParamTable role="table">
      <ParamRow role="row">
        <ParamHead role="columnheader">
          {t('proposals:Detail.ParameterName')}
        </ParamHead>
        <ParamHead role="columnheader">
          {t(
            recorded
              ? 'proposals:Detail.ParameterBefore'
              : 'proposals:Detail.ParameterCurrent',
          )}
        </ParamHead>
        <ParamHead role="columnheader">
          {t('proposals:Detail.ParameterProposed')}
        </ParamHead>
      </ParamRow>
      {changes.map(change => (
        <ParamRow role="row" key={change.index}>
          <span role="cell">{change.name}</span>
          <span role="cell">{change.current ?? NO_VALUE}</span>
          <span role="cell">{change.proposed ?? NO_VALUE}</span>
        </ParamRow>
      ))}
    </ParamTable>
  );
};

const Overview: React.FC<IOverviewProps> = ({
  loading,
  proposal,
  overview,
  currentParams,
}) => {
  const { t } = useTranslation(['proposals']);
  const label = (key: string) => <FactLabel>{t(`proposals:${key}`)}</FactLabel>;
  const bar = (width: string, height = '1.4rem') => (
    <Skeleton width={width} height={height} />
  );

  if (loading || !proposal) {
    return (
      <>
        <FactRow>
          {label('Detail.Proposal')}
          <FactValueRow>{bar('4rem')}</FactValueRow>
        </FactRow>
        <FactRow>
          {label('Detail.Status')}
          <FactValueRow>{bar('6rem')}</FactValueRow>
        </FactRow>
        <WideFactRow>
          {label('Detail.Proposer')}
          <FactValueRow>{bar('100%')}</FactValueRow>
        </WideFactRow>
        <WideFactRow>
          {label('Detail.Hash')}
          <FactValueRow>{bar('100%')}</FactValueRow>
        </WideFactRow>
        <FactRow>
          {label('Detail.CreatedEpoch')}
          <FactValueRow>{bar('4rem')}</FactValueRow>
        </FactRow>
        <FactRow>
          {label('Detail.EndingEpoch')}
          <FactValueRow>{bar('4rem')}</FactValueRow>
        </FactRow>
        <FactRow>
          {label('Detail.CurrentEpoch')}
          <FactValueRow>{bar('4rem')}</FactValueRow>
        </FactRow>
        <WideFactRow $start>
          {label('Detail.Parameters')}
          <FactValueRow>{bar('100%', '4.5rem')}</FactValueRow>
        </WideFactRow>
        <WideFactRow $start>
          {label('Detail.Description')}
          <FactValueRow>{bar('100%', '5.6rem')}</FactValueRow>
        </WideFactRow>
      </>
    );
  }

  const status = detailStatus(proposal.proposalStatus);
  const span: IEpochs = epochs(proposal, overview);
  const changes = parameterChanges(proposal, currentParams);
  const proposer =
    typeof proposal.proposer === 'string' ? proposal.proposer : '';
  const hash = typeof proposal.txHash === 'string' ? proposal.txHash : '';
  const description =
    typeof proposal.description === 'string' ? proposal.description : '';
  const id = Number(proposal.proposalId);

  return (
    <>
      <FactRow>
        {label('Detail.Proposal')}
        <FactValueRow>
          <FactValue>
            {Number.isFinite(id)
              ? `#${id.toLocaleString(NUMBER_LOCALE)}`
              : NO_VALUE}
          </FactValue>
        </FactValueRow>
      </FactRow>

      <FactRow>
        {label('Detail.Status')}
        <FactValueRow>
          <BadgePill $variant={status.variant}>
            {t(`proposals:${STATUS_LABELS[status.key]}`)}
          </BadgePill>
        </FactValueRow>
      </FactRow>

      <WideFactRow>
        {label('Detail.Proposer')}
        <FactValueRow>
          {proposer ? (
            <ExplorerLink type="account" value={proposer} />
          ) : (
            <FactValue>{NO_VALUE}</FactValue>
          )}
        </FactValueRow>
      </WideFactRow>

      <WideFactRow>
        {label('Detail.Hash')}
        <FactValueRow>
          {hash ? (
            <ExplorerLink type="transaction" value={hash} />
          ) : (
            <FactValue>{NO_VALUE}</FactValue>
          )}
        </FactValueRow>
      </WideFactRow>

      <FactRow>
        {label('Detail.CreatedEpoch')}
        <FactValueRow>
          <FactValue>{grouped(span.created)}</FactValue>
        </FactValueRow>
      </FactRow>

      <FactRow>
        {label('Detail.EndingEpoch')}
        <FactValueRow>
          <FactValue>{grouped(span.ending)}</FactValue>
          {span.endsThisEpoch && (
            <MutedNote>{t('proposals:Detail.EndsThisEpoch')}</MutedNote>
          )}
        </FactValueRow>
      </FactRow>

      <FactRow>
        {label('Detail.CurrentEpoch')}
        <FactValueRow>
          <FactValue>{grouped(span.current)}</FactValue>
        </FactValueRow>
      </FactRow>

      <WideFactRow $start>
        {label('Detail.Parameters')}
        <FactValueRow>
          <Parameters
            changes={changes}
            recorded={showsRecordedValues(proposal)}
          />
        </FactValueRow>
      </WideFactRow>

      <WideFactRow $start>
        {label('Detail.Description')}
        <FactValueRow>
          {description ? (
            <Description key={proposal.proposalId} text={description} />
          ) : (
            <FactValue>{t('proposals:Detail.NoDescription')}</FactValue>
          )}
        </FactValueRow>
      </WideFactRow>
    </>
  );
};

export default Overview;
