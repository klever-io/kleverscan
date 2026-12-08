/**
 * @jest-environment node
 */
import { NextApiRequest, NextApiResponse } from 'next';
import { EventEmitter } from 'events';
import { generateKeyPair, signMessage } from '@klever/connect-crypto';
import {
  checkMessage,
  checkSignatureWindow,
  sha256Hex,
} from '@/utils/contractCheckMessage';
import { prepareKlvMessage } from '../../_verifySignature';
import handler from '../check';

const CONTRACT_ADDRESS =
  'klv1qqqqqqqqqqqqqpgq0mkvrke3yjeyzafm0mwz6zqjsvppsel0veys5m7dwn';
const PAYMENT_TX_HASH = 'ab'.repeat(32);

function makeReq(
  query: Record<string, string>,
  headers: Record<string, string>,
): NextApiRequest {
  const emitter = new EventEmitter();
  const on = (event: string, listener: (...args: unknown[]) => void) => {
    emitter.on(event, listener);
    if (event === 'end') {
      setTimeout(() => {
        emitter.emit('data', Buffer.from('body'));
        emitter.emit('end');
      }, 0);
    }
  };
  return {
    method: 'POST',
    query: { address: CONTRACT_ADDRESS, ...query },
    headers: {
      'content-type': 'multipart/form-data; boundary=xyz',
      ...headers,
    },
    on,
  } as unknown as NextApiRequest;
}

function makeRes() {
  const json = jest.fn();
  const send = jest.fn();
  const status = jest.fn(() => ({ json, send }));
  return {
    res: { status, setHeader: jest.fn() } as unknown as NextApiResponse,
    status,
  };
}

describe('check proxy with a real ed25519 signature over the check message', () => {
  let walletAddress: string;
  let signature: string;
  let query: Record<string, string>;

  beforeAll(async () => {
    const keyPair = await generateKeyPair();
    walletAddress = keyPair.publicKey.toAddress();
    const fileSha256Hex = await sha256Hex(new Blob(['fake zip']));
    query = {
      payment_tx_hash: PAYMENT_TX_HASH,
      file_sha256: fileSha256Hex,
      ksc_version: '0.45.0',
      rust_version: '1.80.0',
    };
    const message = checkMessage(
      {
        contractAddress: CONTRACT_ADDRESS,
        paymentTxHash: PAYMENT_TX_HASH,
        fileSha256Hex,
        kscVersion: '0.45.0',
        rustVersion: '1.80.0',
        wasmOptVersion: '',
      },
      checkSignatureWindow(),
    );
    const sig = await signMessage(
      prepareKlvMessage(message),
      keyPair.privateKey.bytes,
    );
    signature = Buffer.from(sig).toString('base64');
  });

  beforeEach(() => {
    process.env.DEFAULT_CONTRACT_VALIDATOR_URL =
      'https://validator.example.com';
    global.fetch = jest.fn().mockResolvedValue({
      status: 202,
      headers: {
        get: (name: string) =>
          name === 'content-type' ? 'application/json' : null,
      },
      json: async () => ({ jobId: 1, message: 'check queued' }),
    });
  });

  it('forwards a request signed by the wallet', async () => {
    const { res, status } = makeRes();
    await handler(
      makeReq(query, {
        'x-wallet-address': walletAddress,
        'x-wallet-signature': signature,
      }),
      res,
    );
    expect(status).toHaveBeenCalledWith(202);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['payment', { payment_tx_hash: 'cd'.repeat(32) }],
    ['file hash', { file_sha256: 'e'.repeat(64) }],
    ['ksc version', { ksc_version: '0.46.0' }],
    ['rust version', { rust_version: '1.81.0' }],
    ['wasm-opt version', { wasm_opt_version: '119' }],
  ])('rejects the signature when the %s differs', async (_, patch) => {
    const { res, status } = makeRes();
    await handler(
      makeReq(
        { ...query, ...patch },
        {
          'x-wallet-address': walletAddress,
          'x-wallet-signature': signature,
        },
      ),
      res,
    );
    expect(status).toHaveBeenCalledWith(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('rejects the signature when another wallet claims it', async () => {
    const other = await generateKeyPair();
    const { res, status } = makeRes();
    await handler(
      makeReq(query, {
        'x-wallet-address': other.publicKey.toAddress(),
        'x-wallet-signature': signature,
      }),
      res,
    );
    expect(status).toHaveBeenCalledWith(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
