import styled from 'styled-components';
import { ButtonsRow } from '../styles';
import { errorColor } from '@/components/TransactionForms/formKit';

export const DetailsRow = styled.div`
  position: relative;
  width: 100%;
  min-height: 8rem;
  max-height: 30rem;
  flex: 1 1 auto;
  overflow: auto;
  border-radius: 8px;
  background-color: ${props => props.theme.background};
  color: ${props => props.theme.black};
  font-family: 'Fira Mono', monospace;
  font-size: 0.8125rem;
  line-height: 1.5;
  cursor: text;
  scroll-behavior: unset;

  pre,
  code {
    color: inherit;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
  }
`;

export const PayloadButtons = styled(ButtonsRow)`
  > :first-child {
    margin-right: auto;
  }

  @media (max-width: 480px) {
    > :first-child {
      margin-right: 0;
    }
  }
`;

export const HiddenTextArea = styled.textarea`
  position: absolute;
  top: 0;
  left: 0;
  min-width: 100%;
  max-width: 100%;
  height: 100%;
  margin: 0;
  padding: 12px;
  color: transparent;
  border: none;
  outline: none;
  resize: none;
  background-color: transparent;
  font: inherit;
  transition: none;

  overflow: hidden;
  scroll-behavior: unset;

  word-break: break-word;

  tab-size: 1ch;

  caret-color: ${props => props.theme.black};
`;

export const ErrorMessage = styled.div`
  color: ${errorColor};
  font-size: 0.875rem;
  line-height: 1.4;
`;
