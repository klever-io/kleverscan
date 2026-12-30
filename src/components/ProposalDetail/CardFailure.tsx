import { useTranslation } from 'next-i18next';
import React from 'react';
import { LoadFailure, TextButton } from './styles';

const CardFailure: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
  const { t } = useTranslation(['proposals']);
  return (
    <LoadFailure role="alert">
      <span>{t('proposals:Detail.LoadError')}</span>
      <TextButton type="button" onClick={onRetry}>
        {t('proposals:Detail.Retry')}
      </TextButton>
    </LoadFailure>
  );
};

export default CardFailure;
