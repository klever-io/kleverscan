import { ROW_LAYOUT_MIN_WIDTH, belowWidth } from '@/components/DataList/layout';
import {
  accentText,
  badgeColor,
  badgeTint,
  compactFilterRow,
  DATA_LIST_ROW_HEIGHT,
  dataListCardBand,
  dataListRowPadding,
  dataListTableSkin,
  focusRing,
  inCard,
  LegendRow,
  MobileListCard,
  SummaryCard,
  successColor,
  Tile,
  TileSub,
} from '@/components/DataList/styles';
import { Container as TabsRoot, TabContent } from '@/components/Tabs/styles';
import { Container } from '@/styles/common';
import { loadingBar, loadingCardShell, loadingMetaCell } from './loadingCard';
import {
  HeaderItem,
  MobileCardItem,
  TableBody,
  TableRow,
} from '@/components/Table/styles';
import Link from 'next/link';
import styled from 'styled-components';
import { RIGHT_ALIGNED_COLUMNS } from './columns';

/** `nth-child` is 1-based; the column indexes are not. */
const rightAligned = RIGHT_ALIGNED_COLUMNS.map(index => index + 1);

const BELOW_ROW = belowWidth(ROW_LAYOUT_MIN_WIDTH);

export const ProposalIdentity = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
`;

export const ProposalNumberLink = styled(Link)`
  ${inCard('inline-flex', 600)}

  && {
    flex-shrink: 0;
  }

  color: ${accentText};
  text-decoration: none;
  font-variant-numeric: tabular-nums;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }

  /* Stretches the link over its cell or card, so the whole surface opens the
     proposal. Anything that must stay interactive sits in a Raised box. */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  ${focusRing}
`;

export const ProposalCard = styled(MobileListCard)`
  position: relative;
  cursor: pointer;
`;

export const RowLinkOverlay = styled(Link)`
  /* Tripled: the row skin sets a 20px height on cell links at (0,2,1). */
  &&& {
    position: absolute;
    inset: 0;
    height: auto;
  }
`;

export const Raised = styled.div<{ $gap?: boolean }>`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: ${props => (props.$gap ? '4px' : '0')};
  min-width: 0;
  max-width: 100%;

  /* This box is the tooltip's containing block, and fit-content against a
     23px chip wrapped every word (85px wide, lines overlapping). */
  && .react-tooltip {
    width: max-content !important;
  }

  button {
    flex-shrink: 0;
  }
`;

export const DescriptionText = styled.span<{ $empty?: boolean }>`
  ${inCard('block')}

  && {
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 20px;
  }

  font-size: 0.875rem;
  color: ${props => props.theme.darkText};
  font-style: ${props => (props.$empty ? 'italic' : 'normal')};
`;

export const ApprovalCellRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
`;

export const ApprovalBar = styled.div`
  position: relative;
  pointer-events: none;
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  height: 8px;
`;

/** The fill is absolute, so no flex or table-cell sizing can shrink it. */
export const ApprovalTrack = styled.div`
  position: relative;
  width: 100%;
  height: 4px;
  border-radius: 2px;
  overflow: hidden;
  background-color: ${props => props.theme.black10};
`;

export const ApprovalValue = styled.span`
  ${inCard('block', 500)}

  && {
    flex: 0 0 auto;
    width: 3.75rem;
    min-width: 3.75rem;
    text-align: right;
    white-space: nowrap;
  }

  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.black};
`;

export const ThresholdMark = styled.span`
  &&& {
    position: absolute;
    left: 50%;
    top: 0;
    display: block;
    width: 2px;
    min-width: 0;
    height: 8px;
    margin-left: -1px;
    border-radius: 1px;
    background-color: ${props => props.theme.black};
    pointer-events: none;
  }
`;

export const ApprovalFill = styled.div<{ $passed: boolean }>`
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  min-width: 2px;
  background-color: ${props =>
    props.$passed ? successColor(props) : accentText(props)};
`;

export const ParameterCell = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
`;

export const ParameterName = styled.span`
  ${inCard('block')}

  && {
    flex: 0 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    /* The cell gives 16px lines; Manrope at 14px needs 19px or the clip cuts descenders. */
    line-height: 1.4;
  }

  font-size: 0.875rem;
  color: ${props => props.theme.black};
`;

export const MoreChip = styled.span`
  && {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    height: 18px;
    min-width: 0;
    padding: 2px 6px;
    font-weight: 700;
    cursor: default;
  }
  border-radius: 4px;
  font-size: 0.6875rem;
  font-variant-numeric: tabular-nums;
  color: ${props => badgeColor(props, 'accent')};
  border: 1px solid ${props => badgeColor(props, 'accent')};
  background-color: ${props => badgeTint(props, 'accent')};
`;

export const MobileDescription = styled.p`
  margin: 8px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.875rem;
  color: ${props => props.theme.darkText};
`;

export const MobileMetaGrid = styled.dl`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  margin: 12px 0 0;

  dt {
    font-size: 0.6875rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: ${props => props.theme.darkText};
  }

  dd {
    margin: 2px 0 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
    color: ${props => props.theme.black};
  }
`;

/* Unclipped, so a tooltip or the copy button can leave the box; the text
   inside carries its own ellipsis. One fixed line: a 20px tooltip trigger or
   the 24px button otherwise made its card taller than its neighbours. */
export const MobileOpenValue = styled.dd`
  && {
    overflow: visible;
  }

  ${ParameterCell}, ${Raised} {
    height: 1.125rem;
  }

  /* At 320 the half-width column is 6px short of address plus button; the
     button's own 5px of air around its icon makes up for it. */
  ${Raised} {
    gap: 0;
  }

  ${Raised} button {
    margin-right: -5px;
  }

  && ${ParameterName} {
    font-size: inherit;
    line-height: normal;
  }
`;

export const ProposalsTableWrapper = styled.div`
  ${dataListTableSkin}
  ${compactFilterRow}

  ${TableRow} ${MobileCardItem} {
    position: relative;
  }

  ${dataListCardBand(BELOW_ROW)}

  @media screen and (max-width: ${BELOW_ROW}) {
    ${loadingCardShell}

    ${TableRow} {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      column-gap: 12px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(-n + 2) {
      min-height: 20px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(n + 3):nth-child(-n + 4) {
      grid-column: 1 / -1;
      margin-top: 8px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(n + 5) {
      grid-column: span 2;
      margin-top: 8px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(-n + 6):nth-child(n + 5) {
      margin-top: 12px;
    }

    ${loadingBar(1, '1rem', '60%')}
    ${loadingBar(2, '1rem', '80%', '18px')}
    ${loadingBar(3, '0.875rem', '70%')}
    ${loadingBar(4, '0.8125rem', '100%')}
    ${loadingMetaCell(5, '0.6875rem', '0.8125rem', '60%')}
    ${loadingMetaCell(6, '0.6875rem', '0.8125rem', '60%')}
    ${loadingMetaCell(7, '0.6875rem', '0.8125rem', '60%')}
    ${loadingMetaCell(8, '0.6875rem', '0.8125rem', '60%')}
  }

  @media screen and (min-width: ${props => props.theme.breakpoints.tablet}) {
    ${dataListRowPadding}

    ${TableBody} {
      table-layout: fixed;
      min-width: 0;
    }

    ${MobileCardItem} {
      height: ${DATA_LIST_ROW_HEIGHT};
      white-space: nowrap;
    }

    ${MobileCardItem} a,
    ${MobileCardItem} > span {
      height: 20px;
    }

    ${MobileCardItem} a:hover,
    ${MobileCardItem} a:focus-visible {
      text-decoration: underline;
      text-underline-offset: 0.2rem;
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

export const ProposalsPageContainer = styled(Container)`
  /* The card ends in a 24px margin; the tab row's own 2rem made a 57px gap. */
  ${TabsRoot} {
    margin-top: 0;
  }

  [data-testid^='tab-content'] {
    margin-top: 1.5rem;
  }

  /* TabContent's 2rem block margin opened a dead band under the card. */
  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    ${TabContent} {
      margin: 0;
    }
  }
`;

export const ProposalsSummaryCard = styled(SummaryCard)`
  margin-top: 1.5rem;

  ${Tile} {
    min-height: 66.5px;
  }

  /* One line each: a wrapping sub makes the height depend on the translation. */
  ${TileSub} {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  ${LegendRow} {
    min-height: 1.03125rem;
  }
`;

export const SummaryDivider = styled.div`
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid ${props => props.theme.black10};
`;

export const SummaryExplanation = styled.p`
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: ${props => props.theme.darkText};
`;
