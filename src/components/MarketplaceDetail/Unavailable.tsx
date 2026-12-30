import { focusRing } from '@/components/DataList/styles';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { IoReloadSharp } from 'react-icons/io5';
import styled from 'styled-components';

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  padding: 2rem 1rem;
  text-align: center;

  p {
    margin: 0;
    font-weight: 400;
    color: ${props => props.theme.darkText};
  }

  p + p {
    opacity: 0.6;
  }
`;

const RetryButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.5rem;
  padding: 0.25rem 0.5rem;
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
  color: ${props => props.theme.darkText};

  ${focusRing}
`;

const MarketplaceUnavailable: React.FC = () => {
  const { t } = useTranslation(['marketPlaces']);
  const router = useRouter();

  return (
    <Panel role="alert" data-testid="marketplace-unavailable">
      <p>{t('marketPlaces:Detail.Unavailable')}</p>
      <p>{t('marketPlaces:Detail.UnavailableSub')}</p>
      <RetryButton type="button" onClick={() => router.reload()}>
        <span>{t('marketPlaces:Detail.Retry')}</span>
        <IoReloadSharp size={20} aria-hidden="true" />
      </RetryButton>
    </Panel>
  );
};

export default MarketplaceUnavailable;
