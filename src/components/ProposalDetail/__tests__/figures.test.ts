import {
  detailStatus,
  epochs,
  parameterChanges,
  showsRecordedValues,
  parseProposalNumber,
  voteFigures,
  voterRow,
} from '../figures';

const BAD: unknown[] = [
  -5,
  0,
  1.5,
  1e30,
  Infinity,
  -Infinity,
  NaN,
  '12',
  'abc',
  null,
  undefined,
  [],
  {},
];

describe('voteFigures', () => {
  const proposal = {
    votes: { '0': 250000000000, '1': 0 },
    totalStaked: 1000000000000,
  };

  it('formats a quarter of the stake voting yes', () => {
    const f = voteFigures(proposal);
    expect(f.yes).toBe('250,000.000000');
    expect(f.no).toBe('0.000000');
    expect(f.total).toBe('250,000.000000');
    expect(f.totalStakedLabel).toBe('1,000,000');
    expect(f.yesShare).toBe(25);
    expect(f.noShare).toBe(0);
    expect(f.totalShare).toBe(25);
    expect(f.threshold).toBe(50);
    expect(f.neededToPass).toBe('250,000.000000');
  });

  // A sixth and a ninth of 1e12; shares are cut at 6 decimals, never rounded.
  it('keeps every digit of figures that do not come out round', () => {
    const f = voteFigures({
      votes: { '0': '166666666666', '1': '111111111111' },
      totalStaked: '1000000000000',
    });
    expect(f.yes).toBe('166,666.666666');
    expect(f.no).toBe('111,111.111111');
    expect(f.total).toBe('277,777.777777');
    expect(f.totalStakedLabel).toBe('1,000,000');
    expect(f.yesShare).toBe(16.666666);
    expect(f.noShare).toBe(11.111111);
    expect(f.totalShare).toBe(27.777777);
    expect(f.neededToPass).toBe('333,333.333334');
  });

  it.each(BAD)('never throws on %p as the whole proposal', input => {
    expect(() => voteFigures(input)).not.toThrow();
  });

  it.each([0, -5, NaN, Infinity, 'abc', null, undefined, {}])(
    'has no shares when totalStaked is %p',
    staked => {
      const f = voteFigures({ ...proposal, totalStaked: staked });
      expect(f.yesShare).toBeNull();
      expect(f.totalShare).toBeNull();
      expect(f.neededToPass).toBeNull();
      expect(f.totalStakedLabel).toBe('--');
      expect(f.yesWidth).toBe(0);
    },
  );

  it('has shares when totalStaked is usable (opposite of the guard)', () => {
    expect(voteFigures(proposal).neededToPass).not.toBeNull();
  });

  it('handles missing votes, only key 0 and only key 1', () => {
    expect(voteFigures({ totalStaked: 100e6 }).total).toBe('0.000000');
    expect(voteFigures({ votes: {}, totalStaked: 100e6 }).yes).toBe('0.000000');
    const onlyYes = voteFigures({ votes: { '0': 5e6 }, totalStaked: 100e6 });
    expect([onlyYes.yes, onlyYes.no]).toEqual(['5.000000', '0.000000']);
    const onlyNo = voteFigures({ votes: { '1': 5e6 }, totalStaked: 100e6 });
    expect([onlyNo.yes, onlyNo.no]).toEqual(['0.000000', '5.000000']);
    expect(onlyNo.noShare).toBe(5);
  });

  it.each([-5, NaN, Infinity, 'abc', null, {}])(
    'treats vote amount %p as zero',
    bad => {
      const f = voteFigures({ votes: { '0': bad }, totalStaked: 100e6 });
      expect(f.yes).toBe('0.000000');
    },
  );

  it('clamps the bar width when yes is above totalStaked', () => {
    const f = voteFigures({ votes: { '0': 300e6 }, totalStaked: 100e6 });
    expect(f.yesShare).toBe(300);
    expect(f.yesWidth).toBe(100);
    expect(f.neededToPass).toBe('0.000000');
  });

  it('keeps a share below 100 unclamped (opposite of the clamp)', () => {
    const f = voteFigures({ votes: { '0': 25e6 }, totalStaked: 100e6 });
    expect(f.yesWidth).toBe(25);
  });

  it('keeps exact digits above 2^53 base units via the string twin', () => {
    const f = voteFigures({
      votes: { '0': '9007199254740993' },
      totalStaked: 1e30,
      totalStakedString: '20000000000000000000',
    });
    expect(f.yes).toBe('9,007,199,254.740993');
    expect(f.totalStakedLabel).toBe('20,000,000,000,000');
    expect(f.neededToPass).toBe('9,990,992,800,745.259007');
  });

  it('neededToPass is 1 base unit just below the threshold and 0 at it', () => {
    const below = voteFigures({
      votes: { '0': 49999999 },
      totalStaked: 100e6,
    });
    expect(below.neededToPass).toBe('0.000001');
    const at = voteFigures({ votes: { '0': 50e6 }, totalStaked: 100e6 });
    expect(at.neededToPass).toBe('0.000000');
  });

  it('rounds the half of an odd stake up', () => {
    const f = voteFigures({ votes: { '0': 1 }, totalStaked: 3 });
    expect(f.neededToPass).toBe('0.000001');
  });

  it('does not mutate the input', () => {
    const input = { votes: { '0': 5, '1': 6 }, totalStaked: 100 };
    const copy = JSON.parse(JSON.stringify(input));
    voteFigures(input);
    expect(input).toEqual(copy);
  });
});

describe('parameterChanges', () => {
  it('scales proposed and old values with the unit', () => {
    const rows = parameterChanges({
      parameters: { '7': '0' },
      oldParameters: { '7': '15000000' },
    });
    expect(rows).toEqual([
      {
        index: '7',
        name: 'Staking Rewards',
        proposed: '0 KLV',
        current: '15 KLV',
      },
    ]);
  });

  describe('current column', () => {
    const live = { StakingRewards: { value: '9000000' } };
    const recorded = {
      parameters: { '7': '1' },
      oldParameters: { '7': '15000000' },
    };

    it('shows the live value for an active proposal', () => {
      const proposal = { ...recorded, proposalStatus: 'ActiveProposal' };
      expect(showsRecordedValues(proposal)).toBe(false);
      expect(parameterChanges(proposal, live)[0].current).toBe('9 KLV');
    });

    it('falls back to the recorded value while the live one is not loaded', () => {
      const proposal = { ...recorded, proposalStatus: 'ActiveProposal' };
      expect(parameterChanges(proposal)[0].current).toBe('15 KLV');
    });

    it.each(['ApprovedProposal', 'DeniedProposal', 'SomethingNew', undefined])(
      'shows the recorded value for a proposal with status %p',
      proposalStatus => {
        const proposal = { ...recorded, proposalStatus };
        expect(showsRecordedValues(proposal)).toBe(true);
        expect(parameterChanges(proposal, live)[0].current).toBe('15 KLV');
      },
    );

    it('leaves a parameter without a recorded value empty on a closed proposal', () => {
      const proposal = {
        parameters: { '7': '1', '3': '2' },
        oldParameters: { '3': '5' },
        proposalStatus: 'ApprovedProposal',
      };
      const rows = parameterChanges(proposal, live);
      expect(rows.find(row => row.index === '7')?.current).toBeNull();
      expect(rows.find(row => row.index === '3')?.current).toBe('5 Epochs');
    });

    it.each([undefined, null, {}, 'x'])(
      'shows the live value on a closed proposal with oldParameters %p',
      oldParameters => {
        const proposal = {
          parameters: { '7': '1' },
          oldParameters,
          proposalStatus: 'ApprovedProposal',
        };
        expect(showsRecordedValues(proposal)).toBe(false);
        expect(parameterChanges(proposal, live)[0].current).toBe('9 KLV');
      },
    );
  });

  it('has null current without oldParameters and without a live payload', () => {
    expect(
      parameterChanges({ parameters: { '7': '1' } })[0].current,
    ).toBeNull();
  });

  it('shows an unknown index raw with no unit', () => {
    const [row] = parameterChanges({ parameters: { '999': '42' } });
    expect(row).toMatchObject({
      name: 'Parameter 999',
      proposed: '42',
      current: null,
    });
  });

  it('does not resolve enum names or prototype keys as indexes', () => {
    const rows = parameterChanges({
      parameters: { FeePerDataByte: '1', constructor: '2' },
    });
    expect(rows.map(r => r.name)).toEqual([
      'Parameter FeePerDataByte',
      'Parameter constructor',
    ]);
  });

  it('does not divide a precision 0 parameter', () => {
    const [row] = parameterChanges({ parameters: { '3': '5000' } });
    expect(row.proposed).toBe('5,000 Epochs');
  });

  it('divides a precision 6 parameter (opposite of precision 0)', () => {
    const [row] = parameterChanges({ parameters: { '3': '5000' } });
    expect(row.proposed).not.toBe('0.005 Epochs');
    expect(parameterChanges({ parameters: { '0': '5000' } })[0].proposed).toBe(
      '0.005 KLV/Byte',
    );
  });

  it('prints a Gas parameter in full, never shortened', () => {
    expect(
      parameterChanges({ parameters: { '39': '1504000000' } })[0].proposed,
    ).toBe('1,504,000,000 Gas');
  });

  it.each([
    ['8000', '0.008 KLV/Byte'],
    ['8400', '0.0084 KLV/Byte'],
    ['400', '0.0004 KLV/Byte'],
    ['1', '0.000001 KLV/Byte'],
  ])('keeps every decimal of the precision for %s', (raw, shown) => {
    expect(parameterChanges({ parameters: { '0': raw } })[0].proposed).toBe(
      shown,
    );
  });

  it.each([null, undefined, 5, 'x', []])(
    'returns no rows for proposal %p',
    input => {
      expect(parameterChanges(input)).toEqual([]);
    },
  );

  it.each([null, '', undefined, 'abc', NaN])(
    'handles proposed value %p without throwing',
    value => {
      expect(() =>
        parameterChanges({ parameters: { '7': value } }),
      ).not.toThrow();
    },
  );

  it('does not mutate the input', () => {
    const input = {
      parameters: { '7': '0', '3': '1' },
      oldParameters: { '7': '15000000' },
    };
    const copy = JSON.parse(JSON.stringify(input));
    parameterChanges(input, { StakingRewards: { value: '1' } });
    expect(input).toEqual(copy);
  });
});

describe('epochs', () => {
  const active = { proposalStatus: 'ActiveProposal' };

  it('subtracts one from epochEnd and flags the last epoch', () => {
    const e = epochs(
      { ...active, epochStart: 300, epochEnd: 311 },
      { epochNumber: 310 },
    );
    expect(e).toEqual({
      created: 300,
      ending: 310,
      current: 310,
      endsThisEpoch: true,
    });
  });

  it('does not flag the last epoch when it is not active or not current', () => {
    const over = { epochEnd: 311 };
    expect(
      epochs(
        { ...over, proposalStatus: 'ApprovedProposal' },
        { epochNumber: 310 },
      ).endsThisEpoch,
    ).toBe(false);
    expect(
      epochs({ ...active, ...over }, { epochNumber: 309 }).endsThisEpoch,
    ).toBe(false);
  });

  it.each([-5, 0, 1.5, Infinity, NaN, '12', null, undefined])(
    'gives null or a finite number for epochEnd %p',
    bad => {
      const e = epochs(
        { ...active, epochEnd: bad, epochStart: bad },
        { epochNumber: bad },
      );
      for (const v of [e.created, e.ending, e.current]) {
        expect(v === null || Number.isFinite(v)).toBe(true);
      }
      expect(e.endsThisEpoch).toBe(false);
    },
  );

  it('gives null ending for epochEnd 0 instead of -1', () => {
    expect(epochs({ epochEnd: 0 }, {}).ending).toBeNull();
    expect(epochs({ epochEnd: 1 }, {}).ending).toBe(0);
  });

  it('does not flag two nulls as equal', () => {
    expect(epochs(active, undefined).endsThisEpoch).toBe(false);
  });
});

describe('detailStatus', () => {
  it.each([
    ['ActiveProposal', 'active', 'accent'],
    ['ApprovedProposal', 'approved', 'success'],
    ['DeniedProposal', 'denied', 'danger'],
    ['Whatever', 'unknown', 'neutral'],
    [undefined, 'unknown', 'neutral'],
    [null, 'unknown', 'neutral'],
    [5, 'unknown', 'neutral'],
  ])('maps %p', (status, key, variant) => {
    expect(detailStatus(status)).toEqual({ key, variant });
  });
});

describe('voterRow', () => {
  // 2023-11-14T22:13:20Z: the 14th or the 15th of November in every time zone.
  const ts = 1700000000000;
  const two = (value: number): string => String(value).padStart(2, '0');

  it('formats a yes voter', () => {
    const row = voterRow(
      { address: 'klv1a', type: 0, amount: 5000000000, timestamp: ts },
      1000000000000,
    );
    const local = new Date(ts);
    const day = [
      two(local.getMonth() + 1),
      two(local.getDate()),
      local.getFullYear(),
    ].join('/');
    const time = [two(local.getHours()), two(local.getMinutes())].join(':');
    expect(row).toEqual({
      address: 'klv1a',
      vote: 'yes',
      amount: '5,000.000000',
      share: '0.500%',
      date: [day, time].join(' '),
    });
    expect(row.date).toMatch(/^11\/1[45]\/2023 \d{2}:\d{2}$/);
  });

  it('maps any type other than 0 to no', () => {
    expect(voterRow({ type: 1 }, 100).vote).toBe('no');
    expect(voterRow({ type: 0 }, 100).vote).toBe('yes');
    expect(voterRow({}, 100).vote).toBe('no');
  });

  it.each([0, -5, NaN, Infinity, 'abc', null, undefined])(
    'has no share when totalStaked is %p',
    staked => {
      expect(voterRow({ amount: 5 }, staked).share).toBe('--');
    },
  );

  it('has a share when totalStaked is usable', () => {
    expect(voterRow({ amount: 50 }, 100).share).toBe('50.000%');
  });

  it('rounds the share to 3 decimals half up, like toFixed(3)', () => {
    expect(voterRow({ amount: 1 }, 3).share).toBe('33.333%');
    expect(voterRow({ amount: 2 }, 3).share).toBe('66.667%');
  });

  it('does not clamp an amount above the stake', () => {
    expect(voterRow({ amount: 200 }, 100).share).toBe('200.000%');
  });

  it.each([0, -5, NaN, Infinity, '12', null, undefined, 1e30])(
    'has a "--" date for timestamp %p',
    timestamp => {
      expect(voterRow({ timestamp }, 100).date).toBe('--');
    },
  );

  it('has a real date for a valid timestamp', () => {
    expect(voterRow({ timestamp: ts }, 100).date).toMatch(
      /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/,
    );
  });

  it('keeps an amount above 2^53 exact', () => {
    expect(voterRow({ amount: '9007199254740993' }, 1).amount).toBe(
      '9,007,199,254.740993',
    );
  });

  it.each([-5, NaN, Infinity, 'abc', null, undefined])(
    'shows amount %p as zero',
    amount => {
      expect(voterRow({ amount }, 100).amount).toBe('0.000000');
    },
  );

  it.each([null, undefined, 5, 'x', []])('never throws on voter %p', voter => {
    expect(() => voterRow(voter, 100)).not.toThrow();
  });
});

describe('parseProposalNumber', () => {
  it.each([
    ['7', 7],
    ['0', 0],
    ['9007199254740991', 9007199254740991],
  ])('accepts %p', (raw, expected) => {
    expect(parseProposalNumber(raw)).toBe(expected);
  });

  it.each([
    '-1',
    '1.5',
    '1e30',
    '1e3',
    '0x10',
    ' 5',
    '5 ',
    '+5',
    '007',
    '9007199254740992',
    '99999999999999999999',
    'Infinity',
    'NaN',
    'abc',
    '',
    ['5'],
    [],
    5,
    NaN,
    null,
    undefined,
  ])('rejects %p', raw => {
    expect(parseProposalNumber(raw)).toBeNull();
  });
});
