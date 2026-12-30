import FeeValue from '@/components/Contract/FeeValue';
import { useContract } from '@/contexts/contract';
import { useFees } from '@/contexts/contract/fees';
import { IQueue, useMulticontract } from '@/contexts/contract/multicontract';
import { useForceUpdate } from '@/utils/hooks';
import * as clipboard from 'clipboard-polyfill';
import Link from 'next/link';
import React, { PropsWithChildren, useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { FormProvider, useForm } from 'react-hook-form';
import { AiOutlineClear } from 'react-icons/ai';
import { FiShare2 } from 'react-icons/fi';
import { IoOpenOutline } from 'react-icons/io5';
import { toast } from 'react-toastify';
import Copy from '../Copy';
import MetadataOptions from '../Form/Metadata';
import SubmitButton from '../Form/SubmitButton';
import { InlineLoader } from '../Loader';
import { Loader } from '../Loader/styles';
import ConfirmPayload from '../Modals/ConfirmPayload';
import { RenderContract } from '../TransactionForms/CustomForms';
import { FormElementIdContext } from '../TransactionForms/KDASelect/formElement';
import Select from './Select';
import {
  ActionButton,
  CloseIcon,
  Container,
  ExtraOptionContainer,
  FormActions,
  IconsContainer,
  LoadingBackground,
  TypeCard,
  TypeFee,
  TypeInfo,
  TypeLabel,
} from './styles';
import { contractsDescription } from './utils';

export interface IContract {
  modalContractType?: { value: string };
  elementId?: number;
  defaultValues?: any;
}

export interface IHashComponentProps {
  hash: string | null;
  setHash: React.Dispatch<React.SetStateAction<string | null>>;
}

export const HashComponent: React.FC<
  PropsWithChildren<IHashComponentProps>
> = ({ hash, setHash }) => {
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await new Promise(resolve =>
        setTimeout(resolve, 2000 + Math.random() * 1000),
      );

      setLoading(false);
    })();
  }, [hash]);

  return (
    <ExtraOptionContainer role="status">
      <strong>Transaction sent</strong>
      {!loading ? (
        <Link
          href={`/transaction/${hash}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>{hash}</span>
          <IoOpenOutline size={20} />
        </Link>
      ) : (
        <InlineLoader color="currentColor" />
      )}
      <IconsContainer>
        {!loading && (
          <Copy data={hash ? hash : ''} color="currentColor" svgSize={20} />
        )}
        <CloseIcon onClick={() => setHash(null)} />
      </IconsContainer>
    </ExtraOptionContainer>
  );
};

const Contract: React.FC<PropsWithChildren<IContract>> = ({
  elementId = 0,
  defaultValues = null,
}) => {
  const {
    txLoading: loading,
    txHash,
    setTxHash,
    handleSubmit,
    isMultisig,
    contractOptions,
    payload,
    broadcasting,
  } = useContract();

  const {
    setSelectedContractAndQuery,
    queue,
    clearQuery,
    isModal,
    setCollection,
    setSelectedRoyaltiesFees,
    setMetadata,
  } = useMulticontract();
  const { getKappFee } = useFees();
  const forceUpdate = useForceUpdate();

  const currentContract = queue.find(
    (item: IQueue) => item.elementId === elementId,
  ) as IQueue;

  const kappFee = getKappFee(currentContract?.contractType);

  const formMethods = useForm({
    mode: 'all',
    defaultValues,
  });

  useEffect(() => {
    if (defaultValues) {
      formMethods.reset(defaultValues);
    }
  }, [defaultValues]);

  useEffect(() => {
    if (loading) {
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = 'unset';
    }
  }, [loading]);

  const handleFormSubmit = async (data: any) => {
    await handleSubmit(
      data,
      currentContract?.metadata || '',
      currentContract?.contractType,
      elementId,
    );
  };

  // Enter in a field submits that one form: a queue is only sent as a whole.
  const blockLoneSubmit = (event: React.FormEvent) => {
    if (queue.length > 1 && !broadcasting.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  // The queue item holds the asset and its royalty next to the form: no
  // reset reaches those, and only Transfer zeroes a royalty by itself.
  const clearAsset = () => {
    formMethods.setValue('collection', undefined);
    formMethods.setValue('collectionAssetId', undefined);
    setCollection(undefined);
    setSelectedRoyaltiesFees(0);
  };

  const emptyForm = () => {
    // reset() also empties the inputs, but restores the defaults (a shared
    // link's): the second reset drops those as well.
    formMethods.reset();
    formMethods.reset(
      Object.fromEntries(
        Object.keys(formMethods.getValues()).map(name => [name, undefined]),
      ),
    );
    clearAsset();
    // The item holds the transaction data too: a call's would go out with
    // the next type.
    setMetadata('', elementId);
  };

  const handleClear = () => {
    emptyForm();
    clearQuery();
    forceUpdate();
  };

  const changeHandler = (contractType: any) => {
    setSelectedContractAndQuery(contractType.value);
    emptyForm();

    isMultisig.current = false;
  };

  const handleShare = async () => {
    const query = new URLSearchParams({
      contract: currentContract?.contractType,
      contractDetails: JSON.stringify(formMethods.getValues()),
    }).toString();

    const url = `${window.location.origin}/create-transaction?${query}`;

    try {
      if (navigator.share)
        await navigator.share({
          url,
        });
      else {
        await clipboard.writeText(url);
        toast.info('Contract link copied to clipboard');
      }
    } catch (e) {
      console.warn(e);
    }
  };

  const formProps = {
    formKey: elementId,
    handleFormSubmit,
  };

  const hashProps = {
    hash: txHash,
    setHash: setTxHash,
  };

  const description =
    contractsDescription[
      currentContract?.contractType as keyof typeof contractsDescription
    ];

  return (
    <Container onSubmitCapture={blockLoneSubmit}>
      {(!isModal || description) && (
        <TypeCard>
          {!isModal && (
            <>
              <TypeLabel>Transaction type</TypeLabel>
              <Select
                options={contractOptions}
                selectedValue={contractOptions.find(
                  item => item.value === currentContract?.contractType,
                )}
                onChange={changeHandler}
                title={'Contract'}
                zIndex={5}
                aria-label="Transaction type"
                isModal={false}
              />
            </>
          )}
          <TypeInfo>
            {description && <span>{description}</span>}
            <TypeFee>
              KApp fee{' '}
              <b>
                <FeeValue text={`${kappFee} KLV`} />
              </b>
            </TypeFee>
          </TypeInfo>
        </TypeCard>
      )}

      <FormProvider {...formMethods}>
        {loading &&
          ReactDOM.createPortal(
            <LoadingBackground>
              <Loader />
            </LoadingBackground>,
            window.document.body,
          )}
        {payload && <ConfirmPayload />}
        {txHash && <HashComponent {...hashProps} />}

        <FormElementIdContext.Provider value={elementId}>
          <RenderContract
            contractName={currentContract?.contractType}
            contractProps={formProps}
          />
        </FormElementIdContext.Provider>

        <FormActions>
          <ActionButton type="button" onClick={handleClear}>
            <AiOutlineClear />
            Clear form
          </ActionButton>
          <ActionButton type="button" onClick={handleShare}>
            <FiShare2 />
            Share link
          </ActionButton>
        </FormActions>

        <MetadataOptions />
        <SubmitButton hidden={!isModal} />
      </FormProvider>
    </Container>
  );
};

export default Contract;
