import { NextApiRequest, NextApiResponse } from 'next';
import { checkMessage, CheckSignedFields } from '@/utils/contractCheckMessage';
import { verifyWindowedSignature } from '../_verifySignature';

const API_KEY = process.env.DEFAULT_CONTRACT_VALIDATOR_KEY || '';

// Cap the buffered upload so an oversized body can't exhaust server memory.
const MAX_CHECK_UPLOAD_BYTES = 1 * 1024 * 1024; // 1 MiB

// This route proxies the multipart upload to the validator by streaming the raw
// request body. Next.js' default body parser would consume the stream before the
// handler reads it, leaving `req.on('data')` with nothing and the request hanging
// forever. Disable it so we can forward the bytes untouched.
export const config = {
  api: {
    bodyParser: false,
  },
};

const ADDRESS_RE = /^klv1[0-9a-z]{58}$/;
const PAYMENT_TX_HASH_RE = /^[0-9a-fA-F]{64}$/;
const FILE_SHA256_RE = /^[0-9a-f]{64}$/;
const WHITESPACE_RE = /\s/;

const queryValue = (value: string | string[] | undefined): string | null => {
  if (value === undefined) return '';
  return typeof value === 'string' ? value : null;
};

const signedFieldsFromQuery = (
  contractAddress: string,
  query: NextApiRequest['query'],
): CheckSignedFields | null => {
  const paymentTxHash = queryValue(query.payment_tx_hash);
  const fileSha256Hex = queryValue(query.file_sha256);
  const kscVersion = queryValue(query.ksc_version);
  const rustVersion = queryValue(query.rust_version);
  const wasmOptVersion = queryValue(query.wasm_opt_version);
  if (
    paymentTxHash === null ||
    fileSha256Hex === null ||
    kscVersion === null ||
    rustVersion === null ||
    wasmOptVersion === null ||
    !PAYMENT_TX_HASH_RE.test(paymentTxHash) ||
    !FILE_SHA256_RE.test(fileSha256Hex) ||
    !kscVersion ||
    WHITESPACE_RE.test(kscVersion) ||
    WHITESPACE_RE.test(rustVersion)
  ) {
    return null;
  }
  return {
    contractAddress,
    paymentTxHash,
    fileSha256Hex,
    kscVersion,
    rustVersion,
    wasmOptVersion,
  };
};

const upstreamQuery = (fields: CheckSignedFields): string => {
  const query = new URLSearchParams();
  const values: [string, string][] = [
    ['payment_tx_hash', fields.paymentTxHash],
    ['ksc_version', fields.kscVersion],
    ['rust_version', fields.rustVersion],
    ['wasm_opt_version', fields.wasmOptVersion],
  ];
  values.forEach(([key, value]) => {
    if (value) query.append(key, value);
  });
  return query.toString();
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' });
    return;
  }

  const { address } = req.query;
  const validatorUrl = process.env.DEFAULT_CONTRACT_VALIDATOR_URL;

  if (typeof address !== 'string' || !ADDRESS_RE.test(address)) {
    res.status(400).json({ message: 'Invalid contract address' });
    return;
  }

  if (!validatorUrl) {
    res.status(500).json({ message: 'Contract validator URL not configured' });
    return;
  }

  const walletAddress = req.headers['x-wallet-address'];
  const walletSignature = req.headers['x-wallet-signature'];

  if (typeof walletAddress !== 'string' || !ADDRESS_RE.test(walletAddress)) {
    res.status(401).json({ message: 'Missing or invalid wallet address' });
    return;
  }
  if (typeof walletSignature !== 'string' || !walletSignature) {
    res.status(401).json({ message: 'Missing wallet signature' });
    return;
  }

  const signedFields = signedFieldsFromQuery(address, req.query);
  if (!signedFields) {
    res.status(400).json({ message: 'Missing or invalid check parameters' });
    return;
  }

  const signatureValid = await verifyWindowedSignature(
    walletSignature,
    walletAddress,
    ts => checkMessage(signedFields, ts),
  );
  if (!signatureValid) {
    res.status(401).json({ message: 'Invalid wallet signature' });
    return;
  }

  try {
    const body = await new Promise<Uint8Array>((resolve, reject) => {
      const chunks: Uint8Array[] = [];
      let received = 0;
      req.on('data', chunk => {
        const part = new Uint8Array(chunk);
        received += part.byteLength;
        if (received > MAX_CHECK_UPLOAD_BYTES) {
          req.destroy();
          reject(
            Object.assign(new Error('Payload too large'), {
              name: 'PayloadTooLargeError',
            }),
          );
          return;
        }
        chunks.push(part);
      });
      req.on('end', () => {
        const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
        const result = new Uint8Array(totalLength);
        let offset = 0;
        for (const chunk of chunks) {
          result.set(chunk, offset);
          offset += chunk.length;
        }
        resolve(result);
      });
      req.on('error', reject);
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30_000);
    let response: Response;
    try {
      response = await fetch(
        `${validatorUrl}/contract/${address}/check?${upstreamQuery(signedFields)}`,
        {
          method: 'POST',
          headers: {
            'content-type': req.headers['content-type'] as string,
            'content-length': body.byteLength.toString(),
            'X-API-KEY': API_KEY,
            'X-Wallet-Address': walletAddress,
            'X-Wallet-Signature': walletSignature,
          },
          body: body.buffer as ArrayBuffer,
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const retryAfter = response.headers.get('retry-after');
    if (retryAfter) res.setHeader('Retry-After', retryAfter);

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      res.status(response.status).json(data);
      return;
    }
    const text = await response.text();
    res.status(response.status).send(text || '');
  } catch (error) {
    if ((error as Error).name === 'PayloadTooLargeError') {
      res.status(413).json({ message: 'Upload too large' });
      return;
    }
    if ((error as Error).name === 'AbortError') {
      res.status(504).json({ message: 'Upstream validator timeout' });
      return;
    }
    console.error('Contract validator proxy error:', error);
    res.status(502).json({ message: 'Upstream validator request failed' });
  }
}
