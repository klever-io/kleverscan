import { belowWidth } from '@/components/DataList/layout';
import {
  MobileCardItem,
  MobileHeader,
  TableRow,
} from '@/components/Table/styles';
import { css, DefaultTheme } from 'styled-components';

const SKELETON = "[data-testid='skeleton']";

export const belowTablet = (props: { theme: DefaultTheme }): string =>
  belowWidth(Number.parseInt(props.theme.breakpoints.tablet, 10));

export const loadingCardShell = css`
  ${TableRow} {
    gap: 0;
    padding: 12px 14px;
    border-radius: 8px;
  }

  ${TableRow} ${MobileHeader} {
    display: none;
  }

  ${TableRow} ${MobileCardItem} {
    display: flex;
    flex-direction: column;
    grid-column: span 1;
    gap: 0;
    width: auto;
    min-width: 0;
    max-width: none;
    height: auto;
    margin: 0;
    padding: 0;
    border-bottom: none;
    line-height: inherit;
  }

  ${TableRow} ${MobileCardItem} ${SKELETON} {
    margin-left: 0 !important;
  }

  /* The card band zeroes every span height, which collapses the bar. */
  ${TableRow} ${MobileCardItem} ${SKELETON} > span {
    height: 100%;
  }

  ${TableRow} ${MobileCardItem}:first-child,
  ${TableRow} ${MobileCardItem}:last-child {
    padding: 0;
  }
`;

/** One bar one line tall: `1lh` is the line box of the text it stands in for,
 *  at whatever root font size the page runs. */
export const loadingBar = (
  position: number,
  fontSize: string,
  width: string,
  height = '1lh',
) => css`
  ${TableRow} ${MobileCardItem}:nth-child(${position}) {
    font-size: ${fontSize};
  }

  ${TableRow} ${MobileCardItem}:nth-child(${position}) ${SKELETON} {
    width: ${width};
    height: ${height} !important;
  }
`;

export const loadingMetaCell = (
  position: number,
  labelFontSize: string,
  valueFontSize: string,
  valueWidth: string,
) => css`
  ${loadingBar(position, valueFontSize, valueWidth)}

  ${TableRow} ${MobileCardItem}:nth-child(${position})::before {
    content: '';
    display: block;
    width: 45%;
    height: 1lh;
    margin-bottom: 2px;
    border-radius: 5px;
    font-size: ${labelFontSize};
    background-color: ${props => props.theme.black10};
  }
`;
