import { useContract } from '@/contexts/contract';
import {
  canShareMultisignFile,
  copyMultisignJSON,
  downloadMultisignFile,
  isMobileDevice,
  shareMultisignFile,
} from '@/utils/multisign/export';
import { useEffect, useRef, useState } from 'react';
import { AiOutlineClose } from 'react-icons/ai';
import { toast } from 'react-toastify';
import { Container } from '../styles';
import {
  ActionButton,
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

const MultisignJSONModal: React.FC = () => {
  const { multisignExport, setMultisignExport } = useContract();
  const [copied, setCopied] = useState(false);
  const jsonRef = useRef<HTMLPreElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setCopied(false);
    if (!multisignExport) return;
    copyRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMultisignExport(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [multisignExport, setMultisignExport]);

  // Leaving the page with the modal open must not resurface this export later.
  useEffect(() => () => setMultisignExport(null), [setMultisignExport]);

  if (!multisignExport) return null;

  const signed = multisignExport.signatures > 0;
  const mobile = isMobileDevice();
  const canShare = mobile && canShareMultisignFile(multisignExport);
  const canDownload = !mobile;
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
      toast.error('Sharing failed. Copy the JSON instead.');
    }
  };

  const handleDownload = () => downloadMultisignFile(multisignExport);

  return (
    <Container
      open
      onMouseDown={e => {
        e.stopPropagation();
        close();
      }}
    >
      <Dialog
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
            ? `Built and signed by your wallet (${multisignExport.signatures} ${
                multisignExport.signatures === 1 ? 'signature' : 'signatures'
              })`
            : 'Built, not signed yet (0 signatures)'}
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
            $primary={!canShare && !canDownload}
            onClick={handleCopy}
          >
            {copied ? '✓ Copied' : 'Copy JSON'}
          </ActionButton>
          {canShare && (
            <ActionButton type="button" $primary onClick={handleShare}>
              Share file
            </ActionButton>
          )}
          {canDownload && (
            <ActionButton type="button" $primary onClick={handleDownload}>
              Download file
            </ActionButton>
          )}
        </Buttons>
      </Dialog>
    </Container>
  );
};

export default MultisignJSONModal;
