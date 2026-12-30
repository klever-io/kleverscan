import { useContract } from '@/contexts/contract';
import { PropsWithChildren, useEffect, useState } from 'react';
import { AiOutlineClose } from 'react-icons/ai';
import CreateAssetWizard from './createAsset';
import { CloseModal, WizardContainer, WizardModal } from './createAsset/styles';

const Wizard: React.FC<PropsWithChildren<any>> = ({ isOpen, closeModal }) => {
  const [txHash, setTxHash] = useState('');
  const { isMultisig, downloadJSON, resetSendOptions, resetFormsData } =
    useContract();

  // The wizards have no multisig toggles; refs left on by a contract form must not apply.
  useEffect(() => {
    isMultisig.current = false;
    downloadJSON.current = false;
  }, [isMultisig, downloadJSON]);

  // A wizard shows no sender, permission, fee asset or payload switch either.
  useEffect(() => {
    resetSendOptions();
    // Closed during a balance reload, what it collected is not signed after.
    return () => resetFormsData();
  }, []);

  const createWizProps = {
    isOpen,
    txHash,
    setTxHash,
  };

  return (
    <WizardModal openModal={isOpen}>
      <WizardContainer>
        <div>
          <CreateAssetWizard {...createWizProps} />
        </div>
        <CloseModal
          onClick={() => {
            closeModal(null);
          }}
        >
          <AiOutlineClose size={'1.66rem'} />
        </CloseModal>
      </WizardContainer>
    </WizardModal>
  );
};

export default Wizard;
