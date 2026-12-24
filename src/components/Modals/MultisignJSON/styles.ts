import styled from 'styled-components';
import { Container } from '../styles';
import {
  primaryButton,
  secondaryButton,
  successText,
} from '../../TransactionForms/formKit';

// Above the header menus (12) and the contract and wizard modals (6 to 8).
export const Backdrop = styled(Container)`
  z-index: 13;
`;

export const Dialog = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 32rem;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid
    ${props => (props.theme.dark ? props.theme.black20 : props.theme.black10)};
  background-color: ${props => props.theme.white};
  color: ${props => props.theme.black};

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    padding: 16px;
  }
`;

export const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;

  strong {
    font-size: 1rem;
    font-weight: 600;
  }
`;

export const CloseButton = styled.button`
  display: flex;
  padding: 0.25rem;
  border: none;
  background: none;
  color: inherit;
  cursor: pointer;
`;

export const Status = styled.div<{ $signed: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: ${props => (props.$signed ? successText(props) : props.theme.black)};

  &::before {
    content: '';
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background-color: currentColor;
  }
`;

export const Hint = styled.p`
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.4;
  color: ${props => props.theme.black};
`;

export const JSONBox = styled.pre`
  margin: 0;
  padding: 12px;
  min-height: 6rem;
  max-height: 14rem;
  overflow: auto;
  border-radius: 8px;
  font-family: 'Fira Mono', monospace;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: ${props => props.theme.black};
  background-color: ${props => props.theme.background};
  user-select: text;
  -webkit-user-select: text;
`;

export const FileName = styled.span`
  font-size: 0.75rem;
  color: ${props => props.theme.black};
  overflow-wrap: anywhere;
`;

export const Buttons = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 12px;

  @media (max-width: 480px) {
    flex-direction: column-reverse;

    > button {
      width: 100%;
    }
  }
`;

export const ActionButton = styled.button<{
  $primary?: boolean;
  $done?: boolean;
}>`
  ${secondaryButton}

  /* One primary per dialog: the last button (Download) */
  &:last-child {
    ${primaryButton}
  }

  ${props => props.$done && `color: ${successText(props)};`}
`;
