import { getHost } from '@/services/api';
import { Service } from '@/types/index';
import { fetchPublicJson } from '@/utils/server/publicFetch';
import { NextApiRequest, NextApiResponse } from 'next';

const REQUEST_TIMEOUT_MS = 8_000;
const COLLECTION_PATTERN = /^[A-Za-z0-9]{1,20}(-[A-Za-z0-9]{1,10})?$/;
const NONCE_PATTERN = /^[0-9]{1,20}$/;
const IMAGE_PROTOCOLS = ['http:', 'https:', 'ipfs:'];

class MetadataUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MetadataUnavailableError';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isAllowedImageUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;

  try {
    return IMAGE_PROTOCOLS.includes(new URL(value).protocol);
  } catch (_) {
    return false;
  }
};

const getCollectionMetadataUri = async (
  collection: string,
  signal: AbortSignal,
): Promise<string> => {
  const response = await fetch(
    getHost(
      `assets/${encodeURIComponent(collection)}`,
      undefined,
      Service.PROXY,
      process.env.DEFAULT_API_VERSION || 'v1.0',
    ),
    { headers: { Accept: 'application/json' }, signal, cache: 'no-store' },
  );

  if (!response.ok) {
    throw new MetadataUnavailableError('Asset lookup failed');
  }

  const body = await response.json();
  const uris: unknown = body?.data?.asset?.uris;
  const metadataUri = Array.isArray(uris)
    ? uris.find(uri => isRecord(uri) && uri.key === 'metadata')?.value
    : undefined;

  if (typeof metadataUri !== 'string' || metadataUri === '') {
    throw new MetadataUnavailableError('Asset has no metadata URI');
  }

  return metadataUri;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { collection, nonce } = req.query;

  if (
    typeof collection !== 'string' ||
    typeof nonce !== 'string' ||
    !COLLECTION_PATTERN.test(collection) ||
    !NONCE_PATTERN.test(nonce)
  ) {
    return res.status(400).json({ error: 'Invalid NFT identifier' });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const metadataUri = await getCollectionMetadataUri(
      collection,
      controller.signal,
    );
    const metadata = await fetchPublicJson(
      `${metadataUri}/${nonce}`,
      controller.signal,
    );

    if (!isRecord(metadata) || !isAllowedImageUrl(metadata.image)) {
      throw new MetadataUnavailableError('Metadata has no image');
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).json({ image: metadata.image });
  } catch (error) {
    console.error(
      'NFT metadata request failed',
      error instanceof Error ? error.name : 'unknown',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Metadata unavailable' });
  } finally {
    clearTimeout(timeoutId);
  }
}
