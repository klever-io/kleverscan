import { getDescriptionError } from '@/utils/assetDescription';
import { broadcastTXandCheckStatus } from '@/utils/transaction';
import type { NextApiRequest, NextApiResponse } from 'next';

const API_URL = process.env.DEFAULT_KLEVERSCAN_API_URL || '';
const API_KEY = process.env.DEFAULT_KLEVERSCAN_API_KEY || '';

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

  let paidHash = '';

  try {
    const { status, hash } = await broadcastTXandCheckStatus(
      JSON.parse(signedTransaction),
    );

    if (!hash || status === 'fail') {
      return res
        .status(400)
        .json({ error: 'Payment failed, the description was not saved' });
    }

    if (status !== 'success') {
      return res.status(400).json({
        error: `Payment sent but not confirmed in time, so the description was not saved. Do not submit again, contact support with the transaction hash ${hash}`,
        hash,
      });
    }

    paidHash = hash;

    const payload = {
      asset_id: body.id || body.asset_id,
      project_description: body.project_description,
      short_description: body.short_description,
      hash,
    };

    const response = await fetch(`${API_URL}/api/v1/asset-info/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': API_KEY,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const reason = await response.text().catch(() => '');
      throw new Error(`asset-info returned ${response.status}: ${reason}`);
    }

    const data = await response.json();
    return res.status(200).json({ ...data, hash });
  } catch (error) {
    console.error('Asset description error:', error);
    return res.status(400).json({
      error: paidHash
        ? `Payment sent but the description was not saved. Do not submit again, contact support with the transaction hash ${paidHash}`
        : 'An error occurred while processing your request',
      hash: paidHash,
    });
  }
}
