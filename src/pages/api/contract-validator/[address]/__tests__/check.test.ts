import { NextApiRequest, NextApiResponse } from 'next';
import { EventEmitter } from 'events';
import { verifyWindowedSignature } from '../../_verifySignature';
import handler from '../check';

jest.mock('../../_verifySignature', () => ({
  verifyWindowedSignature: jest.fn(),
}));

const mockVerify = verifyWindowedSignature as jest.MockedFunction<
  typeof verifyWindowedSignature
>;

const CONTRACT_ADDRESS =
  'klv1qqqqqqqqqqqqqpgq0mkvrke3yjeyzafm0mwz6zqjsvppsel0veys5m7dwn';
const WALLET_ADDRESS =
  'klv1fr724pjdjp3l8unuvgda0k6vt06d875hj7t5ggrxymzcg3jcveysejzljc';
const PAYMENT_TX_HASH = 'a'.repeat(64);
const FILE_SHA256 = 'b'.repeat(64);

const signedQuery = {
  address: CONTRACT_ADDRESS,
  payment_tx_hash: PAYMENT_TX_HASH,
  file_sha256: FILE_SHA256,
  ksc_version: '0.45.0',
  rust_version: '1.80.0',
};

const signedHeaders = {
  'content-type': 'multipart/form-data; boundary=xyz',
  'x-wallet-address': WALLET_ADDRESS,
  'x-wallet-signature': 'c2lnbmF0dXJl',
};

function makeStreamReq(
  overrides: Record<string, unknown> = {},
): NextApiRequest {
  const emitter = new EventEmitter();
  setTimeout(() => {
    emitter.emit('data', Buffer.from('body'));
    emitter.emit('end');
  }, 0);
  return {
    method: 'POST',
    query: signedQuery,
    headers: signedHeaders,
    on: emitter.on.bind(emitter),
    ...overrides,
  } as unknown as NextApiRequest;
}

function makeRes() {
  const json = jest.fn();
  const send = jest.fn();
  const status = jest.fn(() => ({ json, send }));
  const setHeader = jest.fn();
  return {
    res: { status, setHeader } as unknown as NextApiResponse,
    json,
    send,
    status,
    setHeader,
  };
}

function upstream(
  statusCode: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const all: Record<string, string> = {
    'content-type': 'application/json',
    ...headers,
  };
  return {
    status: statusCode,
    headers: { get: (name: string) => all[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

const originalEnv = process.env;

beforeEach(() => {
  process.env = {
    ...originalEnv,
    DEFAULT_CONTRACT_VALIDATOR_URL: 'https://validator.example.com',
    DEFAULT_CONTRACT_VALIDATOR_KEY: 'test-key',
  };
  global.fetch = jest.fn();
  mockVerify.mockReset();
  mockVerify.mockResolvedValue(true);
});

afterEach(() => {
  process.env = originalEnv;
  jest.restoreAllMocks();
});

describe('POST /api/contract-validator/[address]/check', () => {
  it('returns 405 for non-POST methods', async () => {
    const { res, status, json } = makeRes();
    await handler(makeStreamReq({ method: 'GET' }), res);
    expect(status).toHaveBeenCalledWith(405);
    expect(json).toHaveBeenCalledWith({ message: 'Method not allowed' });
  });

  it('returns 400 when address is not a valid klv1 address', async () => {
    const { res, status, json } = makeRes();
    await handler(
      makeStreamReq({ query: { ...signedQuery, address: 'notanaddress' } }),
      res,
    );
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({ message: 'Invalid contract address' });
  });

  it('returns 500 when validator URL is not configured', async () => {
    delete process.env.DEFAULT_CONTRACT_VALIDATOR_URL;
    const { res, status, json } = makeRes();
    await handler(makeStreamReq(), res);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      message: 'Contract validator URL not configured',
    });
  });

  it('returns 401 without calling upstream when the wallet address header is missing', async () => {
    const { res, status, json } = makeRes();
    const { 'x-wallet-address': _, ...headers } = signedHeaders;
    await handler(makeStreamReq({ headers }), res);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({
      message: 'Missing or invalid wallet address',
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('returns 401 without calling upstream when the wallet address is malformed', async () => {
    const { res, status } = makeRes();
    await handler(
      makeStreamReq({
        headers: { ...signedHeaders, 'x-wallet-address': 'klv1short' },
      }),
      res,
    );
    expect(status).toHaveBeenCalledWith(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns 401 without calling upstream when the signature header is missing', async () => {
    const { res, status, json } = makeRes();
    const { 'x-wallet-signature': _, ...headers } = signedHeaders;
    await handler(makeStreamReq({ headers }), res);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ message: 'Missing wallet signature' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns 401 without calling upstream when the signature is invalid', async () => {
    mockVerify.mockResolvedValueOnce(false);
    const { res, status, json } = makeRes();
    await handler(makeStreamReq(), res);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ message: 'Invalid wallet signature' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['payment_tx_hash is missing', { payment_tx_hash: undefined }],
    ['payment_tx_hash is not 64 hex', { payment_tx_hash: 'abc' }],
    ['file_sha256 is missing', { file_sha256: undefined }],
    ['file_sha256 is uppercase', { file_sha256: 'B'.repeat(64) }],
    ['ksc_version is missing', { ksc_version: undefined }],
    ['a value is repeated', { rust_version: ['1.80.0', '1.81.0'] }],
    ['ksc_version contains a space', { ksc_version: '0.45 .0' }],
    ['rust_version contains a tab', { rust_version: '1.80\t.0' }],
  ])('returns 400 without calling upstream when %s', async (_, patch) => {
    const { res, status, json } = makeRes();
    await handler(makeStreamReq({ query: { ...signedQuery, ...patch } }), res);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      message: 'Missing or invalid check parameters',
    });
    expect(mockVerify).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('verifies the signature over the check message rebuilt from the query', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      upstream(202, { jobId: 7, message: 'check queued' }),
    );
    const { res } = makeRes();
    await handler(makeStreamReq(), res);

    const [signature, wallet, buildMessage] = mockVerify.mock.calls[0];
    expect(signature).toBe('c2lnbmF0dXJl');
    expect(wallet).toBe(WALLET_ADDRESS);
    expect(buildMessage(1700000040000)).toBe(
      `Submit check for contract ${CONTRACT_ADDRESS} payment ${PAYMENT_TX_HASH} file ${FILE_SHA256} ksc 0.45.0 rust 1.80.0 wasmopt  at 1700000040000`,
    );
  });

  it('streams the body upstream with the API key and the wallet headers', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      upstream(202, { jobId: 7, message: 'check queued' }),
    );
    const { res, status, json } = makeRes();
    await handler(makeStreamReq(), res);

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe(
      `https://validator.example.com/contract/${CONTRACT_ADDRESS}/check?payment_tx_hash=${PAYMENT_TX_HASH}&ksc_version=0.45.0&rust_version=1.80.0`,
    );
    expect(options.method).toBe('POST');
    expect(options.headers).toHaveProperty('X-API-KEY');
    expect(options.headers['X-Wallet-Address']).toBe(WALLET_ADDRESS);
    expect(options.headers['X-Wallet-Signature']).toBe('c2lnbmF0dXJl');
    expect(status).toHaveBeenCalledWith(202);
    expect(json).toHaveBeenCalledWith({ jobId: 7, message: 'check queued' });
  });

  it('passes a 429 through with its Retry-After header', async () => {
    const body = {
      message: 'too many checks for this wallet',
      retryAfterSeconds: 42,
    };
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      upstream(429, body, { 'retry-after': '42' }),
    );
    const { res, status, json, setHeader } = makeRes();
    await handler(makeStreamReq(), res);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '42');
    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith(body);
  });

  it('does not set Retry-After when upstream sends none', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      upstream(403, { message: 'payment was sent by another wallet' }),
    );
    const { res, status, setHeader } = makeRes();
    await handler(makeStreamReq(), res);
    expect(setHeader).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(403);
  });

  it('returns 504 when upstream times out', async () => {
    const abortErr = Object.assign(new Error('aborted'), {
      name: 'AbortError',
    });
    (global.fetch as jest.Mock).mockRejectedValueOnce(abortErr);
    const { res, status, json } = makeRes();
    await handler(makeStreamReq(), res);
    expect(status).toHaveBeenCalledWith(504);
    expect(json).toHaveBeenCalledWith({
      message: 'Upstream validator timeout',
    });
  });

  it('returns 502 for other upstream errors', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(
      new Error('network error'),
    );
    const { res, status, json } = makeRes();
    await handler(makeStreamReq(), res);
    expect(status).toHaveBeenCalledWith(502);
    expect(json).toHaveBeenCalledWith({
      message: 'Upstream validator request failed',
    });
  });
});
