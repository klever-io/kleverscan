import { getDescriptionError } from '@/utils/assetDescription';
import { broadcastTXandCheckStatus } from '@/utils/transaction';
import type { NextApiRequest, NextApiResponse } from 'next';

const API_URL = process.env.DEFAULT_KLEVERSCAN_API_URL || '';
const API_KEY = process.env.DEFAULT_KLEVERSCAN_API_KEY || '';
const ASSET_ID = /^[a-zA-Z0-9-]{1,100}$/;
const SAVE_ATTEMPTS = 3;
const SAVE_TIMEOUT = 5000;

const saveDescription = async (
  payload: Record<string, string>,
): Promise<Record<string, unknown>> => {
  let lastError: unknown;

  for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt - 1)));
    }

    try {
      const response = await fetch(`${API_URL}/api/v1/asset-info/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': API_KEY,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(SAVE_TIMEOUT),
      });

      if (response.ok) return await response.json().catch(() => ({}));
      if (response.status === 409 && attempt > 1) return {};

      const reason = await response.text().catch(() => '');
      lastError = new Error(
        `asset-info returned ${response.status}: ${reason}`,
      );
      if (response.status === 409) break;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<any> {
  const body = JSON.parse(await req.body);

  const signedTransaction = body.signedTransaction;

  const descriptionError = getDescriptionError(
    body.short_description,
    body.project_description,
  );
  if (descriptionError) {
    return res.status(400).json({ error: descriptionError });
  }

  const assetId = body.id || body.asset_id;
  if (typeof assetId !== 'string' || !ASSET_ID.test(assetId)) {
    return res.status(400).json({ error: 'Invalid asset ID' });
  }

  let paidHash = '';

  try {
    const { status, hash } = await broadcastTXandCheckStatus(
      JSON.parse(signedTransaction),
    );

    if (!hash) {
      return res.status(400).json({
        error:
          "The payment could not be confirmed and may have been sent. The description was not saved. Check your account's transactions before trying again",
      });
    }

    if (status === 'fail') {
      return res
        .status(400)
        .json({ error: 'Payment failed, the description was not saved' });
    }

    if (status !== 'success') {
      return res.status(400).json({
        error: `Payment sent but not confirmed in time, so the description was not saved. Do not submit again, contact support with the transaction hash ${hash}`,
      });
    }

    paidHash = hash;

    const data = await saveDescription({
      asset_id: assetId,
      project_description: body.project_description,
      short_description: body.short_description,
      hash,
    });
    return res.status(200).json({ ...data, hash });
  } catch (error) {
    console.error('Asset description error:', error);
    return res.status(400).json({
      error: paidHash
        ? `Payment sent but the description was not saved. Do not submit again, contact support with the transaction hash ${paidHash}`
        : 'An error occurred while processing your request',
    });
  }
}
