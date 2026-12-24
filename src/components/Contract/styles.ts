import { DefaultCardStyleWithBorder, DefaultCardStyles } from '@/styles/common';
import { lighten, transparentize } from 'polished';
import { BsPersonSquare } from 'react-icons/bs';
import { IoMdClose } from 'react-icons/io';
import { RiCopperCoinLine } from 'react-icons/ri';
import styled, { css, keyframes } from 'styled-components';
import { createElement } from 'react';
import {
  accentText,
  cardSurface,
  errorColor,
  fieldSurface,
  formGrid,
  labelText,
  focusRing,
  mobileOnly,
  secondaryButton,
  successNotice,
} from '../TransactionForms/formKit';

const defaultStyles = fieldSurface;

export const LoadingBackground = styled.div`
  position: fixed;
  top: 0;
  left: 0;

  width: 100vw;
  height: 100vh;
  z-index: 8;

  background-color: ${props => transparentize(0.4, props.theme.true.black)};

  display: grid;
  place-items: center;

  > div {
    width: 10rem;
    height: 10rem;

    > svg {
      width: 100%;
      height: 100%;
    }
  }
`;

export const CloseIcon = styled.button.attrs({
  type: 'button',
  'aria-label': 'Dismiss',
  children: createElement(IoMdClose, { size: 20 }),
})`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: inherit;
  cursor: pointer;

  &:focus-visible {
    ${focusRing}
  }
`;

export const Container = styled.div`
  margin: auto;
  width: 100%;
  max-width: 1200px;

  display: flex;
  flex-direction: column;
  gap: 16px;

  @media screen and (max-width: ${props => props.theme.breakpoints.tablet}) {
    width: 100%;
  }
`;

export const Header = styled.div`
  width: 100%;
  padding: 1rem;
  padding-bottom: 2rem;

  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-direction: column;
  border-bottom: 1px solid ${props => props.theme.card.border};
`;

export const Title = styled.h1`
  width: 100%;
  font-size: 1.5rem;
  font-weight: bold;

  color: ${props => props.theme.white};
`;

export const ChooseContainer = styled.div`
  width: 100%;
  min-height: 20rem;

  display: flex;
  justify-content: space-around;

  padding: 1rem;
  border-radius: 1rem;

  margin: 1rem 0;

  background-color: ${props => props.theme.form.background};
`;

const BaseIconStyle = css`
  width: 100%;
  height: 3rem;

  transition: 0.2s ease-in-out;
`;

export const TokenIcon = styled(RiCopperCoinLine)`
  ${BaseIconStyle}
`;
export const NFTIcon = styled(BsPersonSquare)`
  ${BaseIconStyle}
`;

export const ChooseItemText = styled.span`
  transition: 0.2s ease-in-out;

  font-size: 1.2rem;
`;

export const ChooseItem = styled.button`
  width: 30%;

  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  gap: 1rem;

  border: none;
  border-radius: 1rem;

  background-color: ${props => props.theme.card.border};

  transition: 0.2s ease;

  &:hover {
    background-color: ${props => props.theme.violet};

    ${ChooseItemText} {
      color: ${props => props.theme.white};
    }
    svg {
      color: ${props => props.theme.white};
    }
  }
`;

export const InputContainer = styled.div`
  margin-top: 1rem;
  padding: 1.5rem;
  padding-top: 3rem;

  position: relative;

  border-radius: 1rem;

  background-color: ${props => props.theme.form.background};
`;

const ColorChangeAnimation = keyframes`
  0% {
      filter: brightness(1.5);
      box-shadow: 0 0 1rem 0 rgba(255, 255, 255, 0.1);
    }
    100% {
      filter: brightness(1);
      box-shadow: none;
    }
`;

export const ExtraOptionContainer = styled.div`
  ${successNotice}
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 1rem 0;
  padding: 12px 16px;
  border-radius: 12px;
  font-size: 0.875rem;
  line-height: 1.45;

  strong {
    flex: none;
    font-weight: 700;
  }

  a {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font-family: 'Fira Mono', monospace;
    font-size: 0.8125rem;
    color: inherit;
    text-decoration: none;
    animation: none;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      ${focusRing}
    }

    span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    svg {
      flex: none;
    }
  }
`;

export const IconsContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  flex: none;

  ${mobileOnly(css`
    > button:not(:last-child) {
      box-sizing: content-box;
      min-width: 20px;
      min-height: 20px;
      padding: 10px 8px 10px 12px;
      margin: -10px -8px -10px -12px;
    }
  `)}
`;

export const SelectContainer = styled.div<{ span?: number }>`
  ${cardSurface}
  ${formGrid}
  align-items: start;
  width: 100%;

  ${props => css`
    grid-column: auto / span ${props.span ?? 1};
  `}

  ${mobileOnly(css`
    grid-column: auto / span 1;
  `)}
`;

interface ISelect {
  size?: number;
  configITO?: boolean;
}

export const SelectContent = styled.div<ISelect>`
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;

  max-width: ${props => (props.size ? `${props.size}%` : 'unset')};

  ${props =>
    props.configITO &&
    css`
      grid-column: 1 / -1;
    `}
`;

export const AssetTriggerContainer = styled.div`
  width: 100%;
  position: relative;
  margin-top: 3rem;
`;

export const FieldLabel = styled.label`
  ${labelText}
  user-select: none;
  margin-bottom: 6px;

  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;

  span {
    min-width: fit-content;
  }
`;

export const BalanceLabel = styled.label`
  user-select: none;
  display: flex;
  color: ${accentText};
  font-size: 0.75rem;
  margin-top: 6px;

  white-space: nowrap;
`;

export const AssetIDInput = styled.input<{ $error?: boolean }>`
  ${defaultStyles}

  ${props =>
    props.$error &&
    css`
      border: 1px solid ${errorColor(props)};
    `}
`;

export const BalanceContainer = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;

  > label {
    margin-bottom: 0;
  }
`;

export const CardContainer = styled.div`
  width: 100%;
  max-width: 1200px;

  font-size: 0.875rem;

  div {
    span {
      color: ${props => props.theme.darkText};
    }
  }

  @media screen and (max-width: ${props => props.theme.breakpoints.tablet}) {
    width: 100%;
  }
`;

export const CreateTxContainer = styled.div<{ isMultiContract?: boolean }>`
  display: flex;
  gap: 1rem;
`;

export const SectionFormContainer = styled.div`
  width: 100%;
`;

export const FormActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

export const ActionButton = styled.button`
  ${secondaryButton}
`;

export const TypeCard = styled.div`
  ${cardSurface}
  display: flex;
  flex-direction: column;
`;

export const TypeLabel = styled.span`
  ${labelText}
  margin-bottom: 6px;
`;

export const TypeInfo = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px 16px;

  font-size: 0.875rem;
  color: ${props => props.theme.darkText};

  &:not(:first-child) {
    margin-top: 12px;
  }

  b {
    color: ${props => props.theme.black};
    font-weight: 600;
  }
`;

export const TypeFee = styled.span`
  white-space: nowrap;
`;
