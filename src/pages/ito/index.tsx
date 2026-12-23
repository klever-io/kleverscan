import { Assets as Icon } from '@/assets/title-icons';
import { ParticipateModal } from '@/components/Asset/AssetSummary/ParticipateModal';
import { HashComponent } from '@/components/Contract';
import { useColumnHeaders } from '@/components/DataList/useColumnHeaders';
import { useAssetTypeLabel } from '@/components/ItoList/cells';
import {
  ITO_COLUMNS,
  ITO_ROW_MIN_WIDTH,
  RIGHT_ALIGNED_COLUMNS,
} from '@/components/ItoList/columns';
import ItoFilters from '@/components/ItoList/Filters';
import ItoInfoBlocks from '@/components/ItoList/InfoBlocks';
import ItoMobileCard, {
  type IItoMobileCardExtras,
} from '@/components/ItoList/MobileCard';
import { itoRowSections } from '@/components/ItoList/rows';
import {
  ActionPillButton,
  ItoTableWrapper,
  LoadError,
} from '@/components/ItoList/styles';
import ItoSummary, {
  ITO_SUMMARY_QUERY_KEY,
} from '@/components/ItoList/Summary';
import Title from '@/components/Layout/Title';
import Table, { ITable } from '@/components/Table';
import { useParticipate } from '@/contexts/participate';
import {
  addFailedKey,
  itoRequestKey,
  itoTableRequest,
  removeFailedKey,
} from '@/services/requests/ito/list';
import { Container, Header } from '@/styles/common';
import { IParsedITO } from '@/types';
import { useQueryClient } from '@tanstack/react-query';
import { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, useCallback, useState } from 'react';
import ReactDOM from 'react-dom';
import nextI18nextConfig from '../../../next-i18next.config';

// Home still imports its ITO section's rows from this module.
export {
  getBestKLVRate,
  getITOrowSections,
  getITOTabletRowSections,
  ITOheaders,
  ITOTabletheaders,
  requestITOSQuery,
} from '@/components/ITOTable/homeRows';

const ITOsPage: React.FC<PropsWithChildren> = () => {
  const [ITO, setITO] = useState<IParsedITO | null>(null);
  const [failedKeys, setFailedKeys] = useState<ReadonlySet<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);
  const {
    openParticipateModal,
    setOpenParticipateModal,
    txHash,
    setTxHash,
    setLoading,
  } = useParticipate();
  const { t } = useTranslation(['itos']);
  const router = useRouter();
  const queryClient = useQueryClient();
  const header = useColumnHeaders(ITO_COLUMNS);
  const typeLabel = useAssetTypeLabel();

  const onParticipate = useCallback(
    (ito: IParsedITO) => {
      setITO(ito);
      setOpenParticipateModal(true);
    },
    [setOpenParticipateModal],
  );

  const tableProps: ITable<IItoMobileCardExtras> = {
    type: 'launchPad',
    header,
    rowSections: (ito: IParsedITO | string) =>
      itoRowSections(ito, { t, typeLabel, onParticipate }),
    dataName: 'itos',
    // The shared table shows a failed request as an empty list; the key of
    // the failed request lets this page say which of the two it is.
    request: async (page, limit) => {
      const key = itoRequestKey(router.query, refreshKey);
      try {
        const response = await itoTableRequest(page, limit, router.query);
        setFailedKeys(current => removeFailedKey(current, key));
        return response;
      } catch (error) {
        setFailedKeys(current => addFailedKey(current, key));
        throw error;
      }
    },
    Filters: ItoFilters,
    MobileCard: ItoMobileCard,
    mobileCardProps: { onParticipate },
    singleLineSkeleton: true,
    cardBreakpoint: ITO_ROW_MIN_WIDTH,
    rightAlignedSkeletonColumns: RIGHT_ALIGNED_COLUMNS,
    refreshKey,
  };

  const failed = failedKeys.has(itoRequestKey(router.query, refreshKey));

  const retry = () => {
    setRefreshKey(key => key + 1);
    queryClient.invalidateQueries({ queryKey: ITO_SUMMARY_QUERY_KEY });
  };

  return (
    <Container>
      <Header>
        <Title title={t('itos:Title', { defaultValue: 'ITOs' })} Icon={Icon} />
      </Header>

      <ItoSummary />

      {txHash && <HashComponent hash={txHash} setHash={setTxHash} />}

      {failed && (
        <LoadError role="alert" data-testid="ito-load-error">
          {t('itos:List.LoadFailed', {
            defaultValue: 'The ITO list could not be loaded.',
          })}
          <ActionPillButton type="button" $secondary onClick={retry}>
            {t('itos:List.Retry', { defaultValue: 'Try again' })}
          </ActionPillButton>
        </LoadError>
      )}

      <ItoTableWrapper $failed={failed}>
        <Table {...tableProps} />
      </ItoTableWrapper>

      <ItoInfoBlocks />

      {ITO?.packData &&
        ITO.packData.length > 0 &&
        ReactDOM.createPortal(
          <ParticipateModal
            key={ITO.assetId}
            isOpenParticipateModal={openParticipateModal}
            setOpenParticipateModal={setOpenParticipateModal}
            ITO={ITO}
            setTxHash={setTxHash}
            setLoading={setLoading}
          />,
          window.document.body,
        )}
    </Container>
  );
};

export const getServerSideProps: GetServerSideProps = async ({
  locale = 'en',
}) => {
  const props = await serverSideTranslations(
    locale,
    // `assets` is the namespace the participate dialog reads its labels from.
    ['common', 'itos', 'table', 'assets'],
    nextI18nextConfig,
    ['en'],
  );

  return { props };
};

export default ITOsPage;
