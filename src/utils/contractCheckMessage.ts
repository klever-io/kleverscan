export const CHECK_SIGNATURE_WINDOW_MS = 2 * 60 * 1000;

export interface CheckSignedFields {
  contractAddress: string;
  paymentTxHash: string;
  fileSha256Hex: string;
  kscVersion: string;
  rustVersion: string;
  wasmOptVersion: string;
}

export const checkMessage = (fields: CheckSignedFields, ts: number): string =>
  `Submit check for contract ${fields.contractAddress} payment ${fields.paymentTxHash} file ${fields.fileSha256Hex} ksc ${fields.kscVersion} rust ${fields.rustVersion} wasmopt ${fields.wasmOptVersion} at ${ts}`;

export const checkSignatureWindow = (now = Date.now()): number =>
  Math.floor(now / CHECK_SIGNATURE_WINDOW_MS) * CHECK_SIGNATURE_WINDOW_MS;

export const sha256Hex = async (data: Blob): Promise<string> => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await data.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
};
