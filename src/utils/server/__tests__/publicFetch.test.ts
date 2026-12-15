/**
 * @jest-environment node
 */
import dns from 'dns';
import { EventEmitter } from 'events';
import http from 'http';
import https from 'https';
import { AddressInfo } from 'net';
import { PassThrough } from 'stream';
import { PublicFetchError, fetchPublicJson } from '../publicFetch';
import { PublicUrlValidationError } from '../publicUrl';

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  addresses: dns.LookupAddress[],
) => void;

type ResolveCallback = (
  err: NodeJS.ErrnoException | null,
  addresses: string[],
) => void;

type ScriptedResponse = {
  status: number;
  headers?: Record<string, string>;
  body?: string | Buffer;
};

const familyOf = (address: string): 4 | 6 => (address.includes(':') ? 6 : 4);

const dnsError = (code: string) =>
  Object.assign(new Error(`query ${code}`), { code });

const mockSystemLookup = (answers: Record<string, string[]>) =>
  jest.spyOn(dns, 'lookup').mockImplementation(((
    hostname: string,
    _options: dns.LookupOptions,
    callback: LookupCallback,
  ) => {
    const addresses = (answers[hostname] ?? []).map(address => ({
      address,
      family: familyOf(address),
    }));
    process.nextTick(callback, null, addresses);
  }) as unknown as typeof dns.lookup);

const mockResolver = (answers: Record<string, Array<string[] | 'silent'>>) => {
  const calls: Record<string, number> = {};
  return jest.spyOn(dns, 'Resolver').mockImplementation((() => {
    const picked: Record<string, string[] | 'silent'> = {};
    const pending: ResolveCallback[] = [];

    const answerFor = (hostname: string) => {
      if (!(hostname in picked)) {
        const sequence = answers[hostname] ?? [[]];
        const call = calls[hostname] ?? 0;
        calls[hostname] = call + 1;
        picked[hostname] = sequence[call % sequence.length];
      }
      return picked[hostname];
    };

    const query =
      (family: 4 | 6) => (hostname: string, callback: ResolveCallback) => {
        const answer = answerFor(hostname);
        if (answer === 'silent') {
          pending.push(callback);
          return;
        }
        const ips = answer.filter(address => familyOf(address) === family);
        if (ips.length === 0) {
          process.nextTick(callback, dnsError(dns.NODATA), []);
          return;
        }
        process.nextTick(callback, null, ips);
      };

    return {
      resolve4: query(4),
      resolve6: query(6),
      cancel: jest.fn(() =>
        pending
          .splice(0)
          .forEach(callback =>
            process.nextTick(callback, dnsError(dns.CANCELLED), []),
          ),
      ),
    };
  }) as unknown as (options?: dns.ResolverOptions) => dns.Resolver);
};

const signal = () => new AbortController().signal;

describe('fetchPublicJson over a real socket', () => {
  let server: http.Server;
  let port: number;
  let connections: number;

  beforeEach(async () => {
    connections = 0;
    server = http.createServer((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end('{"secret":true}');
    });
    server.on('connection', () => {
      connections++;
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await new Promise(resolve => server.close(resolve));
  });

  it('reaches the local server when a plain request trusts the resolver', async () => {
    mockSystemLookup({ 'rebind.test': ['127.0.0.1'] });

    const status = await new Promise<number | undefined>((resolve, reject) => {
      http
        .get(`http://rebind.test:${port}/`, { agent: false }, res => {
          res.resume();
          resolve(res.statusCode);
        })
        .on('error', reject);
    });

    expect(status).toBe(200);
    expect(connections).toBe(1);
  });

  it('never connects when the name resolves to a private address', async () => {
    const system = mockSystemLookup({ 'rebind.test': ['8.8.8.8'] });
    mockResolver({ 'rebind.test': [['127.0.0.1']] });

    await expect(
      fetchPublicJson(`http://rebind.test:${port}/`, signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);
    expect(connections).toBe(0);
    expect(system).not.toHaveBeenCalled();
  });

  it('cancels a DNS query that never answers when the signal aborts', async () => {
    const resolver = mockResolver({ 'silent.test': ['silent'] });
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(), 200);

    await expect(
      fetchPublicJson(`http://silent.test:${port}/`, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(Date.now() - started).toBeLessThan(900);
    expect(connections).toBe(0);
    expect(resolver).toHaveBeenCalledTimes(1);
    expect(resolver.mock.results[0].value.cancel).toHaveBeenCalledTimes(1);
  });

  it('never connects to a private literal', async () => {
    const spy = jest.spyOn(dns, 'lookup');
    const resolver = jest.spyOn(dns, 'Resolver');

    await expect(
      fetchPublicJson(`http://127.0.0.1:${port}/`, signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);
    expect(spy).not.toHaveBeenCalled();
    expect(resolver).not.toHaveBeenCalled();
    expect(connections).toBe(0);
  });
});

describe('fetchPublicJson connection path', () => {
  let routes: Record<string, ScriptedResponse>;
  let connected: string[];
  let requests: Array<{ url: URL; options: http.RequestOptions }>;

  const fakeRequest = ((
    url: URL,
    options: http.RequestOptions,
    onResponse: (res: http.IncomingMessage) => void,
  ) => {
    requests.push({ url, options });
    const request = new EventEmitter() as EventEmitter & { end: () => void };
    request.end = () => {
      options.lookup!(url.hostname, { all: true }, (err, addresses) => {
        if (err) {
          request.emit('error', err);
          return;
        }
        const [first] = addresses as dns.LookupAddress[];
        connected.push(first.address);
        const scripted = routes[url.href];
        const response = new PassThrough() as PassThrough & {
          statusCode: number;
          headers: Record<string, string>;
        };
        response.statusCode = scripted.status;
        response.headers = scripted.headers ?? {};
        response.end(scripted.body ?? '');
        onResponse(response as unknown as http.IncomingMessage);
      });
    };
    return request;
  }) as unknown as typeof http.request;

  const json = (body: unknown): ScriptedResponse => ({
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });

  beforeEach(() => {
    routes = {};
    connected = [];
    requests = [];
    jest.spyOn(http, 'request').mockImplementation(fakeRequest);
    jest.spyOn(https, 'request').mockImplementation(fakeRequest);
  });

  afterEach(() => jest.restoreAllMocks());

  it('connects only through the guarded lookup with a fresh agent', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['https://meta.test/1'] = json({ image: 'https://img.test/1.png' });

    await expect(
      fetchPublicJson('https://meta.test/1', signal()),
    ).resolves.toEqual({ image: 'https://img.test/1.png' });

    expect(https.request).toHaveBeenCalledTimes(1);
    expect(http.request).not.toHaveBeenCalled();
    expect(requests[0].url.hostname).toBe('meta.test');
    expect(requests[0].options).toMatchObject({
      method: 'GET',
      agent: false,
      lookup: expect.any(Function),
    });
    expect(connected).toEqual(['8.8.8.8']);
  });

  it('connects to the public answer and refuses the private one of an alternating resolver', async () => {
    const resolver = mockResolver({
      'rebind.test': [['8.8.8.8'], ['127.0.0.1'], ['10.100.0.5']],
    });
    routes['http://rebind.test/1'] = json({ image: 'x' });

    await expect(
      fetchPublicJson('http://rebind.test/1', signal()),
    ).resolves.toEqual({ image: 'x' });
    await expect(
      fetchPublicJson('http://rebind.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);
    await expect(
      fetchPublicJson('http://rebind.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);

    expect(resolver).toHaveBeenCalledTimes(3);
    expect(connected).toEqual(['8.8.8.8']);
  });

  it('applies the guard to a redirect target that resolves privately', async () => {
    mockResolver({
      'meta.test': [['8.8.8.8']],
      'internal.test': [['169.254.169.254']],
    });
    routes['http://meta.test/1'] = {
      status: 302,
      headers: { location: 'http://internal.test/latest/meta-data' },
    };

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);
    expect(connected).toEqual(['8.8.8.8']);
    expect(requests.map(({ url }) => url.hostname)).toEqual([
      'meta.test',
      'internal.test',
    ]);
  });

  it('applies the guard to a redirect target that rebinds', async () => {
    mockResolver({ 'rebind.test': [['8.8.8.8'], ['127.0.0.1']] });
    routes['http://rebind.test/1'] = {
      status: 307,
      headers: { location: '/2' },
    };

    await expect(
      fetchPublicJson('http://rebind.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);
    expect(connected).toEqual(['8.8.8.8']);
  });

  it('does not request a redirect target that is a private literal', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['http://meta.test/1'] = {
      status: 301,
      headers: { location: 'http://[::ffff:7f00:1]:3000/api/settings' },
    };

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicUrlValidationError);
    expect(requests).toHaveLength(1);
  });

  it.each([
    ['an absolute', 'http://meta.test/2'],
    ['an upper-case', 'HTTP://meta.test/2'],
    ['an absolute to another host', 'http://other.test/2'],
  ])(
    'refuses %s https to http redirect without requesting it',
    async (_label, location) => {
      mockResolver({ 'meta.test': [['8.8.8.8']], 'other.test': [['1.1.1.1']] });
      routes['https://meta.test/1'] = { status: 302, headers: { location } };
      routes['http://meta.test/2'] = json({ image: 'downgraded' });
      routes['http://other.test/2'] = json({ image: 'downgraded' });

      await expect(
        fetchPublicJson('https://meta.test/1', signal()),
      ).rejects.toBeInstanceOf(PublicFetchError);
      expect(requests.map(({ url }) => url.href)).toEqual([
        'https://meta.test/1',
      ]);
      expect(http.request).not.toHaveBeenCalled();
      expect(connected).toEqual(['8.8.8.8']);
    },
  );

  it('refuses a downgrade after an upgrade in the same chain', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['http://meta.test/1'] = {
      status: 302,
      headers: { location: 'https://meta.test/2' },
    };
    routes['https://meta.test/2'] = {
      status: 302,
      headers: { location: 'http://meta.test/3' },
    };
    routes['http://meta.test/3'] = json({ image: 'downgraded' });

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicFetchError);
    expect(requests.map(({ url }) => url.href)).toEqual([
      'http://meta.test/1',
      'https://meta.test/2',
    ]);
  });

  it.each([
    ['http', 'https://meta.test/2'],
    ['https', 'https://other.test/2'],
    ['https', '/2'],
    ['https', '//other.test/2'],
    ['http', '/2'],
  ])('follows a redirect from %s to %s', async (from, location) => {
    mockResolver({ 'meta.test': [['8.8.8.8']], 'other.test': [['1.1.1.1']] });
    const target = new URL(location, `${from}://meta.test/1`).href;
    routes[`${from}://meta.test/1`] = { status: 302, headers: { location } };
    routes[target] = json({ image: 'followed' });

    await expect(
      fetchPublicJson(`${from}://meta.test/1`, signal()),
    ).resolves.toEqual({ image: 'followed' });
    expect(requests.map(({ url }) => url.href)).toEqual([
      `${from}://meta.test/1`,
      target,
    ]);
  });

  it('follows a public redirect and stops after three', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['http://meta.test/1'] = { status: 302, headers: { location: '/2' } };
    routes['http://meta.test/2'] = { status: 302, headers: { location: '/3' } };
    routes['http://meta.test/3'] = { status: 302, headers: { location: '/4' } };
    routes['http://meta.test/4'] = json({ image: 'four' });

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).resolves.toEqual({ image: 'four' });

    routes['http://meta.test/4'] = { status: 302, headers: { location: '/5' } };

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicFetchError);
  });

  it.each([
    ['a redirect without location', { status: 302 }],
    ['an upstream error', { ...json({ image: 'x' }), status: 500 }],
    ['a non-JSON content type', { status: 200, body: '{"image":"x"}' }],
    [
      'an HTML body',
      { status: 200, headers: { 'content-type': 'text/html' }, body: '<p>' },
    ],
    [
      'a declared length over 1 MB',
      {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'content-length': String(1024 * 1024 + 1),
        },
        body: '{}',
      },
    ],
    [
      'a streamed body over 1 MB',
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: Buffer.alloc(1024 * 1024 + 1, 0x20),
      },
    ],
  ])('rejects %s', async (_label, scripted) => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['http://meta.test/1'] = scripted as ScriptedResponse;

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).rejects.toBeInstanceOf(PublicFetchError);
  });

  it('rejects a malformed JSON body', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['http://meta.test/1'] = {
      status: 200,
      headers: { 'content-type': 'application/vnd.api+json' },
      body: '{"image":',
    };

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).rejects.toBeInstanceOf(SyntaxError);
  });

  it('accepts a body of exactly 1 MB', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    const body = `"${'a'.repeat(1024 * 1024 - 2)}"`;
    routes['http://meta.test/1'] = {
      status: 200,
      headers: { 'content-type': 'application/json' },
      body,
    };

    await expect(
      fetchPublicJson('http://meta.test/1', signal()),
    ).resolves.toHaveLength(1024 * 1024 - 2);
  });

  it('passes the caller signal to the request', async () => {
    mockResolver({ 'meta.test': [['8.8.8.8']] });
    routes['http://meta.test/1'] = json({});
    const controller = new AbortController();

    await fetchPublicJson('http://meta.test/1', controller.signal);

    expect(requests[0].options.signal).toBe(controller.signal);
  });
});
