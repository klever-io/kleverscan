import dns from 'dns';
import net from 'net';

const PRIVATE_IPV4_RANGES: Array<[number, number]> = [
  [0x00000000, 0xff000000],
  [0x0a000000, 0xff000000],
  [0x64400000, 0xffc00000],
  [0x7f000000, 0xff000000],
  [0xa9fe0000, 0xffff0000],
  [0xac100000, 0xfff00000],
  [0xc0000000, 0xffffff00],
  [0xc0000200, 0xffffff00],
  [0xc0a80000, 0xffff0000],
  [0xc6120000, 0xfffe0000],
  [0xc6336400, 0xffffff00],
  [0xcb007100, 0xffffff00],
  [0xe0000000, 0xf0000000],
  [0xf0000000, 0xf0000000],
  [0xffffffff, 0xffffffff],
];

const IPV6_GLOBAL_UNICAST: [bigint, bigint] = [
  BigInt('0x2000') << BigInt(112),
  BigInt(3),
];

const IPV6_SPECIAL_RANGES: Array<[bigint, bigint]> = [
  [BigInt('0x2001') << BigInt(112), BigInt(23)],
  [BigInt('0x2002') << BigInt(112), BigInt(16)], // 6to4 2002::/16
  [BigInt('0x20010db8') << BigInt(96), BigInt(32)],
  [BigInt('0x3fff') << BigInt(112), BigInt(20)],
];

export class PublicUrlValidationError extends Error {
  constructor(message = 'Invalid URL') {
    super(message);
    this.name = 'PublicUrlValidationError';
  }
}

const ipv4ToNumber = (address: string): number =>
  address.split('.').reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>>
  0;

const isPrivateIPv4 = (address: string): boolean => {
  const value = ipv4ToNumber(address);
  return PRIVATE_IPV4_RANGES.some(
    ([range, mask]) => (value & mask) === (range & mask),
  );
};

const expandDottedTail = (address: string): string | null => {
  const match = address.match(
    /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/,
  );

  if (!match) {
    return address.includes('.') ? null : address;
  }

  const octets = match.slice(2).map(Number);

  if (octets.some(octet => octet > 255)) {
    return null;
  }

  const high = ((octets[0] << 8) | octets[1]).toString(16);
  const low = ((octets[2] << 8) | octets[3]).toString(16);
  return `${match[1]}${high}:${low}`;
};

export const parseIPv6 = (address: string): bigint | null => {
  const expanded = expandDottedTail(address.toLowerCase());

  if (expanded === null) {
    return null;
  }

  const halves = expanded.split('::');

  if (halves.length > 2) {
    return null;
  }

  const [left, right = ''] = halves;
  const leftParts = left ? left.split(':') : [];
  const rightParts = right ? right.split(':') : [];
  const missingGroups = 8 - leftParts.length - rightParts.length;

  if (missingGroups < 0 || (halves.length === 1 && missingGroups !== 0)) {
    return null;
  }

  const groups = [
    ...leftParts,
    ...Array(missingGroups).fill('0'),
    ...rightParts,
  ];

  if (
    groups.length !== 8 ||
    groups.some(group => !/^[0-9a-f]{1,4}$/.test(group))
  ) {
    return null;
  }

  return groups.reduce(
    (acc, group) => (acc << BigInt(16)) + BigInt(parseInt(group, 16)),
    BigInt(0),
  );
};

const isInIPv6Range = (
  address: bigint,
  range: bigint,
  prefixLength: bigint,
): boolean => {
  const shift = BigInt(128) - prefixLength;
  return address >> shift === range >> shift;
};

const bigintToIPv4 = (value: bigint): string => {
  const n = Number(value & BigInt(0xffffffff));
  return [
    (n >>> 24) & 0xff,
    (n >>> 16) & 0xff,
    (n >>> 8) & 0xff,
    n & 0xff,
  ].join('.');
};

const isPrivateIPv6 = (address: string): boolean => {
  const parsed = parseIPv6(address);

  if (parsed === null) {
    return true;
  }

  // ::ffff:0:0/96 — IPv4-mapped hex form (e.g. ::ffff:7f00:1 = 127.0.0.1)
  // group 5 (bits 32-47) = 0xffff, prefix 96 → range BigInt('0xffff') << 32n
  if (isInIPv6Range(parsed, BigInt('0xffff') << BigInt(32), BigInt(96))) {
    return isPrivateIPv4(bigintToIPv4(parsed));
  }

  // 64:ff9b::/96 — NAT64 (embeds IPv4 in low 32 bits)
  if (isInIPv6Range(parsed, BigInt('0x0064ff9b') << BigInt(96), BigInt(96))) {
    return isPrivateIPv4(bigintToIPv4(parsed));
  }

  if (!isInIPv6Range(parsed, ...IPV6_GLOBAL_UNICAST)) {
    return true;
  }

  return IPV6_SPECIAL_RANGES.some(([range, prefixLength]) =>
    isInIPv6Range(parsed, range, prefixLength),
  );
};

export const isPrivateAddress = (address: string): boolean => {
  if (net.isIP(address) === 4) {
    return isPrivateIPv4(address);
  }

  if (net.isIP(address) === 6) {
    return isPrivateIPv6(address);
  }

  return true;
};

export const parsePublicHttpUrl = (rawUrl: string): URL => {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(rawUrl);
  } catch (_) {
    throw new PublicUrlValidationError();
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new PublicUrlValidationError();
  }

  if (!parsedUrl.hostname || parsedUrl.username || parsedUrl.password) {
    throw new PublicUrlValidationError();
  }

  // WHATWG URL returns "[::1]" for IPv6 literals; strip brackets before net.isIP
  const host = parsedUrl.hostname.replace(/^\[|\]$/g, '');

  if (net.isIP(host) && isPrivateAddress(host)) {
    throw new PublicUrlValidationError();
  }

  return parsedUrl;
};

const DNS_TIMEOUT_MS = 1_000;
const DNS_TRIES = 2;

const isLocalhostName = (hostname: string): boolean => {
  const name = hostname.toLowerCase().replace(/\.$/, '');
  return name === 'localhost' || name.endsWith('.localhost');
};

const toFamily = (family: dns.LookupOptions['family']): 0 | 4 | 6 => {
  if (family === 4 || family === 'IPv4') return 4;
  if (family === 6 || family === 'IPv6') return 6;
  return 0;
};

const resolveFamily = (
  resolver: dns.Resolver,
  hostname: string,
  family: 4 | 6,
): Promise<dns.LookupAddress[]> =>
  new Promise((resolve, reject) => {
    const onAnswer = (error: NodeJS.ErrnoException | null, ips: string[]) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(ips.map(address => ({ address, family })));
    };

    if (family === 4) {
      resolver.resolve4(hostname, onAnswer);
    } else {
      resolver.resolve6(hostname, onAnswer);
    }
  });

const resolveAddresses = async (
  resolver: dns.Resolver,
  hostname: string,
  family: 0 | 4 | 6,
): Promise<dns.LookupAddress[]> => {
  const families: Array<4 | 6> = family === 0 ? [4, 6] : [family];
  const results = await Promise.allSettled(
    families.map(f => resolveFamily(resolver, hostname, f)),
  );
  const addresses = results.flatMap(result =>
    result.status === 'fulfilled' ? result.value : [],
  );

  const failures = results
    .filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    )
    .map(result => result.reason);

  if (addresses.length === 0 && failures.length > 0) {
    throw (
      failures.find(
        error => ![dns.NODATA, dns.NOTFOUND].includes(error?.code),
      ) ?? failures[0]
    );
  }

  return addresses;
};

const resolveLiteral = (
  hostname: string,
  family: 0 | 4 | 6,
): dns.LookupAddress[] => {
  const literalFamily = net.isIP(hostname) as 4 | 6;

  if (family !== 0 && family !== literalFamily) {
    return [];
  }

  return [{ address: hostname, family: literalFamily }];
};

export const createPublicLookup =
  (signal?: AbortSignal): net.LookupFunction =>
  (hostname, options, callback) => {
    let detach = () => {};

    const finish = (
      error: NodeJS.ErrnoException | null,
      addresses: dns.LookupAddress[],
    ) => {
      detach();

      if (error) {
        callback(error, []);
        return;
      }

      if (
        addresses.length === 0 ||
        addresses.some(({ address }) => isPrivateAddress(address))
      ) {
        callback(new PublicUrlValidationError(), []);
        return;
      }

      if (options.all) {
        callback(null, addresses);
        return;
      }

      callback(null, addresses[0].address, addresses[0].family);
    };

    const family = toFamily(options.family);

    if (net.isIP(hostname)) {
      process.nextTick(finish, null, resolveLiteral(hostname, family));
      return;
    }

    if (isLocalhostName(hostname)) {
      process.nextTick(finish, null, []);
      return;
    }

    if (signal?.aborted) {
      process.nextTick(
        finish,
        Object.assign(new Error('DNS lookup aborted'), {
          code: dns.CANCELLED,
        }),
        [],
      );
      return;
    }

    const resolver = new dns.Resolver({
      timeout: DNS_TIMEOUT_MS,
      tries: DNS_TRIES,
    });
    const cancel = () => resolver.cancel();

    signal?.addEventListener('abort', cancel, { once: true });
    detach = () => signal?.removeEventListener('abort', cancel);

    resolveAddresses(resolver, hostname, family).then(
      addresses => finish(null, addresses),
      error => finish(error, []),
    );
  };
