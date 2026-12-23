import api from '@/services/api';
import { blockStatsByDayCall, transactionsByDayCall } from '../index';

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const mockedGet = api.get as jest.Mock;

const DAY = {
  date: 1797811200000,
  totalMinted: 1,
  totalBurned: 2,
  totalBlockRewards: 3,
  totalTxRewards: 4,
  totalStakingRewards: 5,
  totalKappsFees: 6,
};

const HOUR = 60 * 60 * 1000;

beforeEach(() => mockedGet.mockReset());

describe('blockStatsByDayCall', () => {
  it('asks for the period and returns the buckets', async () => {
    mockedGet.mockResolvedValue({ data: { block_stats_by_day: [DAY] } });
    await expect(blockStatsByDayCall(30)).resolves.toEqual([DAY]);
    expect(mockedGet).toHaveBeenCalledWith({
      route: 'block/statistics-by-day/30',
    });
  });

  it('accepts a day whose fields are all zero', async () => {
    const quiet = Object.fromEntries(
      Object.keys(DAY).map(field => [field, field === 'date' ? DAY.date : 0]),
    );
    mockedGet.mockResolvedValue({ data: { block_stats_by_day: [quiet] } });
    await expect(blockStatsByDayCall(30)).resolves.toEqual([quiet]);
  });

  it('throws on an error answer, so the card can show it', async () => {
    mockedGet.mockResolvedValue({ data: null, error: 'boom' });
    await expect(blockStatsByDayCall(30)).rejects.toThrow('boom');
  });

  it('throws a named error when the answer carries an unreadable one', async () => {
    mockedGet.mockResolvedValue({ error: { code: 500 } });
    await expect(blockStatsByDayCall(30)).rejects.toThrow('request failed');
  });

  it('throws when the error is an Error object', async () => {
    mockedGet.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(blockStatsByDayCall(30)).rejects.toThrow('offline');
  });

  it.each([
    ['no list', { data: {} }],
    ['a null answer', null],
    ['a missing field', { data: { block_stats_by_day: [{ date: 1 }] } }],
    [
      'a non-finite field',
      { data: { block_stats_by_day: [{ ...DAY, totalBurned: NaN }] } },
    ],
    [
      'a string date',
      { data: { block_stats_by_day: [{ ...DAY, date: '1797811200000' }] } },
    ],
    [
      'a negative field',
      { data: { block_stats_by_day: [{ ...DAY, totalMinted: -1 }] } },
    ],
    [
      'a date in seconds',
      { data: { block_stats_by_day: [{ ...DAY, date: 1797811200 }] } },
    ],
    [
      'a date that is not a UTC midnight',
      { data: { block_stats_by_day: [{ ...DAY, date: DAY.date + HOUR }] } },
    ],
    // The day in progress always has a bucket, so none at all is no answer.
    ['an empty list', { data: { block_stats_by_day: [] } }],
  ])('refuses %s', async (_name, answer) => {
    mockedGet.mockResolvedValue(answer);
    await expect(blockStatsByDayCall(30)).rejects.toThrow('unreadable');
  });
});

describe('transactionsByDayCall', () => {
  it('asks for one bucket more, the day in progress', async () => {
    const days = [{ key: 1797811200000, doc_count: 9 }];
    mockedGet.mockResolvedValue({ data: { number_by_day: days } });
    await expect(transactionsByDayCall(30)).resolves.toEqual(days);
    expect(mockedGet).toHaveBeenCalledWith({
      route: 'transaction/list/count/31',
    });
  });

  it('throws on an error answer', async () => {
    mockedGet.mockResolvedValue({ data: null, error: 'boom' });
    await expect(transactionsByDayCall(30)).rejects.toThrow('boom');
  });

  it.each([
    ['no list', { data: {} }],
    [
      'a non-finite count',
      { data: { number_by_day: [{ key: DAY.date, doc_count: Infinity }] } },
    ],
    [
      'a negative count',
      { data: { number_by_day: [{ key: DAY.date, doc_count: -1 }] } },
    ],
    ['a missing key', { data: { number_by_day: [{ doc_count: 1 }] } }],
    [
      'a key in seconds',
      { data: { number_by_day: [{ key: 1797811200, doc_count: 1 }] } },
    ],
    [
      'a rolling key, off the UTC midnight',
      {
        data: { number_by_day: [{ key: DAY.date + 13 * HOUR, doc_count: 1 }] },
      },
    ],
  ])('refuses %s', async (_name, answer) => {
    mockedGet.mockResolvedValue(answer);
    await expect(transactionsByDayCall(30)).rejects.toThrow('unreadable');
  });

  it('accepts a count of zero', async () => {
    const days = [{ key: DAY.date, doc_count: 0 }];
    mockedGet.mockResolvedValue({ data: { number_by_day: days } });
    await expect(transactionsByDayCall(30)).resolves.toEqual(days);
  });

  it('accepts an empty list: every day was quiet', async () => {
    mockedGet.mockResolvedValue({ data: { number_by_day: [] } });
    await expect(transactionsByDayCall(30)).resolves.toEqual([]);
  });
});
