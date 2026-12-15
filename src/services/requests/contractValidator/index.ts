import {
  AuditReport,
  ContractInfo,
  ValidationJob,
} from '@/types/smart-contract';

const BASE = '/api/contract-validator';

export const fetchLatestJob = async (
  contractAddress: string,
): Promise<ValidationJob | null> => {
  const res = await fetch(`${BASE}/${contractAddress}/jobs/latest`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Failed to fetch latest job');
  const data = await res.json();
  return data.job as ValidationJob;
};

// fetchJob fetches a single job by id (used to poll a specific paid match-check).
// The validator returns the job object directly (not wrapped under `job`).
export const fetchJob = async (
  contractAddress: string,
  jobId: number,
): Promise<ValidationJob> => {
  const res = await fetch(
    `${BASE}/${encodeURIComponent(contractAddress)}/jobs/${jobId}`,
  );
  if (!res.ok) throw new Error('Failed to fetch job');
  return (await res.json()) as ValidationJob;
};

// fetchWalletChecks returns the connected wallet's recent paid match-checks, so
// the tool can show history and resume polling ongoing checks after a reload.
export const fetchWalletChecks = async (
  walletAddress: string,
): Promise<ValidationJob[]> => {
  const res = await fetch(
    `${BASE}/wallet/${encodeURIComponent(walletAddress)}/checks`,
  );
  if (!res.ok) throw new Error('Failed to fetch validation history');
  const data = await res.json();
  return Array.isArray(data.checks) ? (data.checks as ValidationJob[]) : [];
};

export interface ContractInfoResult {
  contractInfo: ContractInfo | null;
  auditReports: AuditReport[];
  sourceUpToDate: boolean;
}

export const fetchContractInfo = async (
  contractAddress: string,
): Promise<ContractInfoResult> => {
  const res = await fetch(`${BASE}/${contractAddress}/info`);
  if (!res.ok) throw new Error('Failed to fetch contract info');
  const data = await res.json();
  const auditReports = (data.auditReports ?? []) as AuditReport[];
  const contractInfo = data.contractInfo
    ? ({
        ...(data.contractInfo as ContractInfo),
        sourceUpToDate: data.sourceUpToDate,
      } as ContractInfo)
    : null;
  return {
    contractInfo,
    auditReports,
    sourceUpToDate: data.sourceUpToDate ?? false,
  };
};

export const fetchSourceFiles = async (
  contractAddress: string,
  version: number,
): Promise<Record<string, string> | null> => {
  const res = await fetch(
    `${BASE}/${contractAddress}/versions/${version}/source`,
  );
  // 404: no source for this version. 403: source is private (verified ABI-only).
  // Both mean "no source files to show" — the ABI is served separately.
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) throw new Error('Failed to fetch source files');
  const data = await res.json();
  return data.sourceFiles as Record<string, string>;
};

export const submitValidation = async (
  contractAddress: string,
  file: File,
  kscVersion: string,
  rustVersion: string,
  walletAddress: string,
  signature: string,
  hideSource = false,
  wasmOptVersion = '',
): Promise<{ jobId: number; message: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('ksc_version', kscVersion);
  if (rustVersion) formData.append('rust_version', rustVersion);
  if (wasmOptVersion) formData.append('wasm_opt_version', wasmOptVersion);
  // Always sent (the validator requires an explicit value); the default lives
  // in the client. The query param below mirrors it for the streaming proxy.
  formData.append('hide_source', String(hideSource));

  // hide_source is also passed as a query param: the signed message binds it, but
  // the proxy streams the multipart body raw and can't read the form field, so
  // it reconstructs the message from the query value instead.
  const res = await fetch(
    `${BASE}/${contractAddress}/validate?hide_source=${hideSource}`,
    {
      method: 'POST',
      headers: {
        'X-Wallet-Address': walletAddress,
        'X-Wallet-Signature': signature,
      },
      body: formData,
    },
  );

  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.message || 'Validation submission failed', {
      cause: data?.error || undefined,
    }) as Error;
    throw err;
  }
  return data;
};

export class CheckSubmitError extends Error {
  status: number;
  detail?: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    options: { detail?: string; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = 'CheckSubmitError';
    this.status = status;
    this.detail = options.detail;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export interface SubmitCheckParams {
  contractAddress: string;
  file: File;
  fileSha256Hex: string;
  kscVersion: string;
  rustVersion: string;
  wasmOptVersion: string;
  paymentTxHash: string;
  walletAddress: string;
  signature: string;
}

const parseRetryAfter = (
  body: { retryAfterSeconds?: unknown },
  header: string | null,
): number | undefined => {
  const fromBody = Number(body?.retryAfterSeconds);
  if (Number.isFinite(fromBody) && fromBody > 0) return Math.ceil(fromBody);
  const fromHeader = Number(header);
  if (header && Number.isFinite(fromHeader) && fromHeader > 0) {
    return Math.ceil(fromHeader);
  }
  return undefined;
};

export const submitCheck = async ({
  contractAddress,
  file,
  fileSha256Hex,
  kscVersion,
  rustVersion,
  wasmOptVersion,
  paymentTxHash,
  walletAddress,
  signature,
}: SubmitCheckParams): Promise<{ jobId: number; message: string }> => {
  const signedValues: [string, string][] = [
    ['payment_tx_hash', paymentTxHash],
    ['ksc_version', kscVersion],
    ['rust_version', rustVersion],
    ['wasm_opt_version', wasmOptVersion],
  ];

  const formData = new FormData();
  formData.append('file', file);
  const query = new URLSearchParams();
  signedValues.forEach(([key, value]) => {
    if (!value) return;
    formData.append(key, value);
    query.append(key, value);
  });
  query.append('file_sha256', fileSha256Hex);

  const res = await fetch(
    `${BASE}/${encodeURIComponent(contractAddress)}/check?${query.toString()}`,
    {
      method: 'POST',
      headers: {
        'X-Wallet-Address': walletAddress,
        'X-Wallet-Signature': signature,
      },
      body: formData,
    },
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new CheckSubmitError(
      data.message || 'Check submission failed',
      res.status,
      {
        detail: typeof data.error === 'string' ? data.error : undefined,
        retryAfterSeconds:
          res.status === 429
            ? parseRetryAfter(data, res.headers?.get('Retry-After') ?? null)
            : undefined,
      },
    );
  }
  return data;
};

export const changeCodeVisibility = async (
  contractAddress: string,
  version: number,
  hideSource: boolean,
  walletAddress: string,
  signature: string,
): Promise<{ message: string; version: number; sourceHidden: boolean }> => {
  const res = await fetch(
    `${BASE}/${contractAddress}/versions/${version}/visibility`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Wallet-Address': walletAddress,
        'X-Wallet-Signature': signature,
      },
      body: JSON.stringify({ hideSource }),
    },
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to change code visibility');
  }
  return data;
};

export const submitAuditReport = async (
  contractAddress: string,
  txHash: string,
  link: string,
  label: string,
): Promise<AuditReport> => {
  const res = await fetch(
    `${BASE}/${contractAddress}/versions/${txHash}/audits`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ link, label }),
    },
  );
  const text = await res.text();
  let data: { message?: string; data?: AuditReport } = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!res.ok) throw new Error(data.message || 'Audit submission failed');
  return data.data as AuditReport;
};
