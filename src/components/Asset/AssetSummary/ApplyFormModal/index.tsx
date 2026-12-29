import { PropsWithChildren } from 'react';
import { StyledArrow } from '@/components/Layout/Title/styles';
import AssetLogo from '@/components/Logo/AssetLogo';
import { IAsset } from '@/types';
import { useExtension } from '@/contexts/extension';
import { Transaction } from '@klever/connect';
import { useTranslation } from 'next-i18next';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  ArrowContainer,
  AssetName,
  AssetVisualization,
  Background,
  BuyForm,
  Container,
  Content,
  FeeInfo,
  Header,
  Input,
  InputRow,
  Label,
  RTEArea,
  SubmitButton,
  Title,
} from './styles';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Toolbar } from './Toolbar';
import {
  byteLength,
  getDescriptionError,
  SHORT_DESCRIPTION_MAX_BYTES,
} from '@/utils/assetDescription';
import { mapTransactionError } from '@/utils/transactionError';
import { toastIfMultisigPaymentPending } from '@/utils/multisign/toast';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { formatAmount } from '@/utils/formatFunctions';
import { InfoIcon } from '@/components/MultsignComponent/styles';

const PROJECT_DESCRIPTION_MAX_LENGTH = 5000;
const PROJECT_DESCRIPTION_COUNTER_THRESHOLD = 3000;
const APPLY_TIMEOUT = 60000;
const PAYMENT_UNKNOWN_MESSAGE =
  "The payment may have been sent, but we could not confirm that the description was saved. Check your account's transactions before trying again";

const submitDescription = async (
  body: Record<string, string>,
): Promise<{ hash?: string; error?: string }> => {
  try {
    const response = await fetch('/api/apply', {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(APPLY_TIMEOUT),
    });
    const result = await response.json();
    if (response.ok && result?.hash) return { hash: result.hash };
    if (typeof result?.error === 'string' && result.error) {
      return { error: result.error };
    }
  } catch (error) {
    console.error(error);
  }
  return { error: PAYMENT_UNKNOWN_MESSAGE };
};

interface ApplyFormModalProps {
  isOpenApplyFormModal: boolean;
  setOpenApplyFormModal: (state: boolean) => void;
  asset: IAsset;
  defaultValues?: {
    short_description: string;
    project_description: string;
  };
  setTxHash: (txHash: string) => void;
  setLoading: (state: boolean) => void;
  refetchAssetInfo: () => void;
}

export const ApplyFormModal: React.FC<
  PropsWithChildren<ApplyFormModalProps>
> = ({
  isOpenApplyFormModal,
  setOpenApplyFormModal,
  asset,
  defaultValues,
  setTxHash,
  setLoading,
  refetchAssetInfo,
}) => {
  const [projectDescription, setProjectDescription] = useState<string>(
    defaultValues?.project_description || '',
  );
  const [shortDescription, setShortDescription] = useState<string>(
    defaultValues?.short_description || '',
  );
  const [transferValue, setTransferValue] = useState<number | null>(null);
  const { wallet } = useExtension();

  const shortDescriptionRef = useRef<HTMLTextAreaElement>(null);

  const closeModal = () => {
    setOpenApplyFormModal(false);
  };

  useEffect(() => {
    if (isOpenApplyFormModal) {
      document.documentElement.style.overflow = 'hidden';
      fetch('/api/settings')
        .then(res => (res.ok ? res.json() : Promise.reject()))
        .then(data => {
          if (data?.transfer_value != null) {
            setTransferValue(data.transfer_value);
          }
        })
        .catch(() => {
          // non-critical — the value is re-fetched on submit
        });
    } else {
      document.documentElement.style.overflow = 'unset';
    }

    return () => {
      document.documentElement.style.overflow = 'unset';
    };
  }, [isOpenApplyFormModal]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const descriptionError = getDescriptionError(
      shortDescription,
      projectDescription,
    );
    if (descriptionError) {
      toast.error(descriptionError);
      return;
    }

    setLoading(true);
    setTxHash('');

    let receiver: string;
    let amount: number;

    try {
      const settingsRes = await fetch('/api/settings');
      if (!settingsRes.ok) {
        throw new Error('Failed to fetch settings');
      }
      const settings = await settingsRes.json();

      if (!settings.receiver_address || settings.transfer_value == null) {
        throw new Error(
          'Invalid settings response: missing receiver_address or transfer_value',
        );
      }

      receiver = settings.receiver_address;
      amount = settings.transfer_value;
    } catch (error) {
      console.error(error);
      toast.error('Failed to load transfer settings');
      setLoading(false);
      return;
    }

    const payload = {
      receiver,
      amount,
    };

    if (!wallet) {
      toast.error('Wallet not connected. Please connect your wallet.');
      setLoading(false);
      return;
    }

    try {
      const unsignedTransaction = await wallet.buildTransaction([
        {
          ...payload,
          contractType: 0,
        },
      ]);

      const signedTransaction = await wallet.signTransaction(
        Transaction.fromTransaction(unsignedTransaction),
      );

      const body = {
        id: asset.assetId,
        short_description: shortDescription,
        project_description: projectDescription,
        signedTransaction: JSON.stringify(signedTransaction),
      };

      const { hash, error } = await submitDescription(body);

      if (!hash) {
        toast.error(error, { autoClose: false });
        return;
      }

      setTxHash(hash);
      refetchAssetInfo();
      closeModal();
    } catch (error) {
      if (toastIfMultisigPaymentPending(error)) return;
      console.error(error);
      toast.error(mapTransactionError(error));
    } finally {
      setLoading(false);
    }
  };

  const editor = useEditor({
    extensions: [StarterKit.configure({ link: false })],
    content: `${projectDescription}`,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    onUpdate({ editor }) {
      const textLength = editor.getHTML().length;
      if (textLength > PROJECT_DESCRIPTION_MAX_LENGTH) {
        editor.commands.undo();
        return;
      }
      setProjectDescription(editor.getHTML());
    },
  });

  return (
    <Container isOpenApplyFormModal={isOpenApplyFormModal}>
      <Content opened={isOpenApplyFormModal}>
        <Header>
          <ArrowContainer onClick={closeModal}>
            <StyledArrow />
          </ArrowContainer>
          <Title>Add info to your project</Title>
        </Header>

        <AssetVisualization>
          <AssetLogo
            logo={asset?.logo || ''}
            ticker={asset?.ticker || ''}
            name={asset?.name || ''}
            verified={asset?.verified}
            size={40}
          />
          <AssetName>
            {asset?.name} ({asset?.ticker})
          </AssetName>
        </AssetVisualization>

        <BuyForm id="buyForm" onSubmit={handleSubmit}>
          <InputRow>
            <Label>
              Short Description
              <span>
                {byteLength(shortDescription)} / {SHORT_DESCRIPTION_MAX_BYTES}{' '}
                bytes
              </span>
            </Label>
            <Input
              value={shortDescription}
              onChange={e => {
                if (byteLength(e.target.value) > SHORT_DESCRIPTION_MAX_BYTES) {
                  return;
                }
                setShortDescription(e.target.value);
              }}
              ref={shortDescriptionRef}
            />
          </InputRow>

          <InputRow>
            <Label>
              About the Project
              {(editor?.getHTML().length || 0) >=
                PROJECT_DESCRIPTION_COUNTER_THRESHOLD && (
                <span>
                  {editor?.getHTML().length || 0} /{' '}
                  {PROJECT_DESCRIPTION_MAX_LENGTH}
                </span>
              )}
            </Label>
            <RTEArea editor={editor}>
              <Toolbar editor={editor} />
            </RTEArea>
          </InputRow>
        </BuyForm>
        {transferValue != null && (
          <FeeInfo>
            <InfoIcon />
            Setting your asset descriptions will cost{' '}
            <span>{formatAmount(transferValue / 10 ** KLV_PRECISION)} KLV</span>
          </FeeInfo>
        )}
        <SubmitButton type="submit" form="buyForm">
          Submit
        </SubmitButton>
      </Content>
      <Background onClick={closeModal} />
    </Container>
  );
};
