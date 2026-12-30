import FeeValue from '@/components/Contract/FeeValue';
import { sumAllRoyaltiesFees } from '@/components/Contract/MultiContract';
import { useSubmitTransaction } from '@/components/Form/SubmitButton/useSubmitTransaction';
import { useContract } from '@/contexts/contract';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { useExtension } from '@/contexts/extension';
import React, { PropsWithChildren } from 'react';
import { Card, Heading, Note, Row, SubmitButton } from './styles';

const TransactionSummary: React.FC<PropsWithChildren> = ({ children }) => {
  const { submitForms } = useContract();
  const { isMultiContract, queue, processFeesMsgs } = useMulticontract();
  const { walletAddress } = useExtension();
  const { handleSubmit, txLoading } = useSubmitTransaction();

  const { totalFeesMsg, totalKappFeesMsg, totalBandwidthFeesMsg } =
    processFeesMsgs();
  const royalties = sumAllRoyaltiesFees(queue);
  const hasRoyalties = queue.some(item => item.royaltiesFeeAmount);

  const label = () => {
    if (isMultiContract) return `Broadcast queue (${queue.length})`;
    if (walletAddress === '') return 'Connect wallet';
    return 'Create Transaction';
  };

  return (
    <Card>
      <Heading>Estimated fees</Heading>
      <Row>
        <span>KApp fee</span>
        <b>
          <FeeValue text={totalKappFeesMsg} width="12ch" />
        </b>
      </Row>
      <Row>
        <span>Bandwidth fee</span>
        <b>
          <FeeValue text={totalBandwidthFeesMsg} width="12ch" />
        </b>
      </Row>
      {hasRoyalties &&
        Object.keys(royalties).map(asset => (
          <Row key={asset}>
            <span>Royalty fees</span>
            <b>{`${royalties[asset].totalFee} ${asset}`}</b>
          </Row>
        ))}
      <Row $total>
        <span>Total</span>
        <b>
          <FeeValue text={totalFeesMsg} width="12ch" />
        </b>
      </Row>
      {/* Multi mode broadcasts without the connect step; same here. */}
      <SubmitButton
        type="button"
        disabled={txLoading}
        onClick={isMultiContract ? () => submitForms() : handleSubmit}
      >
        {label()}
      </SubmitButton>
      <Note>
        Signed in your wallet. Nothing is sent before you confirm there.
      </Note>
      {children}
    </Card>
  );
};

export default TransactionSummary;
