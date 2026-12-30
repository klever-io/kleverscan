import { IVoterRow } from '@/components/ProposalDetail/figures';
import {
  AddressLink,
  AmountPrimary,
  NumericCell,
} from '@/components/DataList/styles';
import { Mono } from '@/styles/common';
import { IRowSection } from '@/types/index';
import { parseAddress } from '@/utils/parseValues';
import React from 'react';
import { VOTER_COLUMNS, VoterColumnKey } from './columns';
import VoteBadge from './VoteBadge';

// The shared Table also calls rowSections with the header string, to read
// the widths and spans.
export const COLUMN_LAYOUT: IRowSection[] = VOTER_COLUMNS.map(column => ({
  element: () => null,
  span: column.span ?? 1,
  width: column.width,
}));

export const voterRowSections = (voter: IVoterRow | string): IRowSection[] => {
  if (typeof voter !== 'object' || voter === null) return COLUMN_LAYOUT;

  const { address, vote, amount, share, date } = voter;
  const cells: Record<VoterColumnKey, IRowSection['element']> = {
    voter: () => (
      <AddressLink href={`/account/${address}`} title={address}>
        <Mono>{parseAddress(address, 12)}</Mono>
      </AddressLink>
    ),
    vote: () => <VoteBadge vote={vote} />,
    power: () => (
      <AmountPrimary>
        <NumericCell>{`${amount} KFI`}</NumericCell>
      </AmountPrimary>
    ),
    share: () => <NumericCell>{share}</NumericCell>,
    date: () => <NumericCell>{date}</NumericCell>,
  };

  return VOTER_COLUMNS.map(column => ({
    element: cells[column.key],
    span: column.span ?? 1,
    width: column.width,
  }));
};
