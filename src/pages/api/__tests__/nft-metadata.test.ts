/**
 * @jest-environment node
 */
import { EventEmitter } from 'events';
import http from 'http';
import https from 'https';
import { NextApiRequest, NextApiResponse } from 'next';
import handler from '../nft-metadata';
import { PublicFetchError, fetchPublicJson } from '@/utils/server/publicFetch';
import { PublicUrlValidationError } from '@/utils/server/publicUrl';

jest.mock('@/utils/server/publicFetch', () => ({
  ...jest.requireActual('@/utils/server/publicFetch'),
  fetchPublicJson: jest.fn(),
}));

const mockFetchPublicJson = fetchPublicJson as jest.MockedFunction<
  typeof fetchPublicJson
>;

const makeReq = (
  query: Record<string, string | string[]>,
  method = 'GET',
): NextApiRequest => ({ method, query }) as unknown as NextApiRequest;

type FakeResponse = {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
  status: jest.Mock<FakeResponse, [number]>;
  json: jest.Mock<FakeResponse, [unknown]>;
  setHeader: jest.Mock<FakeResponse, [string, string]>;
};

const makeRes = (): FakeResponse => {
  const res: FakeResponse = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status: jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body: unknown) => {
      res.body = body;
      return res;
    }),
    setHeader: jest.fn((name: string, value: string) => {
      res.headers[name.toLowerCase()] = value;
      return res;
    }),
  };
  return res;
};

const call = async (
  query: Record<string, string | string[]>,
  method?: string,
) => {
  const res = makeRes();
  await handler(makeReq(query, method), res as unknown as NextApiResponse);
  return res;
};

const assetResponse = (uris: unknown) => ({
  ok: true,
  status: 200,
  json: async () => ({ data: { asset: { uris } } }),
});

const metadataUris = [
  { key: 'Website', value: 'https://example.com' },
  { key: 'metadata', value: 'https://meta.test/collection' },
];

const assetFetch = () => global.fetch as jest.Mock;

beforeEach(() => {
  process.env.DEFAULT_API_HOST = 'https://api.test';
  process.env.DEFAULT_API_VERSION = 'v1.0';
  global.fetch = jest.fn().mockResolvedValue(assetResponse(metadataUris));
  mockFetchPublicJson.mockResolvedValue({
    image: 'https://img.test/1.png',
    name: 'NFT #1',
    secret: 'upstream-only',
  });
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  mockFetchPublicJson.mockReset();
  delete process.env.DEFAULT_API_HOST;
  delete process.env.DEFAULT_API_VERSION;
});

describe('nft-metadata looks the metadata URI up by asset', () => {
  it('fetches the collection asset and then the metadata of the nonce', async () => {
    const res = await call({ collection: 'DVKNFT-1SW5', nonce: '42' });

    expect(assetFetch()).toHaveBeenCalledTimes(1);
    expect(assetFetch().mock.calls[0][0]).toBe(
      'https://api.test/v1.0/assets/DVKNFT-1SW5',
    );
    expect(mockFetchPublicJson).toHaveBeenCalledWith(
      'https://meta.test/collection/42',
      expect.any(AbortSignal),
    );
    expect(res.statusCode).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns only the image of the metadata', async () => {
    const res = await call({ collection: 'DVKNFT-1SW5', nonce: '42' });

    expect(res.body).toEqual({ image: 'https://img.test/1.png' });
  });

  it.each([
    'https://img.test/1.png',
    'http://img.test/1.png',
    'HTTPS://img.test/1.png',
    'ipfs://QmYfL7ZVgByh7mSkZxFnS17CUv7NeoAkB1r9it2AoK5Xhz',
    'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/1.png',
  ])('returns the image %s unchanged', async image => {
    mockFetchPublicJson.mockResolvedValue({ image });

    const res = await call({ collection: 'DVKNFT-1SW5', nonce: '42' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ image });
  });

  it('ignores a url parameter and never fetches it', async () => {
    const res = await call({
      url: 'http://127.0.0.1:3000/api/settings',
    });

    expect(res.statusCode).toBe(400);
    expect(assetFetch()).not.toHaveBeenCalled();
    expect(mockFetchPublicJson).not.toHaveBeenCalled();
  });

  it('uses the metadata URI from the API even when a url is also sent', async () => {
    await call({
      collection: 'DVKNFT-1SW5',
      nonce: '1',
      url: 'https://evil.test/',
    });

    expect(mockFetchPublicJson).toHaveBeenCalledWith(
      'https://meta.test/collection/1',
      expect.any(AbortSignal),
    );
  });

  it.each([
    [{ collection: 'DVKNFT-1SW5' }],
    [{ nonce: '1' }],
    [{ collection: '..', nonce: '1' }],
    [{ collection: 'A/B', nonce: '1' }],
    [{ collection: 'DVKNFT-1SW5?x=', nonce: '1' }],
    [{ collection: 'DVKNFT-1SW5', nonce: '1/../../x' }],
    [{ collection: 'DVKNFT-1SW5', nonce: '-1' }],
    [{ collection: 'DVKNFT-1SW5', nonce: '' }],
    [{ collection: ['A', 'B'], nonce: '1' }],
    [{ collection: 'DVKNFT-1SW5', nonce: ['1', '2'] }],
  ])('rejects %j before any upstream call', async query => {
    const res = await call(query);

    expect(res.statusCode).toBe(400);
    expect(assetFetch()).not.toHaveBeenCalled();
    expect(mockFetchPublicJson).not.toHaveBeenCalled();
  });

  it('rejects other methods', async () => {
    const res = await call({ collection: 'DVKNFT-1SW5', nonce: '1' }, 'POST');

    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET');
    expect(assetFetch()).not.toHaveBeenCalled();
  });
});

describe('nft-metadata answers every failure the same way', () => {
  const abortError = () =>
    Object.assign(new Error('This operation was aborted'), {
      name: 'AbortError',
    });

  const unsafeImages = [
    'javascript:alert(1)',
    'JavaScript:alert(document.cookie)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://img.test/1',
    '/images/1.png',
    'images/1.png',
    '//img.test/1.png',
    '',
  ];

  const failures: Array<[string, () => void]> = [
    [
      'asset lookup non-2xx',
      () => assetFetch().mockResolvedValue({ ok: false, status: 404 }),
    ],
    [
      'asset lookup network error',
      () => assetFetch().mockRejectedValue(new TypeError('fetch failed')),
    ],
    [
      'asset without uris',
      () => assetFetch().mockResolvedValue(assetResponse(null)),
    ],
    [
      'asset without a metadata uri',
      () =>
        assetFetch().mockResolvedValue(
          assetResponse([{ key: 'Website', value: 'https://x.test' }]),
        ),
    ],
    [
      'metadata uri that is not a string',
      () =>
        assetFetch().mockResolvedValue(
          assetResponse([{ key: 'metadata', value: 7 }]),
        ),
    ],
    [
      'blocked address',
      () =>
        mockFetchPublicJson.mockRejectedValue(new PublicUrlValidationError()),
    ],
    [
      'DNS failure',
      () =>
        mockFetchPublicJson.mockRejectedValue(
          Object.assign(new Error('getaddrinfo ENOTFOUND'), {
            code: 'ENOTFOUND',
          }),
        ),
    ],
    [
      'connection refused',
      () =>
        mockFetchPublicJson.mockRejectedValue(
          Object.assign(new Error('connect ECONNREFUSED'), {
            code: 'ECONNREFUSED',
          }),
        ),
    ],
    ['timeout', () => mockFetchPublicJson.mockRejectedValue(abortError())],
    [
      'non-JSON',
      () =>
        mockFetchPublicJson.mockRejectedValue(
          new PublicFetchError('Response is not JSON'),
        ),
    ],
    [
      'too large',
      () =>
        mockFetchPublicJson.mockRejectedValue(
          new PublicFetchError('Response is too large'),
        ),
    ],
    [
      'upstream non-2xx',
      () =>
        mockFetchPublicJson.mockRejectedValue(
          new PublicFetchError('Unexpected status'),
        ),
    ],
    [
      'malformed JSON',
      () => mockFetchPublicJson.mockRejectedValue(new SyntaxError('JSON')),
    ],
    ['metadata array', () => mockFetchPublicJson.mockResolvedValue([])],
    ['metadata null', () => mockFetchPublicJson.mockResolvedValue(null)],
    [
      'metadata without image',
      () => mockFetchPublicJson.mockResolvedValue({ name: 'x' }),
    ],
    [
      'metadata with a non-string image',
      () => mockFetchPublicJson.mockResolvedValue({ image: { url: 'x' } }),
    ],
    ...unsafeImages.map((image): [string, () => void] => [
      `metadata with the image ${JSON.stringify(image)}`,
      () => mockFetchPublicJson.mockResolvedValue({ image }),
    ]),
  ];

  it.each(failures)('%s', async (_label, arrange) => {
    arrange();

    const res = await call({ collection: 'DVKNFT-1SW5', nonce: '1' });

    expect(res.statusCode).toBe(502);
    expect(res.body).toEqual({ error: 'Metadata unavailable' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBeUndefined();
  });

  it('logs only the error kind, never the upstream message', async () => {
    mockFetchPublicJson.mockRejectedValue(
      new Error('connect ECONNREFUSED 10.0.0.5:80'),
    );

    await call({ collection: 'DVKNFT-1SW5', nonce: '1' });

    expect(console.error).toHaveBeenCalledWith(
      'NFT metadata request failed',
      'Error',
    );
  });

  it('aborts the upstream calls after the deadline', async () => {
    jest.useFakeTimers();
    try {
      mockFetchPublicJson.mockImplementation(
        (_url, signal) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () => reject(abortError())),
          ),
      );

      const pending = call({ collection: 'DVKNFT-1SW5', nonce: '1' });
      await jest.advanceTimersByTimeAsync(8_000);
      const res = await pending;

      expect(res.statusCode).toBe(502);
      expect(res.body).toEqual({ error: 'Metadata unavailable' });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('nft-metadata with the real public fetch', () => {
  const redirectingRequest = ((
    url: URL,
    _options: http.RequestOptions,
    onResponse: (res: http.IncomingMessage) => void,
  ) => {
    const request = new EventEmitter() as EventEmitter & { end: () => void };
    request.end = () => {
      const response = Object.assign(new EventEmitter(), {
        statusCode: 302,
        headers: { location: `http://${url.host}/plain` },
        destroy: jest.fn(),
      });
      process.nextTick(onResponse, response);
    };
    return request;
  }) as unknown as typeof https.request;

  it('answers 502 to an https to http redirect without requesting the http target', async () => {
    const actual = jest.requireActual('@/utils/server/publicFetch');
    mockFetchPublicJson.mockImplementation(actual.fetchPublicJson);
    jest.spyOn(https, 'request').mockImplementation(redirectingRequest);
    const httpRequest = jest.spyOn(http, 'request').mockImplementation(() => {
      throw new Error('http.request must not be called');
    });

    const res = await call({ collection: 'DVKNFT-1SW5', nonce: '1' });

    expect(https.request).toHaveBeenCalledTimes(1);
    expect(httpRequest).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(502);
    expect(res.body).toEqual({ error: 'Metadata unavailable' });
    expect(console.error).toHaveBeenCalledWith(
      'NFT metadata request failed',
      'PublicFetchError',
    );
  });
});
