import { transparentize } from 'polished';
import { BsQuestionCircleFill } from 'react-icons/bs';
import styled, { css } from 'styled-components';
import {
  accentText,
  errorColor,
  fieldErrorAttr,
  fieldHelperAttr,
  fieldSurface,
  focusRing,
  labelText,
  mobileOnly,
  primaryButton,
  switchTrackColor,
} from '../formKit';

interface IProps {
  error?: boolean;
  disabled?: boolean;
  valid?: boolean;
  span?: number;
  toggle?: boolean;
  type?: string;
  zIndex?: number;
  logoWarning?: boolean;
  paddingTop?: number;
  warning?: string;
  $inline?: boolean;
}

interface ILabel {
  disabled?: boolean;
}

const defaultStyles = fieldSurface;

export const StyledInput = styled.input<IProps>`
  height: ${({ type }) => (type === 'hidden' ? '0' : '48px')};

  color-scheme: ${props => (props.theme.dark ? 'dark' : 'auto')};

  ${defaultStyles}

  /* Set valid css */
  ${({ theme, valid }) =>
    valid
      ? css`
          border: 1px solid ${theme.status.done} !important;
          + label {
            color: ${theme.status.done} !important;
          }
        `
      : null}

  /* Set error css */
  ${({ theme, error }) =>
    error
      ? css`
          border: 1px solid ${errorColor({ theme })} !important;
          + label {
            color: ${errorColor({ theme })} !important;
          }
        `
      : null}
  ${({ theme, warning }) =>
    warning
      ? css`
          color: ${theme.warning.message} !important;
          border: 1px solid ${theme.warning.message} !important;
          + label {
            color: ${theme.warning.message} !important;
          }
        `
      : null}

  
  ${({ type }) =>
    type === 'hidden'
      ? css`
          position: absolute;
          top: 100;
          bottom: 0;
          z-index: -2;
          pointer-events: none;
          color: transparent;
          border: none;
          outline: none;
        `
      : null}

${({ theme, logoWarning }) =>
    logoWarning
      ? css`
          color: ${theme.status.warning} !important;
          border: 1px solid ${theme.status.warning} !important;
          background-color: transparent !important;
          + label {
            color: ${theme.status.warning} !important;
          }
        `
      : null}

  /* Remove view password icon */
  /* Microsoft Edge */
  &::-ms-reveal {
    display: none;
  }
  /* Safari */
  &::-webkit-contacts-auto-fill-button,
  &::-webkit-credentials-auto-fill-button {
    visibility: hidden;
    display: none !important;
    pointer-events: none;
    height: 0;
    width: 0;
    margin: 0;
  }

  /* Remove number spinners */
  &[type='number']::-webkit-outer-spin-button,
  &[type='number']::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  &[type='number'] {
    appearance: textfield;
    -moz-appearance: textfield;
  }

  &:disabled {
    cursor: not-allowed;
  }
`;

export const FileInput = styled.input<{ Dragging: boolean }>`
  ${defaultStyles}

  border-style: dashed;

  height: 5rem;
  padding: 0.5rem 1rem;
  line-height: 3.75rem;

  &::-webkit-file-upload-button {
    display: none;
  }
  &::before {
    content: 'Browse Files';
    display: inline;

    max-width: 10rem;
    background: ${({ theme }) => theme.violet};
    color: ${({ theme }) => theme.true.white};
    padding: 0.5rem 1rem;
    margin: 0 1rem;
    border-radius: 0.5rem;
    cursor: pointer;
  }

  ${({ theme, Dragging }) =>
    Dragging
      ? css`
          border-color: ${theme.violet};
          background-color: ${transparentize(0.9, theme.violet)};
        `
      : null}
`;

export const StyledTextArea = styled.textarea<IProps>`
  ${defaultStyles}

  min-width: 100%;
  max-width: 100%;

  height: auto;
  min-height: 96px;
  padding: 12px 16px;

  ${({ theme, error }) =>
    error
      ? css`
          border: 1px solid ${errorColor({ theme })} !important;
          + label {
            color: ${errorColor({ theme })} !important;
          }
        `
      : null}
`;

export const TooltipContent = styled.div`
  &:hover {
    visibility: visible;
  }
  color: ${props => props.theme.form.tooltip};
  position: absolute;
  display: inline-block;
  background-color: ${props => props.theme.form.tooltipContainer};
  padding: 0.4rem 0.5rem 0.4rem 0.5rem;
  margin-left: 1.25rem;
  border-radius: 0.2rem;
  font-size: smaller;
  visibility: hidden;
  width: 100%;
  max-width: fit-content;
  transform: translateY(-25%);
  span {
    font-weight: 300;
  }
`;

export const Container = styled.div<IProps>`
  width: 100%;
  position: relative;

  display: flex;
  flex-direction: column;
  justify-content: flex-end;

  ${props => css`
    grid-column: auto / span ${props.span ?? 1};
    padding-top: ${props.paddingTop ? props.paddingTop : 0}rem;
  `}

  ${mobileOnly(css`
    grid-column: auto / span 1;
  `)}

  ${props =>
    props.$inline &&
    css`
      flex-direction: row;
      align-items: center;
      align-self: end;
      justify-content: space-between;
      gap: 16px;
      min-height: 48px;

      > label:first-child {
        flex: 1;
        width: auto;
        margin-bottom: 0;
      }
    `}

  > span {
    color: ${props => (props.error ? errorColor(props) : props.theme.darkText)};

    font-weight: 400;
    font-size: 0.75rem;
  }

  ${props =>
    props.type === 'textarea' &&
    css`
      height: auto;
    `}

  ${props =>
    props.zIndex &&
    css`
      z-index: ${props.zIndex};
    `}
`;

export const ToggleOption = styled.span`
  font-size: 0.875rem;
`;

export const ToggleContainer = styled.div<IProps>`
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  font-size: 0.875rem;
  opacity: ${props => (props.disabled ? 0.5 : 1)};
  pointer-events: ${props => (props.disabled ? 'none' : 'auto')};
  color: ${props => props.theme.darkText};
  user-select: none;
`;

export const Slider = styled.div<{ active?: string; disabled?: boolean }>`
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: ${props =>
    switchTrackColor(props, props?.active === 'true')};
  transition: 0.2s;
  border-radius: 12px;
  &:before {
    position: absolute;
    content: '';
    height: 18px;
    width: 18px;
    left: 3px;
    bottom: 3px;
    background-color: ${({ theme }) => theme.true.white};
    transition: 0.2s;
    border-radius: 50%;
  }

  ${({ disabled }) =>
    disabled &&
    css`
      cursor: not-allowed;
    `}
`;

export const Toggle = styled.label`
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  flex: none;
  width: 44px;
  height: 24px;
  input {
    opacity: 0;
    width: 0;
    height: 0;
  }

  ${mobileOnly(css`
    height: 40px;

    ${Slider} {
      top: 8px;
      bottom: 8px;
    }
  `)}

  input:checked + ${Slider}:before {
    transform: translateX(20px);
  }

  input:focus-visible + ${Slider} {
    ${focusRing}
  }
`;

export const RightContentContainer = styled.div`
  position: absolute;

  top: 50%;
  right: 0;
  transform: translateY(-50%);

  padding: 1rem;

  display: flex;
  align-items: center;
  justify-content: flex-end;
`;

export const InfoIcon = styled(BsQuestionCircleFill)`
  width: 16px;
  height: 16px;
  color: ${({ theme }) => theme.darkText};
`;

export const TooltipContainer = styled.div<{
  tooltip?: string;
}>`
  display: flex;
  user-select: none;
  position: relative;
  width: fit-content;
  > svg {
    align-self: center;
  }
  &:hover {
    width: calc(100% - 1rem);
    div {
      visibility: visible;
    }
  }
  @media screen and (max-width: ${props => props.theme.breakpoints.tablet}) {
    font-size: 1rem;
  }
`;

export const RequiredSpan = styled.span`
  font-size: 0.75rem;
  color: ${accentText};
`;

export const InputLabel = styled.label<ILabel>`
  ${labelText}
  user-select: none;
  position: relative;

  width: 100%;

  margin-bottom: 6px;

  display: flex;
  flex-wrap: wrap;
  align-items: center;

  gap: 4px 0.5rem;

  transition: transform 0.2s ease;

  z-index: 2;

  > span,
  p {
    opacity: ${props => (props.disabled ? 0.5 : 1)};
    ${labelText}
    min-width: fit-content;
  }

  &:hover {
    z-index: 6;
  }
`;

const reservedMessage = css`
  display: block;
  margin: 4px 0 -20px;
  font-size: 0.75rem;
  font-weight: 400;
  line-height: 1rem;
  overflow-wrap: anywhere;
`;

export const ErrorMessage = styled.span.attrs(
  () => ({ [fieldErrorAttr]: '' }) as Record<string, string>,
)<{ warning?: boolean }>`
  && {
    ${reservedMessage}
    color: ${errorColor};
  }

  ${({ theme, warning }) =>
    warning &&
    css`
      color: ${theme.status.warning} !important;
    `}
`;

export const HelperText = styled.span.attrs(
  () => ({ [fieldHelperAttr]: '' }) as Record<string, string>,
)`
  && {
    ${reservedMessage}
    color: ${({ theme }) => theme.darkText};
  }
`;

export const MarginRightAutoLabel = styled.span`
  width: 100%;
  margin-right: auto;
`;

export const DropdownCustomLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  margin: 0;
  > span {
    white-space: nowrap;
  }

  input[type='checkbox'] {
    appearance: none;
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0;
    border: 1px solid ${({ theme }) => theme.black20};
    border-radius: 4px;
    background-color: ${({ theme }) => theme.white};
    background-position: center;
    background-repeat: no-repeat;
    cursor: pointer;

    &:checked {
      border-color: ${({ theme }) => theme.violet};
      background-color: ${({ theme }) => theme.violet};
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M15.88 8.29L10 14.17l-1.88-1.88a.996.996 0 1 0-1.41 1.41l2.59 2.59c.39.39 1.02.39 1.41 0L17.3 9.7a.996.996 0 0 0 0-1.41c-.39-.39-1.03-.39-1.42 0z' fill='%23fff'/%3E%3C/svg%3E");
    }

    &:focus-visible {
      ${focusRing}
    }
  }
`;

export const DropdownCustomLabelSelectStyles = {
  control: (base: any): any => ({
    ...base,
    '@media (max-width: 767.98px)': {
      '&::before': {
        content: '""',
        position: 'absolute',
        top: '-18px',
        left: 0,
        right: 0,
        height: '40px',
      },
    },
    height: '22px !important',
    minWidth: '4rem',
    minHeight: '22px !important',
    padding: '0 !important',
    fontSize: '0.8rem',
    lineHeight: '0.8rem',
  }),
  valueContainer: (base: any): any => ({
    ...base,
    padding: '0 0.25rem 0 0.5rem',
    margin: '-0.35rem 0 0 0 ',
    lineHeight: '0.8rem',
    height: '2rem',
  }),
  indicatorSeparator: (base: any): any => ({
    ...base,
    display: 'none',
  }),
  dropdownIndicator: (base: any): any => ({
    ...base,
    padding: '0 0.5rem 0 0',
    margin: '-0.35rem 0 0 0 ',
  }),
  option: (base: any): any => ({
    ...base,
    fontSize: '0.8rem',
    lineHeight: '0.8rem',
    padding: '0.25rem',
  }),
};

export const ValidateButton = styled.button`
  ${primaryButton}

  margin-left: auto;
`;

export const ModalCreateTxLink = styled.a`
  margin-left: 0.5rem;
  cursor: pointer;
  color: ${props => props.theme.purple};
`;
