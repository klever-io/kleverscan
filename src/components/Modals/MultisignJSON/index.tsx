import { useContract } from '@/contexts/contract';
import {
  canShareMultisignFile,
  copyMultisignJSON,
  downloadMultisignFile,
  isMobileDevice,
  shareMultisignFile,
} from '@/utils/multisign/export';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AiOutlineClose } from 'react-icons/ai';
import { toast } from 'react-toastify';
import {
  ActionButton,
  Backdrop,
  Buttons,
  CloseButton,
  Dialog,
  FileName,
  Header,
  Hint,
  JSONBox,
  Status,
} from './styles';

export const COPY_BLOCKED_MESSAGE =
  'Copying was blocked. The JSON is selected, copy it by hand.';

const trapFocus = (e: KeyboardEvent, dialog: HTMLElement | null) => {
  const focusable = dialog?.querySelectorAll<HTMLElement>('button');
  if (!focusable?.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
};

const MultisignJSONModal: React.FC = () => {
  const { multisignExport, setMultisignExport } = useContract();
  const [copied, setCopied] = useState(false);
  const jsonRef = useRef<HTMLPreElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCopied(false);
    if (!multisignExport) return;
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    copyRef.current?.focus();
    // Capture phase: document listeners underneath (asset wizard steps) must not see keys from the dialog.
    const onKey = (e: KeyboardEvent) => {
      if (dialogRef.current?.contains(e.target as Node)) {
        e.stopImmediatePropagation();
      }
      if (e.key === 'Escape') setMultisignExport(null);
      if (e.key === 'Tab') trapFocus(e, dialogRef.current);
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [multisignExport, setMultisignExport]);

  if (!multisignExport) return null;

  const signed = multisignExport.signatures > 0;
  const mobile = isMobileDevice();
  const canShare = mobile && canShareMultisignFile(multisignExport);
  const close = () => setMultisignExport(null);

  const selectJSON = () => {
    const selection = window.getSelection();
    if (!selection || !jsonRef.current) return;
    selection.selectAllChildren(jsonRef.current);
  };

  const handleCopy = async () => {
    if (await copyMultisignJSON(multisignExport.text)) {
      setCopied(true);
      toast.success('JSON copied to clipboard');
      return;
    }
    selectJSON();
    toast.error(COPY_BLOCKED_MESSAGE);
  };

  const handleShare = async () => {
    if ((await shareMultisignFile(multisignExport)) === 'failed') {
      toast.error('Sharing failed. Download or copy the JSON instead.');
    }
  };

  const handleDownload = () => downloadMultisignFile(multisignExport);

  return createPortal(
    <Backdrop
      open
      onMouseDown={e => {
        e.stopPropagation();
        close();
      }}
    >
      <Dialog
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Multisign transaction"
        onMouseDown={e => e.stopPropagation()}
      >
        <Header>
          <strong>Multisign transaction</strong>
          <CloseButton type="button" aria-label="Close" onClick={close}>
            <AiOutlineClose aria-hidden />
          </CloseButton>
        </Header>
        <Status $signed={signed}>
          {signed
            ? `Signed (${multisignExport.signatures} ${
                multisignExport.signatures === 1 ? 'signature' : 'signatures'
              })`
            : 'Not signed yet (0 signatures)'}
        </Status>
        <Hint>
          {signed
            ? 'Send this JSON to the other signers. They import it on the Multisign page to add their signature.'
            : 'Send this JSON to the signers. They import it on the Multisign page to sign it.'}
        </Hint>
        <JSONBox ref={jsonRef}>{multisignExport.text}</JSONBox>
        <FileName>{multisignExport.fileName}</FileName>
        <Buttons>
          <ActionButton
            type="button"
            ref={copyRef}
            $done={copied}
            onClick={handleCopy}
          >
            {copied ? '✓ Copied' : 'Copy JSON'}
          </ActionButton>
          {canShare && (
            <ActionButton type="button" $primary onClick={handleShare}>
              Share file
            </ActionButton>
          )}
          <ActionButton type="button" $primary onClick={handleDownload}>
            Download file
          </ActionButton>
        </Buttons>
      </Dialog>
    </Backdrop>,
    document.body,
  );
};

export default MultisignJSONModal;
