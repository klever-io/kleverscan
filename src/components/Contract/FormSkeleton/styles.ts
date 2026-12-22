import styled from 'styled-components';

/** Holds the label's real line box (nbsp); the bar is overlaid on it. */
export const LabelLine = styled.span<{ $width?: string }>`
  position: relative;
  display: block;
  && {
    min-width: ${props => props.$width ?? '8rem'};
  }

  > span {
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: 0;
    width: 100%;
  }
`;
