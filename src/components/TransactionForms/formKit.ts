import { css, DefaultTheme } from 'styled-components';

type ThemeProps = { theme: DefaultTheme };

// Contrast on the card surface: 6.5 on #fff, 8.0 on #151515
export const errorColor = ({ theme }: ThemeProps) =>
  theme.dark ? '#ff8a80' : '#b3261e';

// Contrast on the card surface: 7.4 on #fff, 7.6 on #151515
export const accentText = ({ theme }: ThemeProps) =>
  theme.dark ? '#d98be0' : '#8a2a93';

// Off track: 3.9 on #fff, 3.4 on #151515
export const switchTrackColor = ({ theme }: ThemeProps, on: boolean) =>
  on ? theme.violet : theme.dark ? theme.blueGray300 : theme.blueGray400;

// Notice text on its own surface: 6.2 on #fdf3cf, 10.4 on #3a2f0b
export const warningNotice = css`
  background-color: ${({ theme }) => (theme.dark ? '#3a2f0b' : '#fdf3cf')};
  color: ${({ theme }) => (theme.dark ? '#ffe380' : '#7a5200')};
`;

// Warning text alone on the card surface: 6.9 on #fff, 14.4 on #151515
export const warningText = ({ theme }: ThemeProps) =>
  theme.dark ? '#ffe380' : '#7a5200';

// Success text: 6.5 on #fff, 10.5 on #151515, 5.7 on #e4f5ec, 8.2 on #12301f
export const successText = ({ theme }: ThemeProps) =>
  theme.dark ? '#7fd6a8' : '#1f6b46';

export const successNotice = css`
  background-color: ${({ theme }) => (theme.dark ? '#12301f' : '#e4f5ec')};
  color: ${successText};
`;

// Placeholder on the field surface: 4.97 on #fff, 6.96 on #151515
export const placeholderColor = ({ theme }: ThemeProps) =>
  theme.dark ? theme.input.placeholder : '#6b6e8a';

export const mobileOnly = (styles: ReturnType<typeof css>) => css`
  @media (max-width: calc(${({ theme }) =>
      theme.breakpoints.mobile} - 0.02px)) {
    ${styles}
  }
`;

export const focusRing = css`
  outline: 2px solid ${({ theme }) => theme.violet};
  outline-offset: 2px;
`;

export const fieldErrorAttr = 'data-field-error';
export const fieldHelperAttr = 'data-field-helper';
const fieldMessage = `[${fieldErrorAttr}], [${fieldHelperAttr}]`;
export const hasFieldMessage = `:has(${fieldMessage})`;

export const cardSurface = css`
  background-color: ${({ theme }) => theme.white};
  border: 1px solid
    ${({ theme }) => (theme.dark ? theme.black20 : theme.black10)};
  border-radius: 16px;
  padding: 20px;

  /* A message hangs 20px below its field; keep the normal padding under it */
  &${hasFieldMessage} {
    padding-bottom: 40px;
  }
`;

export const formGrid = css`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
  row-gap: 28px;

  ${mobileOnly(css`
    grid-template-columns: minmax(0, 1fr);
  `)}
`;

export const fieldSurface = css`
  width: 100%;
  height: 48px;
  padding: 0 16px;

  border: 1px solid ${({ theme }) => theme.black20};
  border-radius: 8px;
  background-color: ${({ theme }) => theme.white};
  color: ${({ theme }) => theme.black};

  font-size: 1rem;
  font-weight: 500;
  box-shadow: none;
  transition: border-color 0.1s ease-in-out;

  &::placeholder {
    color: ${placeholderColor};
    opacity: 1;
  }

  &:focus-visible {
    ${focusRing}
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const labelText = css`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.darkText};
`;

const buttonBase = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
  padding: 0 20px;
  border: 1px solid transparent;
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: opacity 0.2s;

  &:focus-visible {
    ${focusRing}
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

export const primaryButton = css`
  ${buttonBase}
  background-color: ${({ theme }) => theme.violet};
  color: ${({ theme }) => theme.true.white};

  /* Disabled text: 5.6 on #e4e4ec, 6.3 on #33333d */
  &:disabled {
    opacity: 1;
    background-color: ${({ theme }) => (theme.dark ? '#33333d' : '#e4e4ec')};
    color: ${({ theme }) => (theme.dark ? '#b4b6d0' : '#555770')};
  }
`;

export const secondaryButton = css`
  ${buttonBase}
  background-color: transparent;
  border-color: ${({ theme }) => theme.black20};
  color: ${({ theme }) => theme.black};
`;
