import styled from 'styled-components';
import { ButtonContainer, Container } from '../styles';

// Above the header menus (12) and the contract and wizard modals (6 to 8).
export const Backdrop = styled(Container)`
  z-index: 13;
`;

export const Dialog = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: min(32rem, calc(100vw - 1.5rem));
  max-height: calc(100vh - 2rem);
  overflow-y: auto;
  padding: 1.25rem;
  border-radius: 1rem;
  background-color: ${props => props.theme.card.background};
  color: white;
`;

export const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;

  strong {
    font-size: 1.125rem;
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
  color: ${props =>
    props.$signed ? props.theme.table.success : props.theme.lightGray};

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
  font-size: 0.8rem;
  line-height: 1.4;
  color: ${props => props.theme.lightGray};
`;

export const JSONBox = styled.pre`
  margin: 0;
  padding: 0.75rem;
  min-height: 6rem;
  max-height: 14rem;
  overflow: auto;
  font-size: 0.75rem;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.8);
  background-color: rgba(0, 0, 0, 0.35);
  border-top: 1px solid ${props => props.theme.card.border};
  border-bottom: 1px solid ${props => props.theme.card.border};
  user-select: text;
  -webkit-user-select: text;
`;

export const FileName = styled.span`
  font-size: 0.75rem;
  color: ${props => props.theme.lightGray};
  overflow-wrap: anywhere;
`;

export const Buttons = styled.div`
  display: flex;
  gap: 0.75rem;
`;

export const ActionButton = styled(ButtonContainer)<{
  $primary?: boolean;
  $done?: boolean;
}>`
  flex: 1;
  width: auto;
  font: inherit;
  font-size: 0.875rem;
  ${props => props.$primary && `background-color: ${props.theme.purple};`}
  ${props => props.$done && `background-color: ${props.theme.table.success};`}

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    width: auto;
  }
`;
