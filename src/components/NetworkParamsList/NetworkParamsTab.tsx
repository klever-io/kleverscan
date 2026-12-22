import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import Table, { ITable } from '@/components/Table';
import { requestNetworkParamRows } from '@/services/requests/proposals';
import React, { useCallback, useState } from 'react';
import {
  HEADED_COLUMNS,
  PARAMS_DATA_NAME,
  RIGHT_ALIGNED_COLUMNS,
} from './columns';
import NetworkParamMobileCard from './MobileCard';
import { paramRowSections } from './rows';
import RefreshButton from './RefreshButton';
import { NetworkParamsTableWrapper } from './styles';

const NetworkParamsTab: React.FC = () => {
  const headings = useColumnHeaders(HEADED_COLUMNS);
  const header = [...headings, ''];
  const [refreshKey, setRefreshKey] = useState(0);

  // Stable identity: the table renders Filters as a component type.
  const Filters = useCallback(
    () => <RefreshButton onRefresh={() => setRefreshKey(key => key + 1)} />,
    [],
  );

  const tableProps: ITable = {
    type: 'networkParams',
    header,
    rowSections: paramRowSections,
    dataName: PARAMS_DATA_NAME,
    refreshKey,
    Filters,
    request: () => requestNetworkParamRows(),
    MobileCard: NetworkParamMobileCard,
    singleLineSkeleton: true,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
    showLimit: false,
    showPagination: false,
  };

  return (
    <NetworkParamsTableWrapper>
      <Table {...tableProps} />
    </NetworkParamsTableWrapper>
  );
};

export default NetworkParamsTab;
