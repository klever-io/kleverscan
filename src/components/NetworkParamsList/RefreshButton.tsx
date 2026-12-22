import { useIsFetching } from '@tanstack/react-query';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { IoReloadSharp } from 'react-icons/io5';
import { PARAMS_DATA_NAME } from './columns';
import { RefreshButtonStyled, RefreshSlot } from './styles';

interface IRefreshButtonProps {
  onRefresh: () => void;
}

const RefreshButton: React.FC<IRefreshButtonProps> = ({ onRefresh }) => {
  const { t } = useTranslation(['proposals']);
  const loading = useIsFetching({ queryKey: [PARAMS_DATA_NAME] }) > 0;

  return (
    <RefreshSlot>
      <RefreshButtonStyled
        type="button"
        $loading={loading}
        aria-label={t('proposals:List.Refresh', { defaultValue: 'Refresh' })}
        onClick={onRefresh}
      >
        <IoReloadSharp size={22} aria-hidden="true" />
      </RefreshButtonStyled>
    </RefreshSlot>
  );
};

export default RefreshButton;
