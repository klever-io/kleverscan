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

beforeEach(() => {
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
  ])('refuses invalid descriptions before the broadcast', async overrides => {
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

  it.each([
    { error: 'refused', status: '', hash: '' },
    { error: '', status: 'fail', hash: HASH },
  ])('does not save when the payment fails', async result => {
    broadcast.mockResolvedValue(result);
    const { status, body } = await apply();

    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain('Payment failed');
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
    () =>
      Promise.resolve({
        ok: false,
        status: 502,
        text: async () => 'bad gateway',
      }),
    () => Promise.reject(new Error('offline')),
  ])('returns the hash when a paid description is not saved', async reply => {
    (global.fetch as jest.Mock).mockImplementation(reply);
    const { status, body } = await apply();

    expect(status).toHaveBeenCalledWith(400);
    expect(body.error).toContain('not saved');
    expect(body.error).toContain(HASH);
  });
});
