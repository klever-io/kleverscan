import handler from '@/pages/api/apply';
import { broadcastTXandCheckStatus } from '@/utils/transaction';
import { NextApiRequest, NextApiResponse } from 'next';

jest.mock('@/utils/transaction', () => ({
  broadcastTXandCheckStatus: jest.fn(),
}));

const HASH = 'a'.repeat(64);
const broadcast = broadcastTXandCheckStatus as jest.Mock;

const apply = async (overrides: Record<string, unknown> = {}) => {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  await handler(
    {
      body: JSON.stringify({
        id: 'TKN-1234',
        short_description: 'Short',
        project_description: '<p>About</p>',
        signedTransaction: '{}',
        ...overrides,
      }),
    } as NextApiRequest,
    { status } as unknown as NextApiResponse,
  );
  return { status, body: json.mock.calls[0][0] };
};

const reply = (status: number, body: unknown = {}) => ({
  ok: status < 400,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

beforeEach(() => {
  AbortSignal.timeout = jest.fn(() => new AbortController().signal);
  jest.spyOn(global, 'setTimeout').mockImplementation(((run: () => void) => {
    run();
    return 0;
  }) as unknown as typeof setTimeout);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  broadcast.mockReset();
  broadcast.mockResolvedValue({ error: '', status: 'success', hash: HASH });
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ id: 1 }),
  });
});

afterEach(() => jest.restoreAllMocks());

describe('asset description submission', () => {
  it.each([
    { short_description: ' ' },
    { short_description: undefined },
    { project_description: '<p></p>' },
    { short_description: 'あ'.repeat(200) },
    { project_description: 'a'.repeat(50001) },
    { project_description: '<h2></h2><ul><li></li></ul>' },
    { id: undefined },
    { id: '../TKN' },
  ])('refuses invalid input before the broadcast', async overrides => {
    const { status } = await apply(overrides);

    expect(status).toHaveBeenCalledWith(400);
    expect(broadcast).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns the payment hash once the description is saved', async () => {
    const { status, body } = await apply();

    expect(status).toHaveBeenCalledWith(200);
    expect(body).toEqual({ id: 1, hash: HASH });
    const [, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      asset_id: 'TKN-1234',
      short_description: 'Short',
      project_description: '<p>About</p>',
      hash: HASH,
    });
  });

  it('does not save when the payment fails', async () => {
    broadcast.mockResolvedValue({ error: '', status: 'fail', hash: HASH });
    const { status, body } = await apply();

    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain('Payment failed');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('warns that the payment may be out when the broadcast has no hash', async () => {
    broadcast.mockResolvedValue({ error: 'offline', status: '', hash: '' });
    const { status, body } = await apply();

    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain('may have been sent');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns the hash when the payment is not confirmed in time', async () => {
    broadcast.mockResolvedValue({ error: 'not found', status: '', hash: HASH });
    const { status, body } = await apply();

    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain('not confirmed');
    expect(body.error).toContain(HASH);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([
    () => Promise.resolve(reply(502)),
    () => Promise.reject(new Error('offline')),
  ])('returns the hash after three failed saves', async save => {
    (global.fetch as jest.Mock).mockImplementation(save);
    const { status, body } = await apply();

    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(broadcast).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain('not saved');
    expect(body.error).toContain(HASH);
  });

  it.each([reply(201, { id: 1 }), reply(409)])(
    'saves on a retry without paying again',
    async second => {
      (global.fetch as jest.Mock)
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(second);
      const { status, body } = await apply();

      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(broadcast).toHaveBeenCalledTimes(1);
      expect(status).toHaveBeenCalledWith(200);
      expect(body.hash).toBe(HASH);
    },
  );

  it('does not accept a used hash on the first attempt', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(reply(409));
    const { status, body } = await apply();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain(HASH);
  });
});
