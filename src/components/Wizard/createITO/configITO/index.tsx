import {
  buildTransaction,
  getType,
  precisionParse,
} from '@/components/Contract/utils';
import { ConfigITOData } from '@/components/TransactionForms/CustomForms/ConfigITO';
import {
  parseDates,
  parseKda,
  parsePackInfo,
  parseUndefinedValues,
  parseWhitelistInfo,
} from '@/components/TransactionForms/CustomForms/utils';
import {
  broadcastOnce,
  MAY_HAVE_BEEN_SENT,
} from '@/contexts/contract/broadcastError';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { useExtension } from '@/contexts/extension';
import { mapTransactionError } from '@/utils/transactionError';
import { toastIfMultisigPending } from '@/utils/multisign/toast';
import { gtagEvent } from '@/utils/gtag';
import { parseAddress } from '@/utils/parseValues';
import { Transaction } from '@klever/connect';
import { useTranslation } from 'next-i18next';
import { PropsWithChildren, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { toast } from 'react-toastify';
import { propertiesCommonDefaultValuesITO } from '..';
import { infinitySymbol } from '../../createAsset';
import { ConfirmSuccessTransaction } from '../../createAsset/ConfirmSuccessTransaction';
import { CreateAssetWelcomeStep } from '../../createAsset/CreateAssetWelcomeStep';
import { DesktopStepsComponent } from '../../createAsset/DesktopStepsComponent';
import { StepsBasics } from '../../createAsset/StepsBasics';
import { WizardBody } from '../../createAsset/styles';
import { createITO } from '../../utils';
import { ConfirmTransaction } from '../ConfirmTransaction';
import { CreateITOFourthStep } from '../CreateITOFourthStep';
import { CreateITOSecondStep } from '../CreateITOSecondStep';
import { CreateITOSevenStep } from '../CreateITOSevenStep';
import { CreateITOSixStep } from '../CreateITOSixStep';
import { CreateITOThirdStep } from '../CreateITOThirdStep';
import { CreatePackInfoSteps } from '../CreatePackInfoSteps';
import { CreateWhiteListSettingsSteps } from '../CreateWhiteListSettingsSteps';

type ConfigITOFormData = Omit<
  ConfigITOData,
  'kda' | 'startTime' | 'endTime'
> & {
  collection: string;
  startTime?: string;
  endTime: string;
};

export const ITO_ASSET_KIND_UNKNOWN =
  'The type of this asset is not known. Select the asset again.';

export const WizCreateITO: React.FC<PropsWithChildren<any>> = ({
  setAddAdvanced,
  addAdvancedSteps,
  setTxHash,
  txHash,
}) => {
  const { t } = useTranslation(['wizard', 'common']);
  const [selectedStep, setSelectedStep] = useState(0);
  const itoInfo = createITO(t);
  const stepsProps = {
    handleStep: setSelectedStep,
    selectedStep: selectedStep,
    setAddAdvanced,
    addAdvancedSteps,
    t,
  };

  const { walletAddress, wallet } = useExtension();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The picker of the asset step writes its pick to the selected queue item.
  const { queue, parsedIndex } = useMulticontract();
  const picked = queue[parsedIndex]?.collection;

  const confirmProps = {
    ...stepsProps,
    txHash: '',
  };

  const {
    commonValues: { basicTotalSteps },
    stepsInformations: { basicStepsLabels },
  } = itoInfo;

  const [steps, setSteps] = useState([
    {
      key: 'CreateITOInfo',
      label: 'Create ITO Information',
      isDone: false,
      component: (
        <CreateAssetWelcomeStep
          {...stepsProps}
          informations={itoInfo.welcome}
        />
      ),
    },
    {
      key: 'selectAssetOrCollection',
      label: 'Select Asset / Collection name',
      isDone: false,
      component: (
        <CreateITOSecondStep {...stepsProps} informations={itoInfo.name} />
      ),
    },
    {
      key: 'selectReceiverAddress',
      label: 'Receiver Address',
      isDone: false,
      component: (
        <CreateITOThirdStep
          {...stepsProps}
          informations={itoInfo.receiverAddress}
        />
      ),
    },
    {
      key: 'SetTimeITO',
      label: 'Time ITO',
      isDone: false,
      component: (
        <CreateITOFourthStep {...stepsProps} informations={itoInfo.itoTime} />
      ),
    },
    {
      key: 'SetMaxAmount',
      label: 'Max Amount',
      isDone: false,
      component: (
        <CreateITOSixStep {...stepsProps} informations={itoInfo.maxAmount} />
      ),
    },
    {
      key: 'setStatus',
      label: 'Status',
      isDone: false,
      component: (
        <CreateITOSevenStep {...stepsProps} informations={itoInfo.status} />
      ),
    },
    {
      key: 'setPackInfo',
      label: 'Pack Info',
      isDone: false,
      component: (
        <CreatePackInfoSteps {...stepsProps} informations={itoInfo.status} />
      ),
    },
    {
      key: 'setWhiteListSettings',
      label: 'White List',
      isDone: false,
      component: (
        <CreateWhiteListSettingsSteps
          {...stepsProps}
          informations={itoInfo.whitelistSettings}
        />
      ),
    },
    {
      key: 'confirmTransaction',
      label: 'Confirm Transaction',
      isDone: false,
      component: <ConfirmTransaction {...stepsProps} />,
    },
  ]);
  const [activeStep, setActiveStep] = useState(steps[0]);

  const methods = useForm<ConfigITOFormData>({
    mode: 'all',
    defaultValues: {
      ...propertiesCommonDefaultValuesITO,
    },
  });
  const { handleSubmit, watch } = methods;

  const collection = watch('collection');
  const receiverAddress = watch('receiverAddress');
  const startTime = watch('startTime');
  const endTime = watch('endTime');
  const maxAmount = watch('maxAmount');
  const status = watch('status');
  const startTimeNow = watch('startTimeStartNow');

  const itoTimeFormatted = (time?: string, isInfinity = false): string => {
    if (!time && isInfinity) {
      return infinitySymbol;
    }
    if (!time) {
      return '--';
    }
    const date = new Date(time);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    const formattedDate = `${day}/${month}`;
    return formattedDate;
  };
  useEffect(() => {
    setSteps(prev => {
      return prev.map((e, index) => {
        if (selectedStep > index) {
          return { ...e, isDone: true };
        }
        return e;
      });
    });
  }, [activeStep]);

  useEffect(() => {
    if (selectedStep === steps.length) return;
    setActiveStep(steps[selectedStep]);
  }, [selectedStep]);

  const basicStepsInfo = [
    collection,
    parseAddress(receiverAddress, 14),
    `${
      startTimeNow ? 'Now' : itoTimeFormatted(startTime)
    } to ${itoTimeFormatted(endTime, true)}`,
    maxAmount || 0,
    status || 1,
  ];

  const onSubmit = async (data: ConfigITOFormData) => {
    if (data.startTimeStartNow) {
      delete data.startTimeStartNow;
      delete data.startTime;
    } else if (!data.startTimeStartNow && data.startTime) {
      const dateIto = new Date(data?.startTime);
      const dateNow = new Date();
      if (dateIto.getTime() <= dateNow.getTime()) {
        toast.info(
          'Start time must be in the future, if you want to start now, leave the field blank',
        );
        return;
      }
    }

    // Several packs are read by the kind of the asset: an asset the item
    // does not hold is not read as a token.
    const isPicked =
      !!picked &&
      (picked.value === data.collection || picked.assetId === data.collection);
    const packBlocks: { packs?: unknown[] }[] = Array.isArray(data.packInfo)
      ? data.packInfo
      : [];
    if (!isPicked && packBlocks.some(block => (block.packs?.length ?? 0) > 1)) {
      toast.error(ITO_ASSET_KIND_UNKNOWN);
      return;
    }

    const contractType = 'ConfigITOContract';
    try {
      parseDates(data);
      parseUndefinedValues(data);
      parseWhitelistInfo(data);
      parsePackInfo(data, isPicked && picked.isNFT);
      const payload = JSON.parse(JSON.stringify(parseKda(data, contractType)));
      await precisionParse(payload, contractType);
      const parseTransaction = {
        ...payload,
      };
      if (!wallet) {
        toast.error('Wallet not connected. Please connect your wallet.');
        return;
      }

      const { result: unsignedTx, txHash } = await buildTransaction([
        {
          type: getType(contractType),
          payload: parseTransaction,
        },
      ]);
      // Closed while this was prepared: the wallet is asked for nothing.
      if (!mounted.current) return;
      const signedTx = await wallet.signTransaction(
        Transaction.fromTransaction(unsignedTx as any),
      );
      const txHashes = await broadcastOnce(
        () => wallet.broadcastTransactions([signedTx]),
        txHash,
      );
      if (!txHashes) {
        toast.error(MAY_HAVE_BEEN_SENT);
        return;
      }
      setTxHash(txHashes[0]);
      window.scrollTo(0, 0);
      toast.success('Transaction broadcast successfully');

      gtagEvent('send_transaction_wizard', {
        event_category: 'transaction',
        event_label: 'send_transaction_wizard',
        hash: txHashes[0],
        sender: walletAddress,
        transaction_type: 'ConfigITOContract',
      });
    } catch (error: any) {
      if (toastIfMultisigPending(error)) return;
      console.error(error);
      toast.error(mapTransactionError(error));
    }
  };

  const stepsCompProps = {
    selectedStep,
    steps,
    basicTotalSteps,
  };
  const deskStepsProps = {
    ...stepsCompProps,
    basicStepsLabels,
    basicStepsInfo,
    selectedStep,
    setSelectedStep,
    setSteps,
    titleName: 'SET UP ITO',
  };
  return (
    <>
      <DesktopStepsComponent {...deskStepsProps} />
      <WizardBody isFirstContent={activeStep.key === 'CreateITOInfo'}>
        {!txHash && (
          <>
            <StepsBasics {...stepsCompProps} />
            <FormProvider {...methods}>
              <form onSubmit={handleSubmit(onSubmit)}>
                {activeStep.component}
              </form>
            </FormProvider>
          </>
        )}
        {txHash && <ConfirmSuccessTransaction txHash={txHash} />}
      </WizardBody>
    </>
  );
};
