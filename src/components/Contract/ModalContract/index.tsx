import AdvancedOptions from '@/components/Form/AdvancedOptions';
import WarningModal from '@/components/Modals/Warning';
import { useContract } from '@/contexts/contract';
import { useModal } from '@/contexts/contract/modals';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { useContractModal } from '@/contexts/contractModal';
import { warningMessage } from '@/pages/create-transaction';
import { clearContractQuery } from '@/utils/contractDetails/clearContractQuery';
import { QueueItemContainer } from '@/views/create-transaction';
import { useRouter } from 'next/router';
import { PropsWithChildren, useEffect, useRef } from 'react';
import { AiOutlineClose } from 'react-icons/ai';
import { Container, Content, TitleContent } from './styles';

export interface IModalContract {
  title: string;
  contractType: string;
  defaultValues?: any;
  closeQuickAccessModal?: React.Dispatch<React.SetStateAction<boolean>>;
  // Set for the popup a `?contract=` link opens: there the URL decides.
  fromLink?: boolean;
}

const ModalContract: React.FC<PropsWithChildren<IModalContract>> = ({
  title,
  contractType,
  defaultValues,
  closeQuickAccessModal,
  fromLink,
}) => {
  const {
    queue,
    selectedId,
    setSelectedContractAndQuery,
    setIsModal,
    resetForms,
    setSelectedContractType,
  } = useMulticontract();

  const { setOpenModal } = useContractModal();
  const { resetFormsData, resetSendOptions } = useContract();
  const { warningOpen, setWarningOpen, setShowPayloadOpen } = useModal();
  const warningShown = useRef(warningOpen);
  warningShown.current = warningOpen;
  const router = useRouter();

  const closeModal = () => {
    // Left in the URL, the link of this popup would win over the defaults
    // and the type of the next opener.
    clearContractQuery(router);
    setOpenModal(false);
    closeQuickAccessModal && closeQuickAccessModal(false);
  };

  useEffect(() => {
    // A link a reload or Back left in the URL is not this opener's: it goes
    // before the form, the asset picker or a later reset can read it.
    if (!fromLink) {
      clearContractQuery(router);
      setSelectedContractType(contractType);
      setSelectedContractAndQuery(contractType);
    }
    setIsModal(true);
    // The sender, permission, fee asset and payload switch of an earlier form
    // are not on screen here until Advanced options is opened.
    resetSendOptions?.();
    // For a link the URL names the type and the values: nothing writes it
    // before the form has read it, and `contractType` is only the fallback.
    resetForms(fromLink ? undefined : defaultValues, contractType);

    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = 'unset';
      setIsModal(false);
      // What this popup collected, and a warning left open for it, would
      // show over the next form and send this one.
      if (warningShown.current) setWarningOpen(false);
      setShowPayloadOpen?.(false);
      resetFormsData?.();
    };
  }, []);

  return (
    <>
      <Container onMouseDown={closeModal}>
        <Content onMouseDown={e => e.stopPropagation()}>
          <TitleContent>
            <h1>{title}</h1>
            <AiOutlineClose onClick={closeModal} cursor={'pointer'} />
          </TitleContent>
          {queue.map(item => {
            return (
              <QueueItemContainer
                key={JSON.stringify(item.ref)}
                visible={item.elementId === selectedId}
              >
                {item.ref}
              </QueueItemContainer>
            );
          })}
          <AdvancedOptions />
        </Content>
        <WarningModal message={warningMessage} />
      </Container>
    </>
  );
};

export default ModalContract;
