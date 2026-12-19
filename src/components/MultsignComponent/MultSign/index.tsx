import { PropsWithChildren } from 'react';
import { LoadingBackground } from '@/components/Contract/styles';
import MultisignJSONModal from '@/components/Modals/MultisignJSON';
import { Loader } from '@/components/Loader/styles';
import { useExtension } from '@/contexts/extension';
import { useTheme } from '@/contexts/theme';
import {
  requestDecoded,
  requestMultisign,
} from '@/services/requests/multisign';
import { ITransaction as ITransactionDecoded } from '@/types/index';
import { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Content } from '../styles';

import { MultiSignList } from './MultiSignList';
import { DecodedRawData } from './DecodedRawData';
import { OverviewInfo } from './OverviewInfo';
import { ButtonsComponent } from './ButtonsComponent';
import { EmptyTransaction } from './EmptyTransaction';

interface ITransaction {
  RawData: Record<string, unknown>;
  Signature?: string[];
  [key: string]: unknown;
}

interface IMultisignSigenrers {
  address: string;
  weight: number;
  signed: boolean;
}

export interface IMultisignRawData
  extends Omit<ITransaction, 'RawData.PermissionID'> {
  hash: string;
}
export interface IMultisignData {
  hash: string;
  address: string;
  signers: IMultisignSigenrers[];
  Threshold: number;
  raw: IMultisignRawData;
  decodedTx: ITransactionDecoded;
  error?: any;
  fromJSON?: boolean;
  noSignerSigned?: boolean;
}

const MultisignComponent: React.FC<{
  setTxHash: React.Dispatch<React.SetStateAction<string | null>>;
}> = ({ setTxHash }) => {
  const [selectedHash, setSelectedHash] = useState<string>('');
  const [signBcastTransaction, setSignBcastTransaction] = useState(false);
  const [draggingOverlayCount, setDragginOverlayCount] = useState(0);

  const { walletAddress } = useExtension();

  const { isDarkTheme } = useTheme();

  const {
    data: multiSignData,
    isFetching: loading,
    refetch: refetchMultisignData,
  } = useQuery({
    queryKey: ['multiSignData'],
    queryFn: () => requestMultisign(walletAddress),
    initialData: [] as IMultisignData[],
    enabled: !!walletAddress,
  });

  const { data: decodedData } = useQuery({
    queryKey: ['decodedData', selectedHash],
    queryFn: () =>
      requestDecoded({
        RawData: {
          ...multiSignData?.find((e: IMultisignData) => e.hash === selectedHash)
            .raw?.RawData,
        },
      }),
    initialData: {},
    enabled: !!walletAddress,
  });

  useEffect(() => {
    setSelectedHash(multiSignData[0]?.hash);
  }, [multiSignData]);

  const overviewInfoProps = {
    multiSignData: {
      ...(multiSignData?.find((e: IMultisignData) => e.hash === selectedHash) ||
        multiSignData[0]),
      decodedTx: decodedData,
    },
    hashs: multiSignData?.map((e: IMultisignData) => e.hash),
    noSignerSignedHashes: multiSignData
      ?.filter((e: IMultisignData) => e.noSignerSigned)
      .map((e: IMultisignData) => e.hash),
    loading,
    MultiSignList,
    selectedHash,
    setSelectedHash,
  };

  const buttonsProps = {
    setSignBcastTransaction,
    multiSignData: {
      ...(multiSignData?.find((e: IMultisignData) => e.hash === selectedHash) ||
        multiSignData[0]),
      decodedTx: decodedData,
    },
    multiSignDataRef: multiSignData,
    refetchMultisignData,
    setTxHash,
    draggingOverlayCount,
    setDragginOverlayCount,
    setSelectedHash,
  };

  const decodedRawProps = {
    multiSignData: {
      ...(multiSignData?.find((e: IMultisignData) => e.hash === selectedHash) ||
        multiSignData[0]),
      decodedTx: decodedData,
    },
    isDarkTheme,
  };

  const RenderMultisignComponent: React.FC<PropsWithChildren> = () => {
    if (!!!walletAddress) {
      return (
        <EmptyTransaction
          msg={'To view multisign transactions, please connect your wallet'}
        />
      );
    }

    if (walletAddress && !loading && !multiSignData.length) {
      return (
        <EmptyTransaction
          msg={'There are no pending transactions with multisignatures'}
        />
      );
    }
    return <OverviewInfo {...overviewInfoProps} />;
  };

  return (
    <Content $loading={false}>
      {signBcastTransaction &&
        ReactDOM.createPortal(
          <LoadingBackground>
            <Loader />
          </LoadingBackground>,
          window.document.body,
        )}
      <RenderMultisignComponent />
      <MultisignJSONModal />
      {!!walletAddress ? (
        <>
          <ButtonsComponent {...buttonsProps} />
          {selectedHash && <DecodedRawData {...decodedRawProps} />}
        </>
      ) : null}
    </Content>
  );
};

export default MultisignComponent;
