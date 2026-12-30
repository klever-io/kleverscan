import { PropsWithChildren } from 'react';
import { WarningIcon } from '@/assets/calendar';
import { useContract } from '@/contexts/contract';
import { useModal } from '@/contexts/contract/modals';
import {
  ButtonContainer,
  ButtonsRow,
  Container,
  Content,
  MessageContent,
} from '../styles';
import { useDialog } from '../useDialog';

interface IModal {
  message: string;
}

const WarningModal: React.FC<PropsWithChildren<IModal>> = ({ message }) => {
  const { formSend, ignoreCheckAmount, resetFormsData } = useContract();

  const { setWarningOpen, warningOpen } = useModal();

  const handleConfirm = async () => {
    ignoreCheckAmount.current = true;
    await formSend();
    setWarningOpen(false);
  };

  const closeModal = () => setWarningOpen(false);

  const handleClose = () => {
    resetFormsData();
    closeModal();
  };

  const dialogRef = useDialog(warningOpen, handleClose);

  return (
    <Container onMouseDown={handleClose} open={warningOpen}>
      <Content
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="warning-dialog-title"
        tabIndex={-1}
        onMouseDown={e => e.stopPropagation()}
      >
        <h1 id="warning-dialog-title">Not enough balance</h1>
        <MessageContent>
          <WarningIcon />
          {message}
        </MessageContent>
        <ButtonsRow>
          <ButtonContainer onClick={handleClose}>Go back</ButtonContainer>
          <ButtonContainer $primary onClick={handleConfirm}>
            Continue anyway
          </ButtonContainer>
        </ButtonsRow>
      </Content>
    </Container>
  );
};
export default WarningModal;
