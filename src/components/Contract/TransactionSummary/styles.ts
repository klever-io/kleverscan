import {
  cardSurface,
  primaryButton,
} from '@/components/TransactionForms/formKit';
import styled, { css } from 'styled-components';

// Sticky navbar measures 72px high from 1025px up, plus a 16px gap.
const STICKY_TOP = '88px';

export const Card = styled.aside`
  ${cardSurface}
  min-width: 0;

  @media (min-width: ${props => props.theme.breakpoints.tablet}) {
    position: sticky;
    top: ${STICKY_TOP};
    max-height: calc(100vh - ${STICKY_TOP} - 16px);
    overflow-y: auto;
  }
`;

export const Heading = styled.h2`
  margin: 0 0 16px;
  font-size: 1rem;
  font-weight: 600;
  color: ${props => props.theme.black};
`;

export const Row = styled.div<{ $total?: boolean }>`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;

  font-size: 0.875rem;
  color: ${props => props.theme.darkText};

  b {
    color: ${props => props.theme.black};
    font-weight: 600;
    text-align: right;
  }

  ${props =>
    props.$total &&
    css`
      margin-top: 4px;
      padding-top: 12px;
      border-top: 1px solid
        ${props.theme.dark ? props.theme.black20 : props.theme.black10};
      font-size: 1rem;
      color: ${props.theme.black};
    `}
`;

export const SubmitButton = styled.button`
  ${primaryButton}
  width: 100%;
  height: 48px;
  margin-top: 16px;
  font-size: 1rem;
`;

export const Note = styled.p`
  margin: 8px 0 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: ${props => props.theme.darkText};
`;
