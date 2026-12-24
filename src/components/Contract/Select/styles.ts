import { DefaultCardStyles } from '@/styles/common';
import styled, { css } from 'styled-components';
import {
  errorColor,
  labelText,
  placeholderColor,
} from '../../TransactionForms/formKit';

interface IContainer {
  zIndex?: number;
  $error?: boolean;
}

export const ReactSelectStyles = css`
  --select-border-color: ${props => props.theme.black20};

  .react-select {
    margin: 0;
    width: 100%;
  }
  .react-select-empty {
    margin: 0;
    width: 100%;
    .react-select__control {
      border: 1px dashed ${props => props.theme.card.border};
      filter: opacity(0.7);
      &:hover:not(&:focus):not(&:disabled) {
        filter: opacity(1) brightness(1.2);
      }
    }
  }

  .react-select__control {
    ${DefaultCardStyles}
    border-radius: 8px;
    border: 1px solid var(--select-border-color);
    height: 48px;
    width: 100%;
    padding: 0 8px;
    color: ${props => props.theme.black};
    box-shadow: none;

    min-height: 48px;

    transition: border-color 0.1s ease-in-out;
    &:hover {
      border-color: var(--select-border-color);
    }
  }
  .react-select__control--is-focused {
    color: ${props => props.theme.black};
    border: 1px solid var(--select-border-color);
    box-shadow: none;
    outline: 2px solid ${props => props.theme.violet} !important;
    outline-offset: 2px !important;
  }
  .react-select__placeholder {
    color: ${placeholderColor};
  }
  .react-select__indicator-separator {
    display: none;
  }
  .react-select__dropdown-indicator {
    color: ${props => props.theme.darkText};
    &:hover {
      color: ${props => props.theme.darkText};
    }
  }
  .react-select__value-container {
    padding: 0 8px;
    width: 100%;
    border-radius: 8px;
    border: none;
    color: ${props => props.theme.black};
    caret-color: ${props => props.theme.black};
  }
  .react-select__input {
    color: ${props => props.theme.black} !important;
  }
  .react-select__menu {
    ${DefaultCardStyles}
    border-radius: 0.5rem;
    border: 1px solid var(--select-border-color);
    color: ${props => props.theme.darkText};
    overflow: overlay;
    padding-left: 4px;
  }
  .react-select__option {
    background-color: unset;
    border-radius: 0.5rem;
    border: 1px solid transparent;
    color: ${props => props.theme.darkText};
    &:hover:not(&:focus):not(&:disabled) {
      border: 1px solid var(--select-border-color);
    }
  }
  .react-select__single-value {
    color: ${props => props.theme.black};
  }
  .react-select--is-disabled {
    opacity: 0.5;
  }
`;

export const Container = styled.div<IContainer>`
  position: relative;

  width: 100%;
  display: flex;
  z-index: ${props => props.zIndex};
  user-select: none;

  flex-direction: column;
  span {
    padding-bottom: 0.25rem;

    color: ${props => props.theme.darkText};
    font-weight: 600;
    font-size: 0.9rem;
  }
  ${ReactSelectStyles}

  ${props =>
    props.$error &&
    css`
      .react-select__control {
        border-color: ${errorColor};
      }
    `}
`;

export const TitleLabel = styled.label`
  ${labelText}
  user-select: none;

  display: flex;
  align-items: center;

  gap: 0.5rem;
  margin-bottom: 6px;
`;
