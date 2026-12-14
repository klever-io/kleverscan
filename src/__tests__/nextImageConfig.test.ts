/**
 * @jest-environment node
 */
import dnsPromises from 'dns/promises';
import http from 'http';
import { AddressInfo } from 'net';
import path from 'path';
import { PHASE_PRODUCTION_SERVER } from 'next/constants';
import loadConfig from 'next/dist/server/config';
import {
  ImageOptimizerCache,
  fetchExternalImage,
} from 'next/dist/server/image-optimizer';
import { ImageError } from 'next/dist/server/image-optimizer/image-error';
import type { NextConfigComplete } from 'next/dist/server/config-shared';

type Hit = { url?: string };

const listen = (
  handler: http.RequestListener,
): Promise<{ server: http.Server; port: number; hits: Hit[] }> => {
  const hits: Hit[] = [];
  const server = http.createServer((req, res) => {
    hits.push({ url: req.url });
    handler(req, res);
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: (server.address() as AddressInfo).port, hits });
    });
  });
};

const close = (server: http.Server) =>
  new Promise<void>(resolve => {
    server.closeAllConnections();
    server.close(() => resolve());
  });

const closedPort = async () => {
  const { server, port } = await listen((_req, res) => res.end());
  await close(server);
  return port;
};

const captureError = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error('expected the fetch to be refused');
};

describe('next.config.js images', () => {
  let config: NextConfigComplete;

  const validate = (url: string) =>
    ImageOptimizerCache.validateParams(
      { headers: { accept: 'image/webp' } } as never,
      { url, w: String(config.images.deviceSizes[0]), q: '75' },
      config,
      false,
    );

  const fetchWithConfig = (href: string) =>
    fetchExternalImage(
      href,
      config.images.dangerouslyAllowLocalIP,
      config.images.maximumResponseBody,
      config.images.maximumRedirects,
    );

  beforeAll(async () => {
    const rootDir = path.join(__dirname, '..', '..');
    const userConfig = jest.requireActual(path.join(rootDir, 'next.config.js'));
    config = (await loadConfig(PHASE_PRODUCTION_SERVER, rootDir, {
      customConfig: { ...userConfig },
      silent: true,
    })) as NextConfigComplete;
  });

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('runs against Next 16.4.x, whose internal loadConfig, validateParams and fetchExternalImage signatures these tests call', () => {
    const { version } = jest.requireActual('next/package.json');

    expect(version).toMatch(/^16\.4\./);
  });

  it('allows no remote host, follows no redirect and keeps the private IP guard on', () => {
    expect(config.images.remotePatterns).toEqual([]);
    expect(config.images.domains).toEqual([]);
    expect(config.images.maximumRedirects).toBe(0);
    expect(config.images.dangerouslyAllowLocalIP).toBe(false);
    expect(config.images.unoptimized).toBe(false);
  });

  it.each([
    'https://example.com/logo.png',
    'https://tinyurl.com/yjs6w2',
    'https://cdn.klever.io/logo.png',
    'http://127.0.0.1:3000/',
    'http://[::1]:3000/',
    'http://10.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'https://kleverscan.org/images/crypto-wallet.png',
  ])('refuses the remote url %s before fetching it', url => {
    expect(validate(url)).toEqual({
      errorMessage: '"url" parameter is not allowed',
    });
  });

  it.each(['/images/crypto-wallet.png', '/images/dev-pointing-to-screen.jpeg'])(
    'still serves the local image %s',
    url => {
      expect(validate(url)).toMatchObject({ href: url, isAbsolute: false });
    },
  );

  it.each([
    '/api/heartbeat',
    '/api/nft-metadata',
    '/images/crypto-wallet.png?next=/api/heartbeat',
    '/coins/klv.png',
    '/favicon.ico',
  ])('refuses the local path %s outside /images', url => {
    expect(validate(url)).toEqual({
      errorMessage: '"url" parameter is not allowed',
    });
  });

  it('still serves statically imported images', () => {
    expect(validate('/_next/static/media/logo.123abc.png')).toMatchObject({
      isStatic: true,
    });
  });

  describe("Next's private-address guard behind this config, if a remote host is ever allowed", () => {
    it('answers an open and a closed loopback port identically, without connecting', async () => {
      const open = await listen((_req, res) => {
        res.statusCode = 404;
        res.end('not found');
      });
      try {
        const fromOpen = await captureError(
          fetchWithConfig(`http://127.0.0.1:${open.port}/`),
        );
        const fromClosed = await captureError(
          fetchWithConfig(`http://127.0.0.1:${await closedPort()}/`),
        );

        expect(fromOpen).toBeInstanceOf(ImageError);
        expect(fromClosed).toBeInstanceOf(ImageError);
        expect([
          (fromOpen as ImageError).statusCode,
          (fromOpen as ImageError).message,
        ]).toEqual([
          (fromClosed as ImageError).statusCode,
          (fromClosed as ImageError).message,
        ]);
        expect(open.hits).toHaveLength(0);
      } finally {
        await close(open.server);
      }
    });

    it.each([
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://169.254.169.254/latest/meta-data/',
      'http://[fd00::1]/',
    ])('refuses the private address %s before connecting', async href => {
      const err = await captureError(fetchWithConfig(href));

      expect(err).toBeInstanceOf(ImageError);
      expect((err as ImageError).statusCode).toBe(400);
      expect((err as ImageError).message).toBe(
        '"url" parameter is not allowed',
      );
    });

    it('refuses a public hostname that resolves to a private address', async () => {
      const lookup = jest
        .spyOn(dnsPromises, 'lookup')
        .mockResolvedValue([{ address: '127.0.0.1', family: 4 }] as never);

      const err = await captureError(
        fetchWithConfig('https://images.example.com/logo.png'),
      );

      expect(lookup).toHaveBeenCalledWith(
        'images.example.com',
        expect.objectContaining({ all: true }),
      );
      expect(err).toBeInstanceOf(ImageError);
      expect((err as ImageError).statusCode).toBe(400);
      expect((err as ImageError).message).toBe(
        '"url" parameter is not allowed',
      );
    });
  });

  it('does not follow a redirect, so the target is never requested', async () => {
    const target = await listen((_req, res) => {
      res.setHeader('content-type', 'image/png');
      res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    });
    const origin = await listen((_req, res) => {
      res.statusCode = 302;
      res.setHeader('location', `http://127.0.0.1:${target.port}/`);
      res.end();
    });
    try {
      const err = await captureError(
        fetchExternalImage(
          `http://127.0.0.1:${origin.port}/`,
          true,
          config.images.maximumResponseBody,
          config.images.maximumRedirects,
        ),
      );

      expect(err).toBeInstanceOf(ImageError);
      expect((err as ImageError).statusCode).toBe(508);
      expect(origin.hits).toHaveLength(1);
      expect(target.hits).toHaveLength(0);
    } finally {
      await close(origin.server);
      await close(target.server);
    }
  });
});
