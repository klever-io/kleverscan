import { SKELETON_INLINE } from '@/components/DataList/loadingText';
import Skeleton from '@/components/Skeleton';
import { useFees } from '@/contexts/contract/fees';
import { useMulticontract } from '@/contexts/contract/multicontract';
import React from 'react';

/** True until the network params and the fee pool conversion are both there. */
export const useFeesPending = (): boolean => {
  const { paramsList } = useFees();
  const { kdaFeePoolIsFetching } = useMulticontract();
  return !!kdaFeePoolIsFetching || !paramsList;
};

interface IFeeValue {
  text: string;
  /** Close to the loaded text's width; the line box is what must match. */
  width?: string;
}

const FeeValue: React.FC<IFeeValue> = ({ text, width = '7ch' }) => {
  const pending = useFeesPending();

  if (!pending && !text.includes('NaN')) return <>{text}</>;

  return (
    <span role="status" aria-label="Calculating fee">
      <Skeleton
        width={width}
        height="0.9em"
        containerCustomStyles={SKELETON_INLINE}
      />
    </span>
  );
};

export default FeeValue;
