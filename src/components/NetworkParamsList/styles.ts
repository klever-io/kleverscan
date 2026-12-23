import {
  accentText,
  DATA_LIST_ROW_HEIGHT,
  dataListRowPadding,
  dataListTableSkin,
} from '@/components/DataList/styles';
import {
  HeaderItem,
  MobileCardItem,
  TableRow,
} from '@/components/Table/styles';
import {
  belowTablet,
  loadingBar,
  loadingCardShell,
} from '@/components/ProposalsList/loadingCard';
import styled, { keyframes } from 'styled-components';
import { RIGHT_ALIGNED_COLUMNS } from './columns';

/** `nth-child` is 1-based; the column indexes are not. */
const rightAligned = RIGHT_ALIGNED_COLUMNS.map(index => index + 1);

export const ParameterNameText = styled.span`
  && {
    display: block;
    height: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    /* The cell gives 16px lines; Manrope at 14px needs 19px or the clip cuts descenders. */
    line-height: 1.4;
  }

  font-size: 0.875rem;
  color: ${props => props.theme.black};
`;

/** The modal button fills its column by default; here it is a pill that
 *  sits at the cell's right edge. */
export const ProposeChangeCell = styled.div`
  display: flex;
  justify-content: flex-end;
  width: 100%;

  button {
    width: auto;
    min-width: 0;
    max-width: none;
    gap: 0;
    padding: 2px 14px;
    white-space: nowrap;
    font-size: 0.8125rem;
    line-height: 1.25rem;
    color: ${accentText};
    border-color: ${accentText};
  }

  && button > span {
    display: inline;
    height: auto;
    min-width: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: inherit;
  }

  && button:hover > span {
    color: ${props => props.theme.true.white};
  }
`;

export const MobileParamBody = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  > div:first-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  ${ProposeChangeCell} {
    width: auto;
    flex-shrink: 0;
  }
`;

export const MobileParamNumber = styled.span`
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.darkText};
`;

export const MobileParamTitle = styled.span`
  font-size: 0.9375rem;
  font-weight: 500;
  color: ${props => props.theme.black};
`;

export const MobileParamValue = styled.span`
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.darkText};
`;

export const NetworkParamsTableWrapper = styled.div`
  ${dataListTableSkin}

  @media screen and (max-width: ${belowTablet}) {
    ${loadingCardShell}

    ${TableRow} {
      grid-template-columns: minmax(0, 1fr) auto;
      column-gap: 12px;
      row-gap: 2px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(4) {
      grid-column: 2;
      grid-row: 1 / span 3;
      align-self: center;
    }

    ${loadingBar(1, '0.75rem', '25%')}
    ${loadingBar(2, '0.9375rem', '55%')}
    ${loadingBar(3, '0.875rem', '40%')}
    ${loadingBar(4, '0.8125rem', '7rem', 'calc(1.25rem + 6px)')}
  }

  @media screen and (min-width: ${props => props.theme.breakpoints.tablet}) {
    ${dataListRowPadding}

    ${MobileCardItem} {
      height: ${DATA_LIST_ROW_HEIGHT};
      white-space: nowrap;
    }

    ${rightAligned
      .map(
        position => `
    ${MobileCardItem}:nth-child(${position}),
    ${HeaderItem}:nth-child(${position}) {
      text-align: right;
    }

    ${MobileCardItem}:nth-child(${position}) > span,
    ${MobileCardItem}:nth-child(${position}) > div {
      justify-content: flex-end;
    }`,
      )
      .join('')}
  }
`;

const rotate = keyframes`
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
`;

export const RefreshSlot = styled.div`
  margin-left: auto;
`;

/** Same box as the refresh button inside the shared Table's page-size block. */
export const RefreshButtonStyled = styled.button<{ $loading: boolean }>`
  cursor: pointer;
  display: grid;
  place-items: center;
  height: 40px;
  width: 40px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background-color: ${props =>
    props.theme.dark ? props.theme.card.background : props.theme.blueGray300};
  transition: 0.2s ease;

  svg {
    color: ${props => props.theme.true.white};
    animation: ${props => (props.$loading ? rotate : 'none')} 1s linear infinite;
  }

  &:hover {
    background-color: ${props => props.theme.violet};
  }

  &:focus-visible {
    outline: 2px solid ${props => props.theme.violet};
    outline-offset: 2px;
  }
`;
