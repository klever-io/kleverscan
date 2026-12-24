import { Form } from '@unform/web';
import { IoIosArrowDown, IoIosArrowUp } from 'react-icons/io';
import styled, { css } from 'styled-components';
import { ReactSelectStyles } from '../Contract/Select/styles';
import {
  cardSurface,
  hasFieldMessage,
  errorColor,
  focusRing,
  formGrid,
  primaryButton,
  secondaryButton,
} from './formKit';

interface IButton {
  submit?: boolean;
}

interface ISpaceForm {
  section?: string;
}

export const FormSection = styled.div<{ inner?: boolean; top?: number }>`
  ${cardSurface}
  ${formGrid}
  position: relative;

  & & {
    padding: 16px;
  }

  /* Tripled: the nested padding above would outweigh the room for a message. */
  &&&${hasFieldMessage} {
    padding-bottom: 40px;
  }

  ${props =>
    props.inner &&
    css`
      grid-column: 1 / -1;
    `}

  ${props =>
    props.top &&
    css`
      top: ${props.top}rem;
    `}
`;

export const FlatPicker = styled.div`
  > div {
    padding: 0;
    border: 0;
    background: none;
  }
`;

export const FormBody = styled(Form as any)<{ inner?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

export const SectionTitle = styled.div`
  grid-column: 1 / -1;
  display: flex;
  color: ${props => props.theme.black};
  font-size: 1rem;
  font-weight: 600;
  user-select: none;
  gap: 8px;
  align-items: center;
  margin-bottom: -0.75rem; /* row gap 28px minus the 16px heading gap */

  > span {
    min-width: fit-content;
  }

  > svg {
    order: 1;
    margin-left: auto;
    font-size: 1.25rem;
    color: ${errorColor};
    cursor: pointer;

    &:hover {
      opacity: 0.8;
    }
  }
`;

export const TooltipSpace = styled.div`
  margin-left: 0.4rem;
  position: absolute;
  left: 2rem;
  bottom: 3rem;
`;

export const InputWrapper = styled.div``;

export const FormGap = styled.div<ISpaceForm>``;

export const ButtonContainer = styled.button<IButton>`
  ${secondaryButton}
  align-self: start;
  justify-self: start;

  &[type='submit'] {
    ${primaryButton}
    height: 48px;
    font-size: 1rem;
  }
`;

export const SelectContainer = styled.div`
  ${ReactSelectStyles}
`;

export const HiddenSubmitButton = styled.button`
  display: none;
`;

export const AdvancedOptsContainer = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  cursor: pointer;
  margin-top: 1rem;
  span {
    color: ${({ theme }) => theme.darkText};
    margin-right: 0.5rem;
    user-select: none;
  }
`;

export const ArrowUpIcon = styled(IoIosArrowUp)`
  color: ${({ theme }) => theme.darkText};
`;

export const ArrowDownIcon = styled(IoIosArrowDown)`
  color: ${({ theme }) => theme.darkText};
`;

export const ContractsList = styled.div`
  width: 100%;

  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));

  grid-auto-columns: auto;
  row-gap: 1rem;
  column-gap: 1rem;

  margin-bottom: 1rem;
  margin-top: 1rem;
`;

export const CheckboxContract = styled.div<{ single?: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  -webkit-user-select: none; /* Safari */
  -ms-user-select: none; /* IE 10+ */
  user-select: none;

  ${({ single }) =>
    single &&
    css`
      grid-column: 1 / -1;
      margin-bottom: 1rem;
    `}

  span {
    color: ${({ theme }) => theme.darkText};
    font-weight: 600;
  }
`;

export const Checkbox = styled.input`
  height: 1rem;
  width: 1rem;
  background: none;
  -webkit-appearance: none;
  border-radius: 0.2rem;

  &::before {
    content: '';
    color: transparent;
    display: block;
    width: inherit;
    height: inherit;
    border-radius: inherit;
    border: 0;
    background-color: transparent;
    background-size: contain;
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.darkText};
  }

  &:focus-visible {
    ${focusRing}
  }

  &:checked {
    background-color: ${({ theme }) => theme.violet};
    &::before {
      box-shadow: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E %3Cpath d='M15.88 8.29L10 14.17l-1.88-1.88a.996.996 0 1 0-1.41 1.41l2.59 2.59c.39.39 1.02.39 1.41 0L17.3 9.7a.996.996 0 0 0 0-1.41c-.39-.39-1.03-.39-1.42 0z' fill='%23fff'/%3E %3C/svg%3E");
    }
  }
`;

export const SectionText = styled.p`
  font-size: 1.1rem;
  font-weight: 400;
  color: ${props => props.theme.darkText};
`;

export const RoyaltiesContainer = styled.div`
  color: ${({ theme }) => theme.darkText};
`;

export const SpanMessage = styled.span`
  position: absolute;
  color: ${({ theme }) => theme.darkText};
  font-weight: 400;
  font-size: 0.9rem;
  right: 1rem;
  @media (min-width: ${props => props.theme.breakpoints.tablet}) {
    right: 0;
    left: 10.5rem;
    top: 5rem;
  }
`;
export const PackRange = styled.div`
  display: flex;
  flex-direction: row;
  gap: 1rem;
  align-items: flex-end;
  justify-content: center;

  > span {
    color: ${({ theme }) => theme.darkText};
    font-weight: 600;
    margin-bottom: 13px;
  }
`;
