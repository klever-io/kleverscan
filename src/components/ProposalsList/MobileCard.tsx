import { MobileBarRow, MobileTopRow } from '@/components/DataList/styles';
import ExplainedBadge from '@/components/DataList/ExplainedBadge';
import { NUMBER_LOCALE } from '@/components/DataList/format';
import { IProposal } from '@/types/proposals';
import { useTranslation } from 'next-i18next';
import React from 'react';
import {
  ApprovalCell,
  ParametersCell,
  ProposerCell,
  useStatusLabels,
} from './cells';
import { PROPOSAL_COLUMNS, ProposalColumnKey } from './columns';
import {
  approvalShare,
  totalStakedLabel,
  descriptionLine,
  endEpoch,
  parameterNames,
  proposalStatus,
  yesVotesLabel,
} from './figures';
import { fullFirstLine } from './firstLine';
import { startEpoch } from './rows';
import {
  MobileDescription,
  MobileMetaGrid,
  MobileOpenValue,
  ProposalNumberLink,
  ProposalCard,
  Raised,
} from './styles';

type CardColumnKey = 'yesVotes' | 'proposer' | 'parameters';
const COLUMN_BY_KEY = Object.fromEntries(
  PROPOSAL_COLUMNS.map(column => [column.key, column]),
) as Record<ProposalColumnKey, (typeof PROPOSAL_COLUMNS)[number]>;

interface IProposalsMobileCardProps {
  item: IProposal;
  index: number;
}

const epochText = (value: number | null): string =>
  value === null ? '--' : value.toLocaleString(NUMBER_LOCALE);

const ProposalsMobileCard: React.FC<IProposalsMobileCardProps> = ({
  item,
  index,
}) => {
  const { t } = useTranslation(['proposals']);
  const labels = useStatusLabels();
  const label = (key: CardColumnKey): string =>
    t(COLUMN_BY_KEY[key].i18nKey, { defaultValue: COLUMN_BY_KEY[key].header });

  const status = proposalStatus(item.proposalStatus);
  const line = descriptionLine(item.description);
  const names = parameterNames(item);

  return (
    <ProposalCard data-testid={`table-row-${index}`}>
      <MobileTopRow>
        <ProposalNumberLink
          href={`/proposal/${item.proposalId}`}
          title={line === '' ? undefined : fullFirstLine(item.description)}
          data-testid="proposal-link"
        >
          #{item.proposalId}
        </ProposalNumberLink>
        <Raised>
          <ExplainedBadge
            msg={labels[status.key].info}
            variant={status.variant}
          >
            {labels[status.key].label}
          </ExplainedBadge>
        </Raised>
      </MobileTopRow>

      <MobileDescription
        title={line === '' ? undefined : fullFirstLine(item.description)}
      >
        {line === ''
          ? t('proposals:List.NoDescription', {
              defaultValue: 'No description',
            })
          : line}
      </MobileDescription>

      <MobileBarRow>
        <ApprovalCell
          share={approvalShare(item)}
          staked={totalStakedLabel(item)}
        />
      </MobileBarRow>

      <MobileMetaGrid>
        <div>
          <dt>{label('yesVotes')}</dt>
          <dd>{`${yesVotesLabel(item)} KFI`}</dd>
        </div>
        <div>
          <dt>{t('proposals:List.Epochs', { defaultValue: 'Epochs' })}</dt>
          <dd>
            {t('proposals:List.EpochRange', {
              defaultValue: '{{start}} to {{end}}',
              start: epochText(startEpoch(item)),
              end: epochText(endEpoch(item)),
            })}
          </dd>
        </div>
        <div>
          <dt>{label('proposer')}</dt>
          <MobileOpenValue>
            <ProposerCell proposer={item.proposer} />
          </MobileOpenValue>
        </div>
        <div>
          <dt>{label('parameters')}</dt>
          <MobileOpenValue>
            <ParametersCell names={names} />
          </MobileOpenValue>
        </div>
      </MobileMetaGrid>
    </ProposalCard>
  );
};

export default ProposalsMobileCard;
