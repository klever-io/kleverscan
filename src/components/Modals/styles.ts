import { transparentize } from 'polished';
import styled, { css } from 'styled-components';
import { IButton } from '../Button';
import {
  focusRing,
  primaryButton,
  secondaryButton,
  warningText,
} from '../TransactionForms/formKit';

export const Container = styled.div<{ open?: boolean }>`
  position: fixed;
  top: 0;
  left: 0;
  display: grid;
  place-items: center;
  width: 100vw;
  height: 100vh;
  padding: 16px;
  z-index: 6;
  background-color: ${props => transparentize(0.4, props.theme.true.black)};

  transition: all 0.2s ease-in-out;

  ${props =>
    props.open
      ? css`
          opacity: 1;
          visibility: visible;
          transform: translateY(0);
        `
      : css`
          opacity: 0;
          visibility: hidden;
          transform: translateY(1rem);
        `}
`;

export const Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 720px;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid
    ${props => (props.theme.dark ? props.theme.black20 : props.theme.black10)};
  background-color: ${props => props.theme.white};
  color: ${props => props.theme.black};

  && h1 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: ${props => props.theme.black};
  }

  &:focus-visible {
    ${focusRing}
  }

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    padding: 16px;
  }
`;

export const ContentHeader = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
`;

export const DetailsRow = styled.pre`
  width: 100%;
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background-color: ${props => props.theme.background};
  color: ${props => props.theme.black};
  font-family: 'Fira Mono', monospace;
  font-size: 0.8125rem;
  line-height: 1.5;
  position: relative;
  overflow: auto;
`;

export const MessageContent = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 0.875rem;
  line-height: 1.5;
  color: ${props => props.theme.black};

  svg {
    min-width: 24px;
    color: ${warningText};
  }
`;

export const ButtonsRow = styled.div`
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 12px;
  flex-shrink: 0;

  @media (max-width: 480px) {
    flex-direction: column-reverse;

    > button {
      width: 100%;
    }
  }
`;

export const ButtonContainer = styled.button<IButton & { $primary?: boolean }>`
  ${props => (props.$primary ? primaryButton : secondaryButton)}
`;
