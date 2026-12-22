import { useEffect, useRef } from 'react';
import { useContract } from '@/contexts/contract';
import { useExtension } from '@/contexts/extension';

export const useSubmitTransaction = () => {
  const { txLoading, submitForms } = useContract();

  const {
    extensionInstalled,
    connectExtension,
    walletAddress,
    extensionLoading,
  } = useExtension();

  // The click handler's submitForms still sees the address from before
  // connect() resolves. Hold the submit until a later render has the address.
  const awaitingConnect = useRef(false);

  useEffect(() => {
    if (!awaitingConnect.current || extensionLoading) return;
    awaitingConnect.current = false;
    if (walletAddress !== '') {
      submitForms();
    }
  }, [extensionLoading, walletAddress, submitForms]);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (extensionInstalled && walletAddress === '') {
      awaitingConnect.current = true;
      await connectExtension();
      return;
    }
    if (extensionInstalled) {
      await connectExtension();
    }
    submitForms();
  };

  return { handleSubmit, txLoading };
};
