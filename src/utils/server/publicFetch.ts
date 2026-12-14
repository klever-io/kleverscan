import http, { IncomingMessage } from 'http';
import https from 'https';
import {
  createPublicLookup,
  parsePublicHttpUrl,
} from '@/utils/server/publicUrl';

const MAX_JSON_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 3;

export class PublicFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublicFetchError';
  }
}

const isRedirectStatus = (status: number | undefined): boolean =>
  status !== undefined && [301, 302, 303, 307, 308].includes(status);

const isJsonContentType = (ct: string | undefined): boolean => {
  if (!ct) return false;
  const type = ct.split(',')[0].trim().split(';')[0].trim().toLowerCase();
  return type === 'application/json' || type.endsWith('+json');
};

const requestPublicUrl = (
  url: URL,
  signal: AbortSignal,
): Promise<IncomingMessage> =>
  new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    const request = transport.request(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'KleverScan/1.0',
        },
        agent: false,
        lookup: createPublicLookup(signal),
        signal,
      },
      resolve,
    );

    request.on('error', reject);
    request.end();
  });

const readJsonWithLimit = async (
  response: IncomingMessage,
): Promise<unknown> => {
  const declaredLength = Number(response.headers['content-length']);

  if (declaredLength > MAX_JSON_BYTES) {
    throw new PublicFetchError('Response is too large');
  }

  const decoder = new TextDecoder();
  let text = '';
  let totalBytes = 0;

  for await (const chunk of response) {
    const bytes = chunk as Uint8Array;
    totalBytes += bytes.byteLength;

    if (totalBytes > MAX_JSON_BYTES) {
      throw new PublicFetchError('Response is too large');
    }

    text += decoder.decode(bytes, { stream: true });
  }

  return JSON.parse(text + decoder.decode());
};

export const fetchPublicJson = async (
  rawUrl: string,
  signal: AbortSignal,
): Promise<unknown> => {
  let currentUrl = parsePublicHttpUrl(rawUrl);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
    const response = await requestPublicUrl(currentUrl, signal);

    try {
      if (isRedirectStatus(response.statusCode)) {
        const location = response.headers.location;

        if (!location) {
          throw new PublicFetchError('Redirect without location');
        }

        const nextUrl = parsePublicHttpUrl(new URL(location, currentUrl).href);

        if (currentUrl.protocol === 'https:' && nextUrl.protocol === 'http:') {
          throw new PublicFetchError('Redirect downgrades to http');
        }

        currentUrl = nextUrl;
        continue;
      }

      const status = response.statusCode ?? 0;

      if (status < 200 || status >= 300) {
        throw new PublicFetchError('Unexpected status');
      }

      if (!isJsonContentType(response.headers['content-type'])) {
        throw new PublicFetchError('Response is not JSON');
      }

      return await readJsonWithLimit(response);
    } finally {
      response.destroy();
    }
  }

  throw new PublicFetchError('Too many redirects');
};
