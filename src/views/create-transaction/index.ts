import {
  accentText,
  warningNotice,
} from '@/components/TransactionForms/formKit';
import { PAGE_TOP_SPACING } from '@/styles/common';
import styled from 'styled-components';

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  margin-top: ${PAGE_TOP_SPACING};
`;

export const Intro = styled.p`
  max-width: 760px;
  margin: 8px 0 24px;

  font-size: 0.875rem;
  line-height: 1.5;
  color: ${props => props.theme.darkText};

  a {
    color: ${accentText};
  }
`;

export const Notice = styled.div`
  ${warningNotice}
  margin-top: 12px;
  padding: 12px 16px;
  border-radius: 12px;

  font-size: 0.875rem;
  line-height: 1.45;

  a {
    color: inherit;
    font-weight: 700;
  }
`;

export const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
  align-items: start;

  @media (min-width: ${props => props.theme.breakpoints.tablet}) {
    grid-template-columns: minmax(0, 1fr) 360px;
  }
`;

export const MainColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
`;

export const QueueItemContainer = styled.div<{
  visible: boolean;
}>`
  width: 100%;
  display: ${props => (props.visible ? 'block' : 'none')};
`;

export const QueueOutContainer = styled.div`
  width: 100%;
  min-width: 0;
`;
