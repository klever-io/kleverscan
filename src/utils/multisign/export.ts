export interface IMultisignExport {
  fileName: string;
  text: string;
  signatures: number;
}

export const toMultisignExport = (
  fileName: string,
  payload: unknown,
  signatures: number,
): IMultisignExport => ({
  fileName,
  text: JSON.stringify(payload, null, 2),
  signatures,
});

export const buildMultisignExport = (
  hash: string,
  RawData: Record<string, unknown>,
  Signature: string[],
): IMultisignExport =>
  toMultisignExport(
    `multisign-${hash}.json`,
    { RawData, Signature },
    Signature.length,
  );

const asFile = (file: IMultisignExport): File =>
  new File([file.text], file.fileName, { type: 'application/json' });

// iPadOS reports a desktop Macintosh user agent; touch points tell it apart.
export const isMobileDevice = (): boolean =>
  typeof navigator !== 'undefined' &&
  (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  ) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

export const canShareMultisignFile = (file: IMultisignExport): boolean => {
  if (typeof navigator === 'undefined') return false;
  // Chromium on Android accepts .json in canShare, then rejects it in share.
  if (/Android/i.test(navigator.userAgent)) return false;
  if (typeof navigator.canShare !== 'function') return false;
  if (typeof navigator.share !== 'function') return false;
  try {
    return navigator.canShare({ files: [asFile(file)] });
  } catch {
    return false;
  }
};

export type ShareOutcome = 'shared' | 'cancelled' | 'failed';

export const shareMultisignFile = async (
  file: IMultisignExport,
): Promise<ShareOutcome> => {
  try {
    await navigator.share({ files: [asFile(file)], title: file.fileName });
    return 'shared';
  } catch (e) {
    return (e as Error)?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
};

export const copyMultisignJSON = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

// iOS Safari cancels the download when the URL is revoked in the same tick.
export const REVOKE_DELAY_MS = 1000;

export const downloadMultisignFile = (file: IMultisignExport): void => {
  const url = URL.createObjectURL(
    new Blob([file.text], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = file.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
};
