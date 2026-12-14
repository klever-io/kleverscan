/**
 * @jest-environment node
 */
import crypto from 'crypto';
import dgram from 'dgram';
import dns from 'dns';
import {
  PublicUrlValidationError,
  createPublicLookup,
  isPrivateAddress,
  parseIPv6,
  parsePublicHttpUrl,
} from '../publicUrl';

type Answer = dns.LookupAddress[] | Error | 'silent';

type ResolveCallback = (
  err: NodeJS.ErrnoException | null,
  addresses: string[],
) => void;

const RealResolver = dns.Resolver;

const dnsError = (code: string) =>
  Object.assign(new Error(`query ${code}`), { code });

const mockResolver = (...answers: Answer[]) => {
  const queries: Array<{ hostname: string; family: 4 | 6 }> = [];
  const options: Array<dns.ResolverOptions | undefined> = [];
  let call = 0;

  const spy = jest.spyOn(dns, 'Resolver').mockImplementation(((
    resolverOptions?: dns.ResolverOptions,
  ) => {
    const answer = answers[call % answers.length];
    call++;
    options.push(resolverOptions);
    const pending: ResolveCallback[] = [];

    const query =
      (family: 4 | 6) => (hostname: string, callback: ResolveCallback) => {
        queries.push({ hostname, family });
        if (answer === 'silent') {
          pending.push(callback);
          return;
        }
        if (answer instanceof Error) {
          process.nextTick(callback, answer, []);
          return;
        }
        const ips = answer
          .filter(address => address.family === family)
          .map(({ address }) => address);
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

  return { spy, queries, options };
};

type LookupResult = {
  err: NodeJS.ErrnoException | null;
  address: string | dns.LookupAddress[];
  family?: number;
};

const lookup = (
  hostname: string,
  options: dns.LookupOptions = {},
  signal?: AbortSignal,
): Promise<LookupResult> =>
  new Promise(resolve =>
    createPublicLookup(signal)(hostname, options, (err, address, family) =>
      resolve({ err, address, family }),
    ),
  );

const v4 = (address: string): dns.LookupAddress => ({ address, family: 4 });
const v6 = (address: string): dns.LookupAddress => ({ address, family: 6 });

afterEach(() => jest.restoreAllMocks());

describe('parsePublicHttpUrl', () => {
  it.each([
    'file:///etc/passwd',
    'javascript:alert(1)',
    'gopher://example.com/',
    'ftp://example.com/',
    'not-a-url',
    'http://user@example.com/',
    'http://user:pass@example.com/',
  ])('rejects %s', url => {
    expect(() => parsePublicHttpUrl(url)).toThrow(PublicUrlValidationError);
  });

  it.each([
    'http://127.0.0.1/',
    'http://10.0.0.1/',
    'http://0x7f.1/',
    'http://2130706433/',
    'http://[::1]/',
    'http://[::ffff:7f00:1]/',
    'http://[::127.0.0.1]/',
    'http://[fec0::1]/',
    'http://[100::1]/',
    'http://[64:ff9b:1::a00:1]/',
  ])('rejects the private literal %s', url => {
    expect(() => parsePublicHttpUrl(url)).toThrow(PublicUrlValidationError);
  });

  it.each([
    'http://example.com/a',
    'https://example.com/a',
    'http://8.8.8.8/',
    'http://[2001:4860:4860::8888]/',
  ])('accepts %s without resolving it', url => {
    const spy = jest.spyOn(dns, 'lookup');
    expect(parsePublicHttpUrl(url)).toBeInstanceOf(URL);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('parseIPv6', () => {
  const value = (hex: string) => BigInt(`0x${hex}`);

  it.each([
    ['64:ff9b::8.8.8.8', '0064ff9b000000000000000008080808'],
    ['64:ff9b::808:808', '0064ff9b000000000000000008080808'],
    ['64:FF9B::127.0.0.1', '0064ff9b00000000000000007f000001'],
    ['::ffff:10.0.0.1', '00000000000000000000ffff0a000001'],
    ['::1.2.3.4', '00000000000000000000000001020304'],
    ['::0.0.0.0', '00000000000000000000000000000000'],
    ['1:2:3:4:5:6:255.255.255.255', '000100020003000400050006ffffffff'],
    ['::', '00000000000000000000000000000000'],
  ])('parses %s', (address, hex) => {
    expect(parseIPv6(address)).toBe(value(hex));
  });

  it.each([
    '64:ff9b::256.8.8.8',
    '64:ff9b::8.8.8.999',
    '64:ff9b::1000.8.8.8',
    '::ffff:8.8.8',
    '64:ff9b::8.8.8.8.8',
    '64:ff9b:::8.8.8.8',
    '64:ff9b::8.8.8.8:1',
    '64:ff9b::8.8.8.8::',
    '1:2:3:4:5:6:7:8.8.8.8',
    '1.2.3.4',
    '::ffff:8.8.8.x',
    '1::2::3',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    'fe80::1%eth0',
    '',
  ])('rejects the malformed %p', address => {
    expect(parseIPv6(address)).toBeNull();
  });
});

describe('isPrivateAddress', () => {
  it.each([
    ['0.0.0.0', 'unspecified'],
    ['10.1.2.3', 'private 10/8'],
    ['100.64.0.1', 'shared 100.64/10'],
    ['127.0.0.1', 'loopback'],
    ['169.254.169.254', 'link-local / metadata'],
    ['172.16.0.1', 'private 172.16/12'],
    ['192.168.1.1', 'private 192.168/16'],
    ['198.18.0.1', 'benchmarking'],
    ['224.0.0.1', 'multicast'],
    ['255.255.255.255', 'broadcast'],
  ])('blocks IPv4 %s (%s)', address => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each([
    ['::', 'unspecified'],
    ['::1', 'loopback'],
    ['0:0:0:0:0:0:0:1', 'loopback, uncompressed'],
    ['::0001', 'loopback, leading zeros'],
    ['::ffff:127.0.0.1', 'IPv4-mapped dotted'],
    ['::ffff:7f00:1', 'IPv4-mapped hex'],
    ['::FFFF:A00:1', 'IPv4-mapped upper case'],
    ['::127.0.0.1', 'IPv4-compatible dotted'],
    ['::7f00:1', 'IPv4-compatible hex'],
    ['::a00:5', 'IPv4-compatible 10.0.0.5'],
    ['::8.8.8.8', 'IPv4-compatible public'],
    ['::ffff:0:7f00:1', 'IPv4-translated'],
    ['64:ff9b::7f00:1', 'NAT64 to loopback'],
    ['64:ff9b:1::a00:1', 'local-use NAT64 64:ff9b:1::/48'],
    ['100::1', 'discard 100::/64'],
    ['100:0:0:1::1', 'dummy prefix 100:0:0:1::/64'],
    ['2001::1', 'Teredo 2001::/32'],
    ['2001:2::1', 'benchmarking 2001:2::/48'],
    ['2001:10::1', 'ORCHID 2001:10::/28'],
    ['2001:20::1', 'ORCHIDv2 2001:20::/28'],
    ['2001:db8::1', 'documentation 2001:db8::/32'],
    ['2002:7f00:1::1', '6to4'],
    ['3fff::1', 'documentation 3fff::/20'],
    ['5f00::1', 'SRv6 SIDs 5f00::/16'],
    ['fc00::1', 'unique local'],
    ['fd12:3456::1', 'unique local fd00::/8'],
    ['fe80::1', 'link-local'],
    ['fe80::1%eth0', 'link-local with zone id'],
    ['fec0::1', 'site-local fec0::/10'],
    ['feff::1', 'site-local upper bound'],
    ['ff02::1', 'multicast'],
    ['4000::1', 'reserved outside 2000::/3'],
    ['64:ff9b::127.0.0.1', 'NAT64 dotted to loopback'],
    ['64:ff9b::10.0.0.1', 'NAT64 dotted to private 10/8'],
    ['64:ff9b::169.254.169.254', 'NAT64 dotted to metadata'],
    ['64:FF9B::192.168.1.1', 'NAT64 dotted upper case'],
    ['64:ff9b:0:0:0:0:127.0.0.1', 'NAT64 dotted, uncompressed'],
    ['64:ff9b:1::8.8.8.8', 'local-use NAT64 dotted'],
    ['::ffff:10.0.0.1', 'IPv4-mapped dotted private'],
    ['::ffff:0:127.0.0.1', 'IPv4-translated dotted'],
    ['::1.2.3.4', 'IPv4-compatible dotted'],
    ['1:2:3:4:5:6:8.8.8.8', 'dotted tail outside 2000::/3'],
  ])('blocks IPv6 %s (%s)', address => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '2001:4860:4860::8888',
    '2606:4700:4700::1111',
    '2a00:1450:4001:80b::200e',
    '::ffff:808:808',
    '64:ff9b::808:808',
    '64:ff9b::8.8.8.8',
    '64:FF9B::1.1.1.1',
    '64:ff9b::93.184.216.34',
    '64:ff9b::0:8.8.8.8',
    '64:ff9b:0:0:0:0:8.8.8.8',
    '::ffff:8.8.8.8',
    '2001:4860:4860:0:0:0:8.8.8.8',
  ])('allows public %s', address => {
    expect(isPrivateAddress(address)).toBe(false);
  });

  it.each(['', 'example.com', '1.2.3', '1::2::3'])(
    'treats the non-address %p as private',
    address => {
      expect(isPrivateAddress(address)).toBe(true);
    },
  );
});

describe('createPublicLookup', () => {
  it('returns the checked address and family when one address is asked for', async () => {
    mockResolver([v4('8.8.8.8')]);

    await expect(lookup('example.com')).resolves.toEqual({
      err: null,
      address: '8.8.8.8',
      family: 4,
    });
  });

  it('returns every checked address when all are asked for', async () => {
    mockResolver([v6('2001:4860:4860::8888'), v4('8.8.8.8')]);

    await expect(lookup('example.com', { all: true })).resolves.toEqual({
      err: null,
      address: [v4('8.8.8.8'), v6('2001:4860:4860::8888')],
      family: undefined,
    });
  });

  it('resolves through a bounded c-ares resolver and never through dns.lookup', async () => {
    const system = jest.spyOn(dns, 'lookup');
    const { spy, options } = mockResolver([v4('8.8.8.8')]);

    await lookup('example.com', { all: true });

    expect(system).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(options).toEqual([{ timeout: 1_000, tries: 2 }]);
  });

  it.each([
    [undefined, [4, 6]],
    [0, [4, 6]],
    [4, [4]],
    ['IPv4', [4]],
    [6, [6]],
    ['IPv6', [6]],
  ])('asks only for the records of family %p', async (family, expected) => {
    const { queries } = mockResolver([
      v4('8.8.8.8'),
      v6('2001:4860:4860::8888'),
    ]);

    const { err } = await lookup('example.com', {
      family: family as dns.LookupOptions['family'],
      all: true,
    });

    expect(err).toBeNull();
    expect(queries).toEqual(
      expected.map(f => ({ hostname: 'example.com', family: f })),
    );
  });

  it('returns the family that answered when the other has no records', async () => {
    mockResolver([v6('2001:4860:4860::8888')]);

    await expect(lookup('example.com')).resolves.toEqual({
      err: null,
      address: '2001:4860:4860::8888',
      family: 6,
    });
  });

  it.each([
    [[v4('127.0.0.1')]],
    [[v4('10.100.0.5')]],
    [[v4('169.254.169.254')]],
    [[v6('::1')]],
    [[v6('::7f00:1')]],
    [[v6('fec0::1')]],
    [[v6('fe80::1')]],
    [[v4('8.8.8.8'), v4('10.0.0.1')]],
    [[v4('8.8.8.8'), v6('::1')]],
    [[v6('2001:4860:4860::8888'), v4('127.0.0.1')]],
    [[v6('::ffff:127.0.0.1')]],
    [[v6('64:ff9b::10.0.0.1')]],
  ])('refuses %j without returning an address', async answer => {
    mockResolver(answer);

    const { err, address } = await lookup('example.com', { all: true });

    expect(err).toBeInstanceOf(PublicUrlValidationError);
    expect(address).toEqual([]);
  });

  it.each(['64:ff9b::8.8.8.8', '::ffff:8.8.8.8'])(
    'returns the dotted public answer %s',
    async address => {
      mockResolver([v6(address)]);

      await expect(lookup('example.com', { all: true })).resolves.toEqual({
        err: null,
        address: [v6(address)],
        family: undefined,
      });
    },
  );

  it('passes resolver failures through without an address', async () => {
    const failure = dnsError(dns.NOTFOUND);
    mockResolver(failure);

    const { err, address } = await lookup('nxdomain.example.com');

    expect(err).toBe(failure);
    expect(address).toEqual([]);
  });

  it('fails without an address when neither family has records', async () => {
    mockResolver([]);

    const { err, address } = await lookup('example.com', { all: true });

    expect(err?.code).toBe(dns.NODATA);
    expect(address).toEqual([]);
  });

  it.each([
    [dns.NODATA, dns.TIMEOUT, dns.TIMEOUT],
    [dns.SERVFAIL, dns.NODATA, dns.SERVFAIL],
    [dns.NOTFOUND, dns.NODATA, dns.NOTFOUND],
  ])('reports A %s and AAAA %s as %s', async (aCode, aaaaCode, expected) => {
    jest.spyOn(dns, 'Resolver').mockImplementation((() => ({
      resolve4: (_hostname: string, callback: ResolveCallback) =>
        process.nextTick(callback, dnsError(aCode), []),
      resolve6: (_hostname: string, callback: ResolveCallback) =>
        process.nextTick(callback, dnsError(aaaaCode), []),
      cancel: jest.fn(),
    })) as unknown as (options?: dns.ResolverOptions) => dns.Resolver);

    const { err, address } = await lookup('example.com', { all: true });

    expect(err?.code).toBe(expected);
    expect(address).toEqual([]);
  });

  it('never hands out the private answer of a resolver that alternates', async () => {
    mockResolver([v4('8.8.8.8')], [v4('127.0.0.1')]);

    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await lookup('rebind.example.com'));
    }

    expect(results.map(({ address }) => address)).toEqual([
      '8.8.8.8',
      [],
      '8.8.8.8',
      [],
    ]);
    expect(results[1].err).toBeInstanceOf(PublicUrlValidationError);
    expect(results[3].err).toBeInstanceOf(PublicUrlValidationError);
  });

  it.each(['localhost', 'LOCALHOST', 'localhost.', 'api.localhost'])(
    'refuses %s without querying DNS',
    async hostname => {
      const { spy } = mockResolver([v4('8.8.8.8')]);

      const { err, address } = await lookup(hostname, { all: true });

      expect(err).toBeInstanceOf(PublicUrlValidationError);
      expect(address).toEqual([]);
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['8.8.8.8', {}, { err: null, address: '8.8.8.8', family: 4 }],
    [
      '2001:4860:4860::8888',
      { all: true },
      { err: null, address: [v6('2001:4860:4860::8888')], family: undefined },
    ],
  ])(
    'answers the public literal %s without querying DNS',
    async (hostname, options, expected) => {
      const { spy } = mockResolver([v4('1.1.1.1')]);

      await expect(lookup(hostname, options)).resolves.toEqual(expected);
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['127.0.0.1', {}],
    ['::1', {}],
    ['8.8.8.8', { family: 6 }],
    ['2001:4860:4860::8888', { family: 4 }],
  ])('refuses the literal %s with options %j', async (hostname, options) => {
    const { spy } = mockResolver([v4('1.1.1.1')]);

    const { err, address } = await lookup(hostname, options);

    expect(err).toBeInstanceOf(PublicUrlValidationError);
    expect(address).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('fails without querying when the signal is already aborted', async () => {
    const { spy } = mockResolver([v4('8.8.8.8')]);
    const controller = new AbortController();
    controller.abort();

    const { err, address } = await lookup('example.com', {}, controller.signal);

    expect(err?.code).toBe(dns.CANCELLED);
    expect(address).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('cancels the pending query when the signal aborts', async () => {
    mockResolver('silent');
    const controller = new AbortController();
    const callback = jest.fn();

    createPublicLookup(controller.signal)('example.com', {}, callback);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(callback).not.toHaveBeenCalled();

    const resolver = (dns.Resolver as unknown as jest.Mock).mock.results[0]
      .value;
    controller.abort();
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(resolver.cancel).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0].code).toBe(dns.CANCELLED);
    expect(callback.mock.calls[0][1]).toEqual([]);
  });

  it('stops listening to the signal once the query answers', async () => {
    mockResolver([v4('8.8.8.8')]);
    const controller = new AbortController();
    const remove = jest.spyOn(controller.signal, 'removeEventListener');

    await lookup('example.com', {}, controller.signal);
    controller.abort();

    const resolver = (dns.Resolver as unknown as jest.Mock).mock.results[0]
      .value;
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(resolver.cancel).not.toHaveBeenCalled();
  });
});

describe('createPublicLookup against a DNS server that never answers', () => {
  let server: dgram.Socket;
  let queries: number;
  let resolvers: dns.Resolver[];

  beforeEach(async () => {
    queries = 0;
    resolvers = [];
    server = dgram.createSocket('udp4');
    server.on('message', () => {
      queries++;
    });
    await new Promise<void>(resolve => server.bind(0, '127.0.0.1', resolve));
    const silent = `127.0.0.1:${server.address().port}`;

    jest.spyOn(dns, 'Resolver').mockImplementation(((
      options?: dns.ResolverOptions,
    ) => {
      const resolver = new RealResolver(options);
      resolver.setServers([silent]);
      jest.spyOn(resolver, 'cancel');
      resolvers.push(resolver);
      return resolver;
    }) as unknown as (options?: dns.ResolverOptions) => dns.Resolver);
  });

  afterEach(async () => {
    resolvers.forEach(resolver => resolver.cancel());
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it('fails at the request timeout and cancels the query', async () => {
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(), 200);

    const { err, address } = await lookup(
      'silent.example.com',
      { all: true },
      controller.signal,
    );
    const elapsed = Date.now() - started;

    expect(err?.code).toBe(dns.CANCELLED);
    expect(address).toEqual([]);
    expect(elapsed).toBeGreaterThanOrEqual(150);
    expect(elapsed).toBeLessThan(900);
    expect(queries).toBeGreaterThan(0);
    expect(resolvers[0].cancel).toHaveBeenCalledTimes(1);
  });

  it('gives up on its own well before the 8 second request deadline', async () => {
    const started = Date.now();

    const { err, address } = await lookup('silent.example.com', {
      family: 4,
    });
    const elapsed = Date.now() - started;

    expect(err?.code).toBe(dns.TIMEOUT);
    expect(address).toEqual([]);
    expect(elapsed).toBeLessThan(7_000);
  }, 10_000);

  it('leaves the libuv threadpool free while queries hang', async () => {
    const controller = new AbortController();
    const hanging = Array.from({ length: 16 }, (_, i) =>
      lookup(`silent-${i}.example.com`, { all: true }, controller.signal),
    );
    await new Promise(resolve => setTimeout(resolve, 50));

    const started = Date.now();
    await Promise.all(
      Array.from(
        { length: 8 },
        () =>
          new Promise((resolve, reject) =>
            crypto.pbkdf2('p', 's', 1, 32, 'sha256', (err, key) =>
              err ? reject(err) : resolve(key),
            ),
          ),
      ),
    );
    const threadpoolWork = Date.now() - started;
    controller.abort();
    const results = await Promise.all(hanging);

    expect(threadpoolWork).toBeLessThan(500);
    expect(results.every(({ err }) => err?.code === dns.CANCELLED)).toBe(true);
  });
});
