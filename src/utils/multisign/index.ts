import { capitalizeError } from '@/utils/errorMessage';

interface MultisignSigner {
  weight?: number | string;
  signed?: boolean;
}

export interface MultisignSignatureSource {
  signers?: MultisignSigner[];
  raw?: { Signature?: unknown };
}

interface MultisignThresholdSource {
  signers?: MultisignSigner[];
  Threshold?: number;
  fromJSON?: boolean;
}

/**
 * The multisign API sent the threshold as `Threshold` while its Go struct tag
 * was malformed (`json:"threshold'"`), and sends `threshold` since the tag was
 * fixed (klever-io/multisign-api#61). Accept both so the page works against
 * either deploy, and expose it as `Threshold`, which the components read.
 */
export const normalizeMultisignTx = <T extends Record<string, unknown>>(
  tx: T,
): Omit<T, 'threshold' | 'Threshold'> & { Threshold: number } => {
  const { threshold, Threshold, ...rest } = tx;
  const value = Number(threshold ?? Threshold ?? 0);

  return {
    ...(rest as Omit<T, 'threshold' | 'Threshold'>),
    Threshold: Number.isFinite(value) ? value : 0,
  };
};

/** Sum of the weights of the signers that have signed. */
export const signedWeight = (signers?: MultisignSigner[]): number =>
  (signers ?? []).reduce((sum, signer) => {
    if (!signer?.signed) return sum;
    const weight = Number(signer.weight);
    return Number.isFinite(weight) ? sum + weight : sum;
  }, 0);

/**
 * Same rule the API applies before broadcasting (`Threshold > 0 && sum >=
 * Threshold`). A transaction imported from a JSON file carries no signer list
 * or threshold, so the chain is left to judge it.
 */
export const canBroadcastMultisign = (
  tx?: MultisignThresholdSource,
): boolean => {
  if (!tx) return false;
  if (tx.fromJSON) return true;

  const threshold = tx.Threshold ?? 0;
  return threshold > 0 && signedWeight(tx.signers) >= threshold;
};

const isSignature = (sig: unknown): sig is string =>
  typeof sig === 'string' && sig.length > 0;

export const hasSignatures = (signatures: unknown): boolean =>
  Array.isArray(signatures) && signatures.some(isSignature);

const signatureList = (signatures: unknown): string[] =>
  Array.isArray(signatures) ? signatures.filter(isSignature) : [];

export const mergeCosignature = <T extends { Signature?: unknown }>(
  raw: T,
  signed: T,
): T | null => {
  const existing = signatureList(raw?.Signature);
  const added = signatureList(signed?.Signature).filter(
    sig => !existing.includes(sig),
  );
  if (added.length === 0) return null;
  if (existing.length === 0) return { ...signed, Signature: added };
  return { ...raw, Signature: [...existing, ...added] };
};

export const hasSignerSignature = (tx?: MultisignSignatureSource): boolean => {
  if (!tx || !hasSignatures(tx.raw?.Signature)) return false;
  if (!Array.isArray(tx.signers)) return true;
  return tx.signers.some(signer => signer?.signed === true);
};

export const shouldSignMultisignTx = (
  downloadJSON: boolean,
  signTx: boolean,
): boolean => !downloadJSON || signTx;

export const MULTISIGN_GENERIC_ERROR = 'Something went wrong, please try again';

export const MULTISIGN_UNSIGNED_ERROR =
  'The wallet returned no new signature, so the transaction was not signed. Please try again.';

export const MULTISIGN_ALREADY_SIGNED_ERROR =
  'This wallet has already signed this transaction.';

export const MULTISIGN_STALE_NONCE_ERROR =
  'The account already used this transaction nonce, so it can no longer be broadcast. Create the transaction again to use the current nonce.';

export const MULTISIGN_STALE_NONCE_PENDING_ERROR =
  'The account already used this transaction nonce, so it can no longer be broadcast. You can delete this pending transaction and create it again with the current nonce.';

export const MULTISIGN_PENDING_MESSAGE =
  'Transaction sent to the Multisign service, where it waits for the other signers.';

export const MULTISIGN_PENDING_JSON_MESSAGE =
  'Your wallet sent the transaction to the Multisign service instead of returning a signed JSON. You can find it in the Multisign list.';

export const MULTISIGN_PENDING_PAYMENT_MESSAGE =
  'This request was not submitted. Your wallet sent its payment to the Multisign service, where it waits for the other signers. Delete that pending transaction, or the payment may go through without the request, and try again with an account that can sign alone.';

const NONCE_TOO_LOW = /transaction nonce is lower than account nonce/i;

const ALREADY_SIGNED = /address has already signed this transaction/i;

const MULTISIG_PENDING = /(?:^|:\s*)MULTISIG_PENDING$/;

export const isMultisigPendingError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : error;
  return typeof message === 'string' && MULTISIG_PENDING.test(message.trim());
};

export const isAlreadySignedError = (error: unknown): boolean =>
  typeof error === 'string' && ALREADY_SIGNED.test(error);

export const multisignPostErrorMessage = (
  error: unknown,
  pending: boolean,
): string => {
  if (typeof error !== 'string' || error.trim().length === 0) {
    return MULTISIGN_GENERIC_ERROR;
  }
  if (NONCE_TOO_LOW.test(error)) {
    return pending
      ? MULTISIGN_STALE_NONCE_PENDING_ERROR
      : MULTISIGN_STALE_NONCE_ERROR;
  }
  return capitalizeError(error.trim());
};
