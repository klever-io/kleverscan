import { IoIosArrowDown, IoIosArrowUp } from 'react-icons/io';
import styled, { css } from 'styled-components';
import { primaryButton } from '../TransactionForms/formKit';

interface IButton {
  submit?: boolean;
}

interface ISpaceForm {
  section?: string;
}

export const TooltipSpace = styled.div`
  margin-left: 0.4rem;
  position: absolute;
  left: 2rem;
  bottom: 3rem;
`;

export const InputWrapper = styled.div``;

export const FormGap = styled.div<ISpaceForm>``;

export const SubmitContainer = styled.div`
  display: flex;
  flex-direction: column-reverse;
  gap: 12px;

  @media screen and (min-width: ${props => props.theme.breakpoints.mobile}) {
    flex-direction: row;
    align-items: center;
    gap: 16px;
  }
`;

export const FeeContainer = styled.div<{ isMulticontract?: boolean }>`
  display: flex;
  gap: 0.5rem;

  color: ${props => props.theme.darkText};

  ${props =>
    props.isMulticontract
      ? css`
          flex-direction: column;
        `
      : css`
          font-size: 0.875rem;
        `}
`;

export const FeeDetailsContainer = styled.small<{ open: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;

  width: 100%;
  padding: 0.5rem;
  border-radius: 0.5rem;

  opacity: 1;
  visibility: visible;
  transition: opacity 0.2s ease-in-out;

  background-color: ${props => props.theme.lightBlue};
  color: ${props => props.theme.lightGray};

  ${props =>
    !props.open &&
    css`
      display: none;
      visibility: hidden;
      opacity: 0.5;
    `}
`;

export const DetailsArrowContainer = styled.span<{ isOpen: boolean }>`
  cursor: pointer;
  display: grid;
  place-items: center;
  margin-left: 0.5rem;
  margin-top: 0.5rem;

  svg {
    transition: transform 0.2s ease-in-out;
  }

  ${props =>
    props.isOpen &&
    css`
      svg {
        transform: rotate(180deg);
      }
    `}
`;

export const ButtonContainer = styled.button<IButton>`
  ${primaryButton}
  min-width: 200px;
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
