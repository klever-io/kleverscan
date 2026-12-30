import { PropsWithChildren } from 'react';
import FeeValue, { useFeesPending } from '@/components/Contract/FeeValue';
import Tooltip from '@/components/Tooltip';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { FlexSpan } from '@/styles/common';
import {
  ButtonContainer,
  FeeContainer,
  HiddenSubmitButton,
  SubmitContainer,
} from '../styles';
import { useSubmitTransaction } from './useSubmitTransaction';

interface ISubmitButton {
  hidden?: boolean;
}

const SubmitButton: React.FC<PropsWithChildren<ISubmitButton>> = ({
  hidden = false,
}) => {
  const { isMultiContract, processFeesMsgs } = useMulticontract();

  const { handleSubmit, txLoading } = useSubmitTransaction();

  const { totalFeesMsg, totalKappFeesMsg, totalBandwidthFeesMsg } =
    processFeesMsgs();
  const feesPending = useFeesPending();

  return !isMultiContract && !hidden ? (
    <SubmitContainer>
      <ButtonContainer
        submit={!txLoading}
        type="submit"
        disabled={txLoading}
        onClick={handleSubmit}
      >
        Create Transaction
      </ButtonContainer>
      <FeeContainer>
        <FlexSpan>
          <span>Estimated Fees: </span>
          {feesPending || totalFeesMsg.includes('NaN') ? (
            <FeeValue text={totalFeesMsg} width="12ch" />
          ) : (
            <>
              <span>{totalFeesMsg}</span>
              <Tooltip
                msg={`${totalKappFeesMsg} (KApp Fee) + ${totalBandwidthFeesMsg} (Bandwidth Fee)`}
              />
            </>
          )}
        </FlexSpan>
      </FeeContainer>
    </SubmitContainer>
  ) : (
    <HiddenSubmitButton type="submit" disabled={false} />
  );
};

export default SubmitButton;
