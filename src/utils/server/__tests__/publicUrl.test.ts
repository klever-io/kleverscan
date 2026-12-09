/**
 * @jest-environment node
 */
import dns from 'dns';
import {
  PublicUrlValidationError,
  isPrivateAddress,
  lookupPublicAddress,
  parsePublicHttpUrl,
} from '../publicUrl';

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  addresses: dns.LookupAddress[],
) => void;

const mockResolver = (...answers: Array<dns.LookupAddress[] | Error>) => {
  let call = 0;
  return jest.spyOn(dns, 'lookup').mockImplementation(((
    _hostname: string,
    _options: dns.LookupOptions,
    callback: LookupCallback,
  ) => {
    const answer = answers[call % answers.length];
    call++;
    if (answer instanceof Error) {
      process.nextTick(callback, answer, []);
    } else {
      process.nextTick(callback, null, answer);
    }
  }) as unknown as typeof dns.lookup);
};

const lookup = (
  hostname: string,
  options: dns.LookupOptions = {},
): Promise<{
  err: NodeJS.ErrnoException | null;
  address: string | dns.LookupAddress[];
  family?: number;
}> =>
  new Promise(resolve =>
    lookupPublicAddress(hostname, options, (err, address, family) =>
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

describe('lookupPublicAddress', () => {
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
      address: [v6('2001:4860:4860::8888'), v4('8.8.8.8')],
      family: undefined,
    });
  });

  it('resolves once with all addresses and passes the family through', async () => {
    const spy = mockResolver([v6('2001:4860:4860::8888')]);

    await lookup('example.com', { family: 6, hints: dns.ADDRCONFIG });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][1]).toEqual({
      family: 6,
      hints: dns.ADDRCONFIG,
      all: true,
    });
  });

  it.each([
    [[v4('127.0.0.1')]],
    [[v4('10.100.0.5')]],
    [[v4('169.254.169.254')]],
    [[v6('::1')]],
    [[v6('::7f00:1')]],
    [[v6('fec0::1')]],
    [[v6('fe80::1%en0')]],
    [[v4('8.8.8.8'), v4('10.0.0.1')]],
    [[]],
  ])('refuses %j without returning an address', async answer => {
    mockResolver(answer);

    const { err, address } = await lookup('example.com', { all: true });

    expect(err).toBeInstanceOf(PublicUrlValidationError);
    expect(address).toEqual([]);
  });

  it('passes resolver failures through without an address', async () => {
    const failure = Object.assign(new Error('getaddrinfo ENOTFOUND'), {
      code: 'ENOTFOUND',
    });
    mockResolver(failure);

    const { err, address } = await lookup('nxdomain.example.com');

    expect(err).toBe(failure);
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
});
