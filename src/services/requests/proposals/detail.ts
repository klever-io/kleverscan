import { IVoterRow, voterRow } from '@/components/ProposalDetail/figures';
import api from '@/services/api';

export type ProposalFetch =
  | { status: 'ok'; proposal: Record<string, any> }
  | { status: 'missing' }
  | { status: 'error' };

// The API answers an unknown id with 200, no error and a proposal object that
// only carries `votersPage`. Anything else without a matching proposalId is an
// error, so an outage never renders as a 404.
export const fetchProposal = async (number: number): Promise<ProposalFetch> => {
  try {
    const res = await api.get({
      route: `proposals/${number}`,
      query: { voteType: 0 },
      preserveBigAmounts: true,
    });
    if (res?.error) return { status: 'error' };
    const proposal = res?.data?.proposal;
    if (proposal === null || typeof proposal !== 'object') {
      return { status: 'error' };
    }
    if (proposal.proposalId === undefined || proposal.proposalId === null) {
      return { status: 'missing' };
    }
    return proposal.proposalId === number
      ? { status: 'ok', proposal }
      : { status: 'error' };
  } catch {
    return { status: 'error' };
  }
};

interface IVotersResponse {
  data: { voters: IVoterRow[] };
  pagination: unknown;
  error: unknown;
  code: string;
}

export const requestVoters =
  (number: number, voteType: 0 | 1) =>
  async (page: number, limit: number): Promise<IVotersResponse> => {
    if (voteType !== 0 && voteType !== 1) {
      return {
        data: { voters: [] },
        pagination: undefined,
        error: 'invalid vote type',
        code: 'internal_error',
      };
    }
    const response = await api.get({
      route: `proposals/${number}`,
      query: { pageVoters: page, limitVoters: limit, voteType },
      preserveBigAmounts: true,
    });
    const proposal = response?.data?.proposal;
    const staked = proposal?.totalStakedString ?? proposal?.totalStaked;
    const voters: unknown[] = Array.isArray(proposal?.voters)
      ? proposal.voters
      : [];
    return {
      data: { voters: voters.map(voter => voterRow(voter, staked)) },
      pagination: proposal?.votersPage,
      error: response?.error,
      code: 'successful',
    };
  };
