import { PROPOSAL_COLUMNS, RIGHT_ALIGNED_COLUMNS } from '../columns';

describe('proposal columns', () => {
  it('has eight columns with unique keys', () => {
    expect(PROPOSAL_COLUMNS).toHaveLength(8);
    expect(new Set(PROPOSAL_COLUMNS.map(c => c.key)).size).toBe(8);
  });

  it('keeps the planned order', () => {
    expect(PROPOSAL_COLUMNS.map(c => c.key)).toEqual([
      'proposal',
      'status',
      'proposer',
      'startEpoch',
      'endEpoch',
      'yesVotes',
      'approval',
      'parameters',
    ]);
  });

  it('derives the right-aligned set from the flags', () => {
    expect(RIGHT_ALIGNED_COLUMNS).toEqual([3, 4, 5]);
    expect(
      PROPOSAL_COLUMNS.filter(c => c.rightAligned).map(c => c.key),
    ).toEqual(['startEpoch', 'endEpoch', 'yesVotes']);
  });

  it('does not right-align the identity, status or text columns', () => {
    ['proposal', 'status', 'proposer', 'approval', 'parameters'].forEach(
      key => {
        const index = PROPOSAL_COLUMNS.findIndex(c => c.key === key);
        expect(RIGHT_ALIGNED_COLUMNS).not.toContain(index);
      },
    );
  });

  it('lets only the proposal column take the remaining width', () => {
    const flexible = PROPOSAL_COLUMNS.filter(c => c.width === undefined);
    expect(flexible.map(c => c.key)).toEqual(['proposal']);
  });

  const fixedWidth = PROPOSAL_COLUMNS.reduce(
    (sum, c) => sum + (c.width ?? 0),
    0,
  );
  const TABLE_AT_1240 = 1240 - 2 * 16;

  it('leaves the proposal column at least 270px at 1240', () => {
    expect(TABLE_AT_1240 - fixedWidth).toBeGreaterThanOrEqual(270);
  });
});
