import {
  accentText,
  badgeColor,
  MobileTopRow,
  compactFilterFloat,
  DATA_LIST_ROW_HEIGHT,
  dataListTableSkin,
  Tile,
  TilesGrid,
  TileValue,
} from '@/components/DataList/styles';
import {
  HeaderItem,
  MobileCardItem,
  TableBody,
  TableGradientBorder,
  TableRow,
} from '@/components/Table/styles';
import {
  belowTablet,
  loadingBar,
  loadingCardShell,
  loadingMetaCell,
} from '@/components/ProposalsList/loadingCard';
import { ButtonVote, Status } from '@/styles/common';
import { mix } from 'polished';
import styled from 'styled-components';
import { RIGHT_ALIGNED_COLUMNS } from './Voters/columns';

/* Local to the proposal detail page. The rules mirror the transaction detail
   skin value for value; the two pages keep separate copies on purpose. */

export const FactsCard = styled.section`
  ${TableGradientBorder}
  border-radius: 16px;
  margin-top: 24px;
  min-width: 0;
  max-width: 100%;

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
  }
`;

export const SectionBar = styled.div`
  display: flex;
  gap: 4px;
  padding: 8px 12px 0;
  border-bottom: 1px solid ${props => props.theme.black10};

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    grid-column: 1 / -1;
  }
`;

export const SectionLabel = styled.h2`
  margin: 0;
  padding: 8px 12px;
  border-bottom: 2px solid ${props => props.theme.violet};
  font-size: 1rem;
  font-weight: 600;
  color: ${props => props.theme.black};
`;

export const FactRow = styled.div<{ $start?: boolean }>`
  display: flex;
  align-items: ${props => (props.$start ? 'flex-start' : 'center')};
  gap: 16px;
  padding: 12px 20px;
  min-width: 0;

  &:not(:last-child) {
    border-bottom: 1px solid ${props => props.theme.black10};
  }

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: ${props => (props.$start ? 'start' : 'center')};
    column-gap: 16px;
    padding: 12px 0;

    > :last-child {
      min-width: 0;
      padding-right: 20px;
    }
  }
`;

/* A hash beside the shared label column keeps only a few characters on a
   phone, so these rows put the value on its own line, across the card. */
export const WideFactRow = styled(FactRow)`
  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 4px;

    > :last-child {
      padding-left: 20px;
    }
  }
`;

export const FactLabel = styled.span`
  width: 12rem;
  flex-shrink: 0;
  white-space: nowrap;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  color: ${props => props.theme.darkText};

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    width: auto;
    padding-left: 20px;
  }
`;

export const FactValueRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;

  button {
    flex-shrink: 0;
  }

  a {
    font-size: 1rem;
    font-weight: 400;
    line-height: 1.4;
  }

  ${Status} span {
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.4;
  }
`;

/* Wraps instead of overflowing: two 8rem buttons plus the label column are
   wider than a 320px card. */
export const VoteButtons = styled(FactValueRow)`
  flex-wrap: wrap;

  ${ButtonVote} {
    flex: 0 1 auto;
    width: auto;
    min-width: 8rem;
    max-width: 100%;
    align-self: center;
  }
`;

export const FactValue = styled.span`
  flex-shrink: 0;
  white-space: nowrap;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.black};
`;

export const MutedNote = styled.span`
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.4;
  white-space: nowrap;
  color: ${props => props.theme.darkText};
`;

const PARAM_TINT = (props: { theme: any }): string =>
  props.theme.dark
    ? mix(0.05, '#FFFFFF', props.theme.white)
    : mix(0.03, props.theme.black, props.theme.white);

// A row takes no box: its cells are laid out by the table's grid.
export const ParamRow = styled.div`
  display: contents;

  > span {
    padding: 8px 12px;
    overflow-wrap: break-word;
  }

  &:not(:first-child) > span {
    border-top: 1px solid ${props => props.theme.black10};
  }
`;

export const ParamTable = styled.div`
  display: grid;
  grid-template-columns:
    minmax(0, 1.6fr) minmax(max-content, 1fr)
    minmax(max-content, 1fr);
  flex: 1;
  min-width: 0;
  max-width: 40rem;
  border: 1px solid ${props => props.theme.black10};
  border-radius: 8px;
  overflow: hidden;
  font-size: 0.875rem;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.black};
`;

export const ParamHead = styled.span`
  && {
    overflow-wrap: normal;
    white-space: nowrap;
  }
  background-color: ${PARAM_TINT};
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${props => props.theme.darkText};
`;

export const DescriptionColumn = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  flex: 1;
  min-width: 0;
`;

/* pre-line keeps the author's line breaks; 20lh is the scroll cap from the
   expanded state before this page was rebuilt. */
export const DescriptionText = styled.p<{ $collapsed: boolean }>`
  margin: 0;
  max-width: 100%;
  white-space: pre-line;
  overflow-wrap: anywhere;
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.4;
  color: ${props => props.theme.black};
  max-height: ${props => (props.$collapsed ? '4lh' : '20lh')};
  overflow: ${props => (props.$collapsed ? 'hidden' : 'auto')};
`;

export const TextButton = styled.button`
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  color: ${props => props.theme.violet};

  &:focus-visible {
    outline: 2px solid ${props => props.theme.violet};
    outline-offset: 2px;
  }
`;

const FULL_WIDTH_ON_PHONE = `
  grid-column: 1 / -1;
`;

export const VoteTiles = styled(TilesGrid)`
  padding: 16px 20px;
  grid-template-columns: repeat(4, minmax(0, 1fr));

  ${Tile} {
    min-height: 4.25rem;
  }

  @media screen and (max-width: 767.98px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    ${FULL_WIDTH_ON_PHONE}
  }
`;

export const ShareValue = styled(TileValue)<{ $variant: 'success' | 'danger' }>`
  color: ${props => badgeColor(props, props.$variant)};
`;

export const BarBody = styled.div`
  position: relative;
  padding: 1.5rem 20px 20px;

  &:not(:last-child) {
    border-bottom: 1px solid ${props => props.theme.black10};
  }

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    ${FULL_WIDTH_ON_PHONE}
  }
`;

export const BarTrack = styled.div`
  position: relative;
  display: flex;
  height: 10px;
  border-radius: 5px;
  overflow: hidden;
  background-color: ${props => props.theme.black10};
`;

export const BarSegment = styled.div<{
  $variant: 'success' | 'danger';
  $width: number;
}>`
  width: ${props => props.$width}%;
  height: 100%;
  background-color: ${props => badgeColor(props, props.$variant)};
`;

export const ThresholdMarker = styled.span`
  position: absolute;
  top: 1.25rem;
  left: 50%;
  width: 2px;
  height: 18px;
  transform: translateX(-1px);
  background-color: ${props => props.theme.black};
`;

export const ThresholdLabel = styled.span`
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 0.75rem;
  color: ${props => props.theme.darkText};
`;

export const LoadFailure = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px 20px;
  font-size: 1rem;
  color: ${props => props.theme.black};

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    ${FULL_WIDTH_ON_PHONE}
  }
`;

export const VotersSection = styled.section`
  margin-top: 24px;
  min-width: 0;
`;

export const VotersHeading = styled.h2`
  margin: 0 0 12px;
  font-size: 1.25rem;
  font-weight: 600;
  color: ${props => props.theme.black};
`;

/** `nth-child` is 1-based; the column indexes are not. */
const rightAligned = RIGHT_ALIGNED_COLUMNS.map(index => index + 1);

export const VotersTableWrapper = styled.div`
  ${dataListTableSkin}
  ${compactFilterFloat}

  @media screen and (max-width: ${belowTablet}) {
    ${loadingCardShell}

    ${TableRow} {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 12px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(-n + 2) {
      min-height: 18px;
    }

    ${TableRow} ${MobileCardItem}:nth-child(2) {
      justify-self: end;
    }

    ${TableRow} ${MobileCardItem}:nth-child(n + 3) {
      margin-top: 12px;
    }

    ${loadingBar(1, '0.875rem', '70%')}
    ${loadingBar(2, '0.875rem', '3.5rem', '18px')}
    ${loadingMetaCell(3, '0.75rem', '0.875rem', '60%')}
    ${loadingMetaCell(4, '0.75rem', '0.875rem', '60%')}
    ${loadingMetaCell(5, '0.75rem', '0.875rem', '60%')}
  }

  @media screen and (min-width: ${props => props.theme.breakpoints.tablet}) {
    ${MobileCardItem} {
      height: ${DATA_LIST_ROW_HEIGHT};
      white-space: nowrap;
    }

    ${MobileCardItem} a,
    ${MobileCardItem} span {
      height: 20px;
    }

    ${MobileCardItem} a:hover,
    ${MobileCardItem} a:focus-visible {
      text-decoration: underline;
      text-underline-offset: 0.2rem;
    }

    ${TableBody} {
      table-layout: fixed;
      min-width: 0;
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

export const VoterTopRow = styled(MobileTopRow)`
  justify-content: space-between;
`;

export const VoterMetaGrid = styled.dl`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 12px 0 0;

  dt {
    font-size: 0.75rem;
    color: ${props => props.theme.darkText};
  }

  dd {
    margin: 2px 0 0;
    min-width: 0;
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
    color: ${props => props.theme.black};
  }
`;
