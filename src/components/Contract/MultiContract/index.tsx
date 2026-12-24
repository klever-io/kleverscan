import { useMulticontract, IQueue } from '@/contexts/contract/multicontract';
import React from 'react';
import {
  AddButton,
  Chip,
  ChipBadge,
  ChipBody,
  ChipName,
  QueueCard,
  QueueHeading,
  QueueRow,
  RemoveButton,
} from './styles';

export const sumAllRoyaltiesFees = (
  queue: IQueue[],
): {
  [key: string]: {
    totalFee: string;
    precision: number;
  };
} => {
  const result: {
    [key: string]: {
      totalFee: number;
      precision?: number;
    };
  } = {};
  queue.forEach(item => {
    if (item.royaltiesFeeAmount && item.collection && !item.collection.isNFT) {
      if (result[item?.collection?.value]) {
        result[item.collection.value].totalFee += item.royaltiesFeeAmount;
      } else {
        result[item.collection.value] = {
          totalFee: item.royaltiesFeeAmount,
          precision: item.collection.precision,
        };
      }
    } else if (item.royaltiesFeeAmount) {
      if (result['KLV']) {
        result['KLV']['totalFee'] += item.royaltiesFeeAmount;
      } else {
        result['KLV'] = {
          totalFee: item.royaltiesFeeAmount,
          precision: 6,
        };
      }
    }
  });
  const parsedResult = Object.keys(result)
    .map(key => {
      return {
        [key]: {
          totalFee: result[key].totalFee.toFixed(result[key].precision),
          precision: result[key].precision ?? 6,
        },
      };
    })
    .reduce((acc, cur) => {
      return { ...acc, ...cur };
    }, {});

  return parsedResult;
};

const MultiContract: React.FC = () => {
  const { queue, selectedId, addToQueue, removeContractQueue, editContract } =
    useMulticontract();

  return (
    <QueueCard>
      <QueueHeading>{`Queue (${queue.length})`}</QueueHeading>
      <QueueRow>
        {queue.map((item, index) => (
          <Chip key={item.elementId} $selected={item.elementId === selectedId}>
            <ChipBody
              type="button"
              aria-pressed={item.elementId === selectedId}
              onClick={() => editContract(item.elementId)}
            >
              <ChipBadge>{index + 1}</ChipBadge>
              <ChipName>{item.contractName}</ChipName>
            </ChipBody>
            {queue.length > 1 && (
              <RemoveButton
                type="button"
                aria-label={`Remove transaction ${index + 1}: ${item.contractName}`}
                onClick={e => removeContractQueue(item.elementId, e)}
              >
                &times;
              </RemoveButton>
            )}
          </Chip>
        ))}
        <AddButton type="button" onClick={addToQueue}>
          + Add transaction
        </AddButton>
      </QueueRow>
    </QueueCard>
  );
};

export default MultiContract;
