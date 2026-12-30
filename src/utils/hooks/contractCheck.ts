import { useExtension } from '@/contexts/extension';
import {
  CheckSubmitError,
  fetchWalletChecks,
  submitCheck,
} from '@/services/requests/contractValidator';
import api from '@/services/api';
import { ValidationJob } from '@/types/smart-contract';
import { mapTransactionError } from '@/utils/transactionError';
import { toastIfMultisigPaymentPending } from '@/utils/multisign/toast';
import {
  checkMessage,
  checkSignatureWindow,
  sha256Hex,
} from '@/utils/contractCheckMessage';
import { projectZipSizeError } from '@/utils/contractValidator/projectZip';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { broadcastTXandCheckStatus } from '@/utils/transaction';
import { Transaction } from '@klever/connect';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';

interface ValidationSettings {
  receiver_address: string;
  transfer_value: number;
  asset_id: string;
}

const ADDRESS_RE = /^klv1[0-9a-z]{58}$/;
const WHITESPACE_RE = /\s/;

interface PendingPayment {
  txHash: string;
  payer: string;
}

const PAYMENT_KEPT =
  'Your payment is kept: submit again to retry without paying.';

const INVALID_PAYMENT_MESSAGE =
  'transaction does not contain a valid validation payment';
const PAYMENT_NOT_FOUND_MESSAGE =
  'payment transaction hash not found on the blockchain';
const PAYMENT_EXHAUSTED_PREFIX =
  'payment transaction hash can no longer be used:';
const FAILED_CHECKS_LIMIT_RE = /limit of (\d+) failed checks/;

const paymentExhaustedMessage = (message: string): string => {
  const limit = FAILED_CHECKS_LIMIT_RE.exec(message)?.[1];
  const reason = limit
    ? `${limit} ${Number(limit) === 1 ? 'check' : 'checks'} paid with it failed, the most one payment allows`
    : 'too many checks paid with it failed';
  return `This payment can no longer be used: ${reason}. Submit again to pay for a new check.`;
};

export const dropsPendingPayment = (err: unknown): boolean =>
  err instanceof CheckSubmitError &&
  (err.status === 403 ||
    err.status === 409 ||
    (err.status === 422 && err.message === INVALID_PAYMENT_MESSAGE));

export const formatWait = (seconds: number): string => {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
};

export const checkSubmitErrorMessage = (err: unknown): string => {
  if (!(err instanceof CheckSubmitError)) {
    return err instanceof Error ? err.message : 'Validation failed';
  }
  switch (err.status) {
    case 400: {
      const reason = err.detail ? `${err.message}: ${err.detail}` : err.message;
      return `The project was rejected (${reason}). Fix it and submit again. ${PAYMENT_KEPT}`;
    }
    case 401:
      return `The wallet signature for this check was not accepted (${err.message}). ${PAYMENT_KEPT}`;
    case 403:
      return 'This payment was sent by another wallet, so it cannot be used for this check. Submit again to pay with the connected wallet.';
    case 409:
      if (err.message.startsWith(PAYMENT_EXHAUSTED_PREFIX)) {
        return paymentExhaustedMessage(err.message);
      }
      return 'This payment was already used for a check, which is listed in the history below. Submit again to pay for a new check.';
    case 422:
      if (err.message === INVALID_PAYMENT_MESSAGE) {
        return 'The payment transaction is not a valid validation payment, so it cannot be used for this check. Submit again to pay for a new check.';
      }
      if (err.message === PAYMENT_NOT_FOUND_MESSAGE) {
        return `The payment is not visible on the blockchain yet. Wait a moment and submit again. ${PAYMENT_KEPT}`;
      }
      return `${err.message}. ${PAYMENT_KEPT}`;
    case 429: {
      const wait = err.retryAfterSeconds
        ? `Try again in ${formatWait(err.retryAfterSeconds)}.`
        : 'Try again later.';
      return `Too many checks right now. ${wait} Your payment was not used and will be reused on the next submit.`;
    }
    default:
      return err.message;
  }
};

/**
 * useContractCheck drives the paid, public "does my source match this contract"
 * tool: the user pays the configured KLV fee, the wallet signs and broadcasts
 * the transfer, then the confirmed payment hash + the uploaded zip are sent to
 * the validator. The async verdict is NOT awaited here — the validation history
 * (which polls while any check is running) is the single source of truth for
 * status and results.
 */
export function useContractCheck() {
  const { wallet, walletAddress, connectExtension, extensionInstalled } =
    useExtension();

  const [contractAddress, setContractAddress] = useState('');
  const [kscVersion, setKscVersion] = useState('');
  const [rustVersion, setRustVersion] = useState('');
  // Optional binaryen/wasm-opt version. Unlike ksc/rust it is not embedded in the
  // ABI, so it is a manual field: empty lets the validator try unoptimized first,
  // then its default wasm-opt.
  const [wasmOptVersion, setWasmOptVersion] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [feeKlv, setFeeKlv] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  // Holds a confirmed-but-not-yet-consumed payment hash so that retrying after a
  // failed submitCheck reuses the same payment instead of charging the user again.
  const pendingPaymentsRef = useRef(new Map<string, string>());
  const walletAddressRef = useRef(walletAddress);
  walletAddressRef.current = walletAddress;

  // Fetch the validation fee up front so the button can display it.
  useEffect(() => {
    fetch('/api/contract-validator/settings')
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then((data: { validation?: ValidationSettings }) => {
        const value = data?.validation?.transfer_value;
        if (value != null) setFeeKlv(value / 10 ** KLV_PRECISION);
      })
      .catch(() => {});
  }, []);

  // Wallet's check history (survives reloads, and resumes polling any ongoing
  // checks). Polls every 5s while a check is pending/running, then stops.
  const { data: history = [], refetch: refetchHistory } = useQuery({
    queryKey: ['walletChecks', walletAddress],
    queryFn: () => fetchWalletChecks(walletAddress),
    enabled: !!walletAddress,
    refetchInterval: q => {
      const jobs = (q.state.data ?? []) as ValidationJob[];
      return jobs.some(j => j.status === 'pending' || j.status === 'running')
        ? 5000
        : false;
    },
  });

  const isAddressValid = ADDRESS_RE.test(contractAddress.trim());

  // Resolve the contract's owner (deployer) once the address is valid, so the UI
  // can warn an owner that they can validate for free on the contract page.
  const { data: ownerAddress } = useQuery({
    queryKey: ['scOwner', contractAddress.trim()],
    enabled: isAddressValid,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await api.get({ route: `sc/${contractAddress.trim()}` });
      return (res?.data?.sc?.deployer as string) ?? null;
    },
  });

  const isOwner =
    !!walletAddress && !!ownerAddress && walletAddress === ownerAddress;

  const handleCheck = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();

    const address = contractAddress.trim();
    if (!ADDRESS_RE.test(address)) {
      toast.error('Enter a valid contract address (klv1…)');
      return;
    }
    if (!kscVersion.trim()) {
      toast.error('KSC version is required');
      return;
    }
    if (!rustVersion.trim()) {
      toast.error('Rust version is required');
      return;
    }
    if (
      WHITESPACE_RE.test(kscVersion.trim()) ||
      WHITESPACE_RE.test(rustVersion.trim())
    ) {
      toast.error('KSC and Rust versions must not contain spaces');
      return;
    }
    if (!file) {
      toast.error('Select the project .zip to check');
      return;
    }
    const zipSizeError = projectZipSizeError(file);
    if (zipSizeError) {
      toast.error(zipSizeError);
      return;
    }
    if (!wallet || !walletAddress) {
      toast.error('Wallet not connected. Please connect your wallet.');
      return;
    }

    const pendingTxHash = pendingPaymentsRef.current.get(walletAddress);

    setSubmitting(true);

    // Reuse a previously confirmed payment if a prior submit failed after paying,
    // so a retry doesn't charge the user twice.
    let payment: PendingPayment;
    if (pendingTxHash) {
      payment = { txHash: pendingTxHash, payer: walletAddress };
    } else {
      // Load payment settings (receiver + amount in on-chain precision).
      let settings: ValidationSettings;
      try {
        setStatusText('Loading payment settings…');
        const res = await fetch('/api/contract-validator/settings');
        if (!res.ok) throw new Error();
        const data = await res.json();
        settings = data?.validation;
        if (!settings?.receiver_address || settings.transfer_value == null) {
          throw new Error();
        }
      } catch {
        toast.error('Failed to load payment settings');
        setSubmitting(false);
        setStatusText(null);
        return;
      }

      // Build + sign the KLV payment.
      let signedTransaction: unknown;
      try {
        setStatusText('Waiting for wallet signature (1 of 2: payment)…');
        const unsignedTx = await wallet.buildTransaction([
          {
            receiver: settings.receiver_address,
            amount: settings.transfer_value,
            contractType: 0,
          },
        ]);
        signedTransaction = await wallet.signTransaction(
          Transaction.fromTransaction(unsignedTx),
        );
      } catch (err) {
        if (!toastIfMultisigPaymentPending(err)) {
          toast.error(
            mapTransactionError(
              err,
              undefined,
              undefined,
              'Wallet signing was rejected or failed',
            ),
          );
        }
        setSubmitting(false);
        setStatusText(null);
        return;
      }

      // Broadcast and wait for on-chain confirmation before hitting the validator,
      // so the payment is visible when the validator verifies it.
      try {
        setStatusText('Broadcasting payment…');
        const {
          error: txError,
          status,
          hash,
        } = await broadcastTXandCheckStatus(
          signedTransaction as Parameters<typeof broadcastTXandCheckStatus>[0],
        );
        // broadcastTXandCheckStatus swallows its own error and returns it, so
        // discarding txError here would lose the chain's reason for the failure.
        if (txError || status !== 'success' || !hash) {
          throw txError || new Error('Payment transaction failed');
        }
        payment = { txHash: hash, payer: walletAddress };
      } catch (err) {
        const message = mapTransactionError(
          err,
          undefined,
          undefined,
          'Payment transaction failed',
        );
        toast.error(message);
        setSubmitting(false);
        setStatusText(null);
        return;
      }

      // Remember the confirmed payment so a failed submit below can be retried
      // without paying again.
      pendingPaymentsRef.current.set(payment.payer, payment.txHash);
    }

    if (walletAddressRef.current !== payment.payer) {
      toast.error(
        `The connected wallet changed after paying. Connect ${payment.payer} to submit the check. ${PAYMENT_KEPT}`,
      );
      setSubmitting(false);
      setStatusText(null);
      return;
    }

    const ksc = kscVersion.trim();
    const rust = rustVersion.trim();
    const wasmOpt = wasmOptVersion.trim();

    let fileSha256Hex: string;
    let signature: string;
    try {
      setStatusText(
        'Waiting for wallet signature (2 of 2: authorize the check)…',
      );
      fileSha256Hex = await sha256Hex(file);
      const message = checkMessage(
        {
          contractAddress: address,
          paymentTxHash: payment.txHash,
          fileSha256Hex,
          kscVersion: ksc,
          rustVersion: rust,
          wasmOptVersion: wasmOpt,
        },
        checkSignatureWindow(),
      );
      const signed = await wallet.signMessage(message);
      signature = signed.toBase64();
    } catch {
      toast.error(`Signing the check was rejected or failed. ${PAYMENT_KEPT}`);
      setSubmitting(false);
      setStatusText(null);
      return;
    }

    // Submit the upload, then hand off to the history. We do NOT wait for the
    // compile/verdict here: the new job shows up as "Running" in the history
    // below, which polls the server until it completes.
    try {
      setStatusText('Uploading project…');
      await submitCheck({
        contractAddress: address,
        file,
        fileSha256Hex,
        kscVersion: ksc,
        rustVersion: rust,
        wasmOptVersion: wasmOpt,
        paymentTxHash: payment.txHash,
        walletAddress: payment.payer,
        signature,
      });
      // Payment consumed — clear it so the next check pays anew.
      pendingPaymentsRef.current.delete(payment.payer);
      toast.success(
        'Validation started — track its progress in the history below.',
      );
    } catch (err) {
      if (dropsPendingPayment(err)) {
        pendingPaymentsRef.current.delete(payment.payer);
      }
      toast.error(checkSubmitErrorMessage(err));
    } finally {
      setSubmitting(false);
      setStatusText(null);
      refetchHistory(); // surface the new (running) check immediately
    }
  };

  return {
    contractAddress,
    setContractAddress,
    kscVersion,
    setKscVersion,
    rustVersion,
    setRustVersion,
    wasmOptVersion,
    setWasmOptVersion,
    file,
    setFile,
    feeKlv,
    submitting,
    statusText,
    isAddressValid,
    isOwner,
    handleCheck,
    walletAddress,
    connectExtension,
    extensionInstalled,
    history,
  };
}
