import { NUMBER_LOCALE } from '@/components/DataList/format';
import { AmountPrimary, NumericCell } from '@/components/DataList/styles';
import { IRowSection } from '@/types/index';
import { IProposal } from '@/types/proposals';
import React from 'react';
import {
  ApprovalCell,
  ApprovalRowLink,
  ParametersCell,
  ProposalCell,
  ProposerCell,
  RowLink,
  StatusCell,
} from './cells';
import { fullFirstLine } from './firstLine';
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

export const COLUMN_LAYOUT: IRowSection[] = PROPOSAL_COLUMNS.map(column => ({
  element: () => null,
  span: column.span ?? 1,
  width: column.width,
}));

const epochText = (value: number | null): string =>
  value === null ? '--' : value.toLocaleString(NUMBER_LOCALE);

export const startEpoch = (proposal: {
  epochStart?: unknown;
}): number | null =>
  typeof proposal.epochStart === 'number' &&
  Number.isFinite(proposal.epochStart)
    ? proposal.epochStart
    : null;

export const proposalRowSections = (
  proposal: IProposal | string,
): IRowSection[] => {
  // The shared table also calls this with the header string to read widths.
  if (typeof proposal !== 'object' || proposal === null) return COLUMN_LAYOUT;

  const status = proposalStatus(proposal.proposalStatus);
  const share = approvalShare(proposal);
  const names = parameterNames(proposal);

  const cells: Record<ProposalColumnKey, IRowSection['element']> = {
    proposal: () => (
      <ProposalCell
        proposalId={proposal.proposalId}
        line={descriptionLine(proposal.description)}
        title={fullFirstLine(proposal.description)}
      />
    ),
    status: () => (
      <StatusCell statusKey={status.key} variant={status.variant} />
    ),
    proposer: () => <ProposerCell proposer={proposal.proposer} />,
    startEpoch: () => (
      <AmountPrimary>
        <NumericCell>{epochText(startEpoch(proposal))}</NumericCell>
      </AmountPrimary>
    ),
    endEpoch: () => (
      <AmountPrimary>
        <NumericCell>{epochText(endEpoch(proposal))}</NumericCell>
      </AmountPrimary>
    ),
    yesVotes: () => (
      <AmountPrimary>
        <NumericCell>{`${yesVotesLabel(proposal)} KFI`}</NumericCell>
      </AmountPrimary>
    ),
    approval: () => (
      <ApprovalCell share={share} staked={totalStakedLabel(proposal)} />
    ),
    parameters: () => <ParametersCell names={names} />,
  };

  const rowLinkTitles: Partial<Record<ProposalColumnKey, string>> = {
    parameters: names[0],
  };

  return PROPOSAL_COLUMNS.map(column => ({
    element:
      column.key === 'proposal'
        ? cells.proposal
        : props => (
            <>
              {column.key === 'approval' ? (
                <ApprovalRowLink
                  proposalId={proposal.proposalId}
                  share={share}
                />
              ) : (
                <RowLink
                  proposalId={proposal.proposalId}
                  title={rowLinkTitles[column.key]}
                />
              )}
              {cells[column.key](props)}
            </>
          ),
    span: column.span ?? 1,
    width: column.width,
  }));
};
