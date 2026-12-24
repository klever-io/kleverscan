import {
  approvalFillWidth,
  approvalShare,
  descriptionLine,
  endEpoch,
  parameterNames,
  proposalStatus,
  totalStakedLabel,
  yesVotes,
  yesVotesLabel,
} from '../figures';
import { epochs } from '../../ProposalDetail/figures';

const BAD_NUMBERS: unknown[] = [
  -5,
  Infinity,
  -Infinity,
  NaN,
  '12',
  null,
  undefined,
];

describe('yesVotes', () => {
  it('reads the raw yes amount', () => {
    expect(yesVotes({ votes: { '0': 230508000000, '1': 5 } })).toBe(
      230508000000,
    );
    expect(yesVotes({ votes: { '0': 0 } })).toBe(0);
    expect(yesVotes({ votes: { '0': 0.5 } })).toBe(0.5);
    expect(yesVotes({ votes: { '0': 1e30 } })).toBe(1e30);
  });

  it.each(BAD_NUMBERS)('falls back to 0 for a yes amount of %p', bad => {
    expect(yesVotes({ votes: { '0': bad } })).toBe(0);
  });

  it('falls back to 0 when votes or the proposal is missing', () => {
    expect(yesVotes({})).toBe(0);
    expect(yesVotes({ votes: null })).toBe(0);
    expect(yesVotes({ votes: { '1': 9 } })).toBe(0);
    expect(yesVotes(undefined)).toBe(0);
  });
});

describe('approvalShare', () => {
  it('is yes over totalStaked as a percentage', () => {
    expect(approvalShare({ votes: { '0': 25 }, totalStaked: 100 })).toBe(25);
    expect(approvalShare({ votes: { '0': 200 }, totalStaked: 100 })).toBe(200);
    expect(approvalShare({ totalStaked: 100 })).toBe(0);
  });

  it.each([0, -1, Infinity, -Infinity, NaN, '100', null, undefined])(
    'is null when totalStaked is %p',
    bad => {
      expect(
        approvalShare({ votes: { '0': 25 }, totalStaked: bad }),
      ).toBeNull();
    },
  );

  it('never throws and stays finite for hostile votes', () => {
    expect(approvalShare({ votes: { '0': Infinity }, totalStaked: 100 })).toBe(
      0,
    );
    expect(approvalShare({ votes: { '0': NaN }, totalStaked: 1e30 })).toBe(0);
    expect(approvalShare(null)).toBeNull();
  });
});

describe('totalStakedLabel', () => {
  it('prints whole KFI with en-US grouping', () => {
    expect(totalStakedLabel({ totalStaked: 100000000000000 })).toBe(
      '100,000,000',
    );
  });

  it.each([undefined, null, 0, -1, NaN, Infinity, '5', {}])(
    'is null for a total of %p',
    bad => {
      expect(totalStakedLabel({ totalStaked: bad })).toBeNull();
    },
  );

  it('is null without a proposal', () => {
    expect(totalStakedLabel(null)).toBeNull();
    expect(totalStakedLabel(undefined)).toBeNull();
  });
});

describe('yesVotesLabel', () => {
  it('groups whole KFI with en-US separators', () => {
    expect(yesVotesLabel({ votes: { '0': 230508400000 } })).toBe('230,508');
    expect(yesVotesLabel({ votes: { '0': 1500000 } })).toBe('2');
    expect(yesVotesLabel({ votes: { '0': 1e30 } })).toBe(
      (1e24).toLocaleString('en-US'),
    );
  });

  it('keeps fractions at or below 1 KFI', () => {
    expect(yesVotesLabel({ votes: { '0': 500000 } })).toBe('0.5');
    expect(yesVotesLabel({ votes: { '0': 1000000 } })).toBe('1');
  });

  it.each(BAD_NUMBERS)('prints 0 for a yes amount of %p', bad => {
    expect(yesVotesLabel({ votes: { '0': bad } })).toBe('0');
  });

  it('prints 0 below one base unit and when votes is missing', () => {
    expect(yesVotesLabel({ votes: { '0': 0.4 } })).toBe('0');
    expect(yesVotesLabel({})).toBe('0');
  });
});

describe('proposalStatus', () => {
  it('maps the three API names', () => {
    expect(proposalStatus('ActiveProposal')).toEqual({
      key: 'active',
      variant: 'accent',
    });
    expect(proposalStatus('ApprovedProposal')).toEqual({
      key: 'approved',
      variant: 'success',
    });
    expect(proposalStatus('DeniedProposal')).toEqual({
      key: 'denied',
      variant: 'danger',
    });
  });

  it.each(['', 'activeproposal', 'Approved', null, undefined, 3, ['x']])(
    'treats %p as unknown',
    bad => {
      expect(proposalStatus(bad)).toEqual({
        key: 'unknown',
        variant: 'neutral',
      });
    },
  );
});

describe('descriptionLine', () => {
  it('takes the first non-empty line, trimmed and collapsed', () => {
    expect(descriptionLine('\n  \n  Raise   the\tfee  \nsecond')).toBe(
      'Raise the fee',
    );
    expect(descriptionLine('a\r\nb')).toBe('a');
  });

  it('caps at 200 characters', () => {
    expect(descriptionLine('x'.repeat(500))).toHaveLength(200);
    expect(descriptionLine('x'.repeat(200))).toHaveLength(200);
  });

  it.each([null, undefined, 5, {}, ['a'], NaN, '', '  \n ', '\r\n'])(
    'gives an empty string for %p',
    bad => {
      expect(descriptionLine(bad)).toBe('');
    },
  );
});

describe('parameterNames', () => {
  it('names the changed parameters in API order', () => {
    expect(parameterNames({ parameters: { '1': '5', '0': '9' } })).toEqual([
      'Fee per Data Byte',
      'KApp Fee for Validator Creation',
    ]);
  });

  it('falls back to a generic name for an unknown index', () => {
    expect(parameterNames({ parameters: { '9999': '1' } })).toEqual([
      'Parameter 9999',
    ]);
  });

  it('is empty without parameters', () => {
    expect(parameterNames({})).toEqual([]);
    expect(parameterNames({ parameters: null })).toEqual([]);
    expect(parameterNames(undefined)).toEqual([]);
  });
});

describe('endEpoch', () => {
  it('is epochEnd minus one', () => {
    expect(endEpoch({ epochEnd: 500 })).toBe(499);
    expect(endEpoch({ epochEnd: 1e30 })).toBe(1e30);
  });

  it.each([
    [500, 499],
    [1, 0],
    [5.5, 4.5],
    [0, null],
    [-3, null],
    [Infinity, null],
    [NaN, null],
    ['500', null],
    [undefined, null],
  ])('agrees with the detail page for epochEnd %p', (input, expected) => {
    expect(endEpoch({ epochEnd: input })).toBe(expected);
    expect(epochs({ epochEnd: input }, {}).ending).toBe(expected);
  });
});

describe('purity', () => {
  it('does not mutate the proposal', () => {
    const proposal = {
      votes: { '0': 5e6, '1': 1 },
      totalStaked: 100,
      parameters: { '0': '1' },
      description: 'a\nb',
      epochEnd: 4,
      proposalStatus: 'ActiveProposal',
    };
    const before = JSON.parse(JSON.stringify(proposal));
    [yesVotes, approvalShare, yesVotesLabel, parameterNames, endEpoch].forEach(
      fn => {
        fn(proposal as never);
        fn(proposal as never);
      },
    );
    descriptionLine(proposal.description);
    proposalStatus(proposal.proposalStatus);
    expect(proposal).toEqual(before);
  });
});

describe('approvalFillWidth', () => {
  it.each([
    [0, 0],
    [0.2, 0.2],
    [49.99, 49.99],
    [50, 50],
    [52.25, 52.25],
    [100, 100],
    [150, 100],
    [-5, 0],
    [Infinity, 0],
    [NaN, 0],
  ])('maps %s to %s', (share, width) => {
    expect(approvalFillWidth(share)).toBe(width);
  });
});
