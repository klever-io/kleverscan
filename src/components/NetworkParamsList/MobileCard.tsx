import { MobileListCard } from '@/components/DataList/styles';
import React from 'react';
import { INetworkParamRow } from './paramRows';
import ProposeChangeButton from './ProposeChangeButton';
import {
  MobileParamBody,
  MobileParamNumber,
  MobileParamTitle,
  MobileParamValue,
} from './styles';

interface INetworkParamMobileCardProps {
  item: INetworkParamRow;
  index: number;
}

const NetworkParamMobileCard: React.FC<INetworkParamMobileCardProps> = ({
  item,
  index,
}) => (
  <MobileListCard data-testid={`table-row-${index}`}>
    <MobileParamBody>
      <div>
        <MobileParamNumber>#{item.number}</MobileParamNumber>
        <MobileParamTitle>{item.parameter}</MobileParamTitle>
        <MobileParamValue>{item.currentValue}</MobileParamValue>
      </div>
      <ProposeChangeButton number={item.number} name={item.parameter} />
    </MobileParamBody>
  </MobileListCard>
);

export default NetworkParamMobileCard;
