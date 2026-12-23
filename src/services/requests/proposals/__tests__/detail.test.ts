import api from '@/services/api';
import { fetchProposal, requestVoters } from '../detail';

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const get = api.get as jest.Mock;

beforeEach(() => get.mockReset());

describe('fetchProposal', () => {
  it('returns ok for a proposal with a matching id', async () => {
    const proposal = { proposalId: 29, votes: {} };
    get.mockResolvedValue({ data: { proposal }, error: '' });
    expect(await fetchProposal(29)).toEqual({ status: 'ok', proposal });
    expect(get).toHaveBeenCalledWith(
      expect.objectContaining({
        route: 'proposals/29',
        query: { voteType: 0 },
      }),
    );
  });

  it('returns missing when the API answers 200 with an empty proposal', async () => {
    get.mockResolvedValue({
      data: { proposal: { votersPage: null } },
      error: '',
    });
    expect(await fetchProposal(999999)).toEqual({ status: 'missing' });
  });

  it('returns error, not missing, when the request failed', async () => {
    get.mockResolvedValue({
      data: null,
      error: 'request failed with status 500',
    });
    expect(await fetchProposal(29)).toEqual({ status: 'error' });
  });

  it('returns error, not missing, when an error comes with an empty proposal', async () => {
    get.mockResolvedValue({
      data: { proposal: { votersPage: null } },
      error: 'x',
    });
    expect(await fetchProposal(29)).toEqual({ status: 'error' });
  });

  it('returns missing for a proposalId of null', async () => {
    get.mockResolvedValue({
      data: { proposal: { proposalId: null, votersPage: null } },
      error: '',
    });
    expect(await fetchProposal(29)).toEqual({ status: 'missing' });
  });

  it('returns error when the call throws', async () => {
    get.mockRejectedValue(new Error('network'));
    expect(await fetchProposal(29)).toEqual({ status: 'error' });
  });

  it.each([undefined, null, {}, { data: {} }, { data: { proposal: null } }])(
    'returns error for the malformed response %p',
    res => {
      get.mockResolvedValue(res);
      return expect(fetchProposal(29)).resolves.toEqual({ status: 'error' });
    },
  );

  it('returns error when the id in the response differs', async () => {
    get.mockResolvedValue({
      data: { proposal: { proposalId: 30 } },
      error: '',
    });
    expect(await fetchProposal(29)).toEqual({ status: 'error' });
  });
});

describe('requestVoters', () => {
  const response = {
    data: {
      proposal: {
        totalStaked: 100000000,
        votersPage: { self: 2, totalRecords: 1 },
        voters: [{ address: 'klv1a', type: 1, amount: 50000000, timestamp: 0 }],
      },
    },
    error: '',
  };

  it.each([0, 1] as const)('sends voteType %p with the paging', async type => {
    get.mockResolvedValue(response);
    const result = await requestVoters(29, type)(2, 20);
    expect(get).toHaveBeenCalledWith(
      expect.objectContaining({
        route: 'proposals/29',
        query: { pageVoters: 2, limitVoters: 20, voteType: type },
      }),
    );
    expect(result.pagination).toEqual({ self: 2, totalRecords: 1 });
    expect(result.data.voters).toEqual([
      {
        address: 'klv1a',
        vote: 'no',
        amount: '50.000000',
        share: '50.000%',
        date: '--',
      },
    ]);
  });

  it('refuses voteType 2 without calling the API', async () => {
    const result = await requestVoters(29, 2 as any)(1, 10);
    expect(get).not.toHaveBeenCalled();
    expect(result.error).toBeTruthy();
    expect(result.data.voters).toEqual([]);
  });

  it('passes an API error through with an empty list', async () => {
    get.mockResolvedValue({ data: null, error: 'boom' });
    const result = await requestVoters(29, 0)(1, 10);
    expect(result.error).toBe('boom');
    expect(result.data.voters).toEqual([]);
  });
});
