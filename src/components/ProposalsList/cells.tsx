import CopyAction from '@/components/DataList/CopyAction';
import ExplainedBadge from '@/components/DataList/ExplainedBadge';
import { AddressLink, VisuallyHidden } from '@/components/DataList/styles';
import Tooltip from '@/components/Tooltip';
import { parseAddress } from '@/utils/parseValues';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { ProposalStatusKey, approvalFillWidth } from './figures';
import {
  ApprovalBar,
  ApprovalCellRow,
  ApprovalFill,
  ApprovalTrack,
  ApprovalValue,
  DescriptionText,
  MoreChip,
  ParameterCell,
  ParameterName,
  ProposalIdentity,
  ProposalNumberLink,
  Raised,
  RowLinkOverlay,
  ThresholdMark,
} from './styles';

const PASS_THRESHOLD = 50;

export const useStatusLabels = (): Record<
  ProposalStatusKey,
  { label: string; info: string }
> => {
  const { t } = useTranslation(['proposals']);
  return {
    active: {
      label: t('proposals:List.StatusActive', { defaultValue: 'Active' }),
      info: t('proposals:List.StatusActiveInfo', {
        defaultValue: 'Voting is still open for this proposal.',
      }),
    },
    approved: {
      label: t('proposals:List.StatusApproved', { defaultValue: 'Approved' }),
      info: t('proposals:List.StatusApprovedInfo', {
        defaultValue:
          'This proposal passed and its changes apply to the network parameters.',
      }),
    },
    denied: {
      label: t('proposals:List.StatusDenied', { defaultValue: 'Denied' }),
      info: t('proposals:List.StatusDeniedInfo', {
        defaultValue: 'This proposal did not reach the votes it needed.',
      }),
    },
    unknown: {
      label: t('proposals:List.StatusUnknown', { defaultValue: 'Unknown' }),
      info: t('proposals:List.StatusUnknownInfo', {
        defaultValue: 'The status of this proposal is not recognised.',
      }),
    },
  };
};

interface IProposalCellProps {
  proposalId: number;
  line: string;
  title?: string;
}

export const ProposalCell: React.FC<IProposalCellProps> = ({
  proposalId,
  line,
  title,
}) => {
  const { t } = useTranslation(['proposals']);
  const empty = line === '';
  const shown = empty
    ? t('proposals:List.NoDescription', { defaultValue: 'No description' })
    : line;

  return (
    <ProposalIdentity>
      <ProposalNumberLink
        href={`/proposal/${proposalId}`}
        title={empty ? undefined : title || line}
        data-testid="proposal-link"
      >
        #{proposalId}
      </ProposalNumberLink>
      <DescriptionText $empty={empty} title={empty ? undefined : title || line}>
        {shown}
      </DescriptionText>
    </ProposalIdentity>
  );
};

interface IStatusCellProps {
  statusKey: ProposalStatusKey;
  variant: 'accent' | 'success' | 'danger' | 'neutral';
}

export const StatusCell: React.FC<IStatusCellProps> = ({
  statusKey,
  variant,
}) => {
  const labels = useStatusLabels();
  const { label, info } = labels[statusKey];
  return (
    <Raised>
      <ExplainedBadge msg={info} variant={variant}>
        {label}
      </ExplainedBadge>
    </Raised>
  );
};

export const ProposerCell: React.FC<{ proposer: string }> = ({ proposer }) => {
  const { t } = useTranslation(['proposals']);
  return (
    <Raised $gap>
      <AddressLink href={`/account/${proposer}`} title={proposer}>
        {parseAddress(proposer, 12)}
      </AddressLink>
      <CopyAction
        value={proposer}
        label={t('proposals:List.CopyProposer')}
        announcement={t('proposals:List.ProposerCopied')}
      />
    </Raised>
  );
};

/** Covers one cell with a link to the proposal. The number link is the one
 *  assistive tech and the keyboard get; these only widen the click target. */
export const RowLink: React.FC<{ proposalId: number; title?: string }> = ({
  proposalId,
  title,
}) => (
  <RowLinkOverlay
    href={`/proposal/${proposalId}`}
    title={title}
    aria-hidden="true"
    tabIndex={-1}
    data-testid="row-link"
  />
);

export const ApprovalRowLink: React.FC<{
  proposalId: number;
  share: number | null;
}> = ({ proposalId, share }) => {
  const { t } = useTranslation(['proposals']);
  return (
    <RowLink
      proposalId={proposalId}
      title={
        share === null
          ? t('proposals:List.ApprovalNoData', {
              defaultValue: 'No staking data for this proposal',
            })
          : undefined
      }
    />
  );
};

export const ApprovalCell: React.FC<{
  share: number | null;
  staked?: string | null;
}> = ({ share, staked }) => {
  const { t } = useTranslation(['proposals']);

  if (share === null) {
    return (
      <ApprovalCellRow
        title={t('proposals:List.ApprovalNoData', {
          defaultValue: 'No staking data for this proposal',
        })}
      >
        <ApprovalBar>
          <ApprovalTrack aria-hidden="true" />
        </ApprovalBar>
        <ApprovalValue>--</ApprovalValue>
      </ApprovalCellRow>
    );
  }

  const text = share.toFixed(2);
  const width = approvalFillWidth(share);
  const label = t('proposals:List.ApprovalAria', {
    defaultValue: '{{share}}% of staked KFI voted yes, 50% needed',
    share: text,
  });

  const stakedTip = staked
    ? t('proposals:List.TotalStakedTip', {
        defaultValue: 'Total staked: {{amount}} KFI',
        amount: staked,
      })
    : '';

  return (
    <ApprovalCellRow>
      <ApprovalBar>
        <ApprovalTrack role="img" aria-label={label}>
          {width > 0 && (
            <ApprovalFill
              data-testid="approval-fill"
              $passed={share >= PASS_THRESHOLD}
              style={{ width: `${width}%` }}
            />
          )}
        </ApprovalTrack>
        <ThresholdMark aria-hidden="true" />
      </ApprovalBar>
      {stakedTip ? (
        <Raised>
          <Tooltip msg={stakedTip} focusable>
            <ApprovalValue>
              {`${text}%`}
              <VisuallyHidden>{`, ${stakedTip}`}</VisuallyHidden>
            </ApprovalValue>
          </Tooltip>
        </Raised>
      ) : (
        <ApprovalValue>{`${text}%`}</ApprovalValue>
      )}
    </ApprovalCellRow>
  );
};

export const ParametersCell: React.FC<{ names: string[] }> = ({ names }) => {
  if (names.length === 0) return <>--</>;
  const [first, ...rest] = names;

  return (
    <ParameterCell>
      <ParameterName title={first}>{first}</ParameterName>
      {rest.length > 0 && (
        <Raised>
          <Tooltip msg={names.join('\n')} focusable>
            <MoreChip>
              {`+${rest.length}`}
              <VisuallyHidden>{`, ${names.join(', ')}`}</VisuallyHidden>
            </MoreChip>
          </Tooltip>
        </Raised>
      )}
    </ParameterCell>
  );
};
