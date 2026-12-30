import styled, { css } from 'styled-components';

/** Holds the label's real line box (nbsp); the bar is overlaid on it. */
export const LabelLine = styled.span<{
  $width?: string;
  $mobileWidth?: string;
}>`
  position: relative;
  display: block;
  && {
    min-width: ${props => props.$width ?? '8rem'};
  }

  ${props =>
    props.$mobileWidth &&
    css`
      @media (max-width: 767.98px) {
        && {
          min-width: ${props.$mobileWidth};
        }
      }
    `}

  > span {
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: 0;
    width: 100%;
  }
`;
