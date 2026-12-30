import { PropsWithChildren } from 'react';
import { Transactions as Icon } from '@/assets/title-icons';
import MultiContract from '@/components/Contract/MultiContract';
import FormSkeletonGate from '@/components/Contract/FormSkeleton';
import TransactionSummary from '@/components/Contract/TransactionSummary';
import AdvancedOptions from '@/components/Form/AdvancedOptions';
import Title from '@/components/Layout/Title';
import WarningModal from '@/components/Modals/Warning';
import { useContract } from '@/contexts/contract';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { useExtension } from '@/contexts/extension';
import { Header } from '@/styles/common';
import {
  Container,
  Intro,
  Layout,
  MainColumn,
  Notice,
  QueueItemContainer,
  QueueOutContainer,
} from '@/views/create-transaction';
import Link from 'next/link';
import React, { useEffect } from 'react';

export const warningMessage = `You don't have enough currency. Please check the amount of your transaction as well as the fee cost.`;

const CreateTransaction: React.FC<PropsWithChildren> = () => {
  const [isAccountEmpty, setIsAccountEmpty] = React.useState<boolean>(false);
  const { extensionInstalled, walletAddress } = useExtension();

  const { getAssets } = useContract();

  const { isMultiContract, queue, selectedId } = useMulticontract();

  useEffect(() => {
    const isAccountEmpty = async () => {
      const assetsList = await getAssets();
      if (
        !assetsList.find(
          item => item.label === 'KLV' && item.balance && item.balance > 0,
        )
      ) {
        setIsAccountEmpty(true);
      } else {
        setIsAccountEmpty(false);
      }
    };
    walletAddress && isAccountEmpty();
  }, [walletAddress]);

  return (
    <Container>
      <Header>
        <Title Icon={Icon} title={'Create Transaction'} />
      </Header>

      <Intro>
        Pick a transaction type, fill in the form and press Create Transaction.
        Your Klever wallet opens to sign it. Afterwards you can follow it on the{' '}
        <Link href="/transactions">Transactions</Link> page.
      </Intro>

      <Layout>
        <MainColumn>
          {isMultiContract && <MultiContract />}
          <QueueOutContainer>
            <FormSkeletonGate queueLength={queue.length} />
            {queue.map(item => {
              return (
                <QueueItemContainer
                  key={item.elementId}
                  visible={item.elementId === selectedId}
                >
                  {item.ref}
                </QueueItemContainer>
              );
            })}
          </QueueOutContainer>
          <AdvancedOptions />
        </MainColumn>
        <TransactionSummary>
          {extensionInstalled === false && (
            <Notice>
              Your wallet is not connected. You can preview every form, but to
              send a transaction you need the{' '}
              <a
                href="https://chromewebstore.google.com/detail/klever-wallet/ifclboecfhkjbpmhgehodcjpciihhmif"
                target="_blank"
                rel="noreferrer nofollow"
              >
                Klever Extension
              </a>{' '}
              or the{' '}
              <a
                href="https://www.klever.io/"
                target="_blank"
                rel="noreferrer nofollow"
              >
                Klever Wallet app
              </a>
              .
            </Notice>
          )}
          {extensionInstalled && isAccountEmpty && (
            <Notice>
              Your KLV balance{' '}
              {process.env.DEFAULT_API_HOST?.includes('testnet') && '(testnet)'}{' '}
              {process.env.DEFAULT_API_HOST?.includes('devnet') && '(devnet)'}{' '}
              is zero. You can preview every form, but you cannot send a
              transaction.
            </Notice>
          )}
        </TransactionSummary>
      </Layout>
      <WarningModal message={warningMessage} />
    </Container>
  );
};

export default CreateTransaction;
