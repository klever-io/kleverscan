import { belowWidth } from '@/components/DataList/layout';
import {
  accentText,
  assetCardHeaderRules,
  AssetName,
  compactFilterRow,
  DATA_LIST_ROW_HEIGHT,
  dataListCardBand,
  dataListTableSkin,
  focusRing,
  holdFourTiles,
  IdentityCell,
  inCard,
  MobileMetaRow,
  MobileTotalRow,
  ShareTrack,
  SummaryCard,
  Tile,
  TileLabel,
  TileSub,
} from '@/components/DataList/styles';
import { MobileCapCaption, MobileCapRow } from '@/components/AssetsList/styles';
import {
  HeaderItem,
  MobileCardItem,
  MobileHeader,
  TableBody,
  TableEmptyData,
  TableRow,
} from '@/components/Table/styles';
import Link from 'next/link';
import styled, { css } from 'styled-components';
import {
  ITO_COLUMNS,
  ITO_ROW_MIN_WIDTH,
  RIGHT_ALIGNED_COLUMNS,
} from './columns';

const BELOW_ROW = belowWidth(ITO_ROW_MIN_WIDTH);

// Under this the four tiles wrap their labels unevenly; the shared grid's
// two columns keep the figures on one line each.
const TILES_ONE_ROW = 700;

// The loaded card's height per band, measured; the loading rows take the same.
const LOADING_CARD_HEIGHT = {
  phone: '145px',
  tablet: '120px',
  band: '127.25px',
};

/**
 * One shape for the summary and its loading state: the 1.5rem below the title
 * and the 66.5px tile every data-list page holds, so the card does not move
 * or change height when the figures land.
 */
export const itoSummaryShape = css`
  margin-top: 1.5rem;
  ${holdFourTiles(TILES_ONE_ROW)}

  ${Tile} {
    min-height: 66.5px;
    min-width: 0;
  }

  /* One line each: a wrapped label or sub line grows the card past its
     loading shape. */
  ${TileLabel}, ${TileSub} {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

export const ItoSummaryCard = styled(SummaryCard)`
  ${itoSummaryShape}
`;

/* -------------------------------- cells ---------------------------------- */

export const TypeText = styled.span`
  ${inCard('inline')}
  font-size: 0.875rem;
  color: ${props => props.theme.black};
  white-space: nowrap;
`;

export const PriceCell = styled.div`
  width: 100%;
  display: flex;
  justify-content: flex-end;
  align-items: baseline;
  gap: 6px;
  white-space: nowrap;
`;

export const PriceValue = styled.span`
  ${inCard('inline', 600)}
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.black};
`;

export const Muted = styled.span`
  ${inCard('inline')}
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.darkText};
  white-space: nowrap;
`;

export const ActionCell = styled.div`
  width: 100%;
  display: flex;
  justify-content: flex-end;
`;

const actionPill = css<{ $secondary?: boolean }>`
  && {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 2rem;
    min-width: 0;
    padding: 0 1rem;
    font-weight: 600;
  }
  border-radius: 1rem;
  font-family: inherit;
  font-size: 0.875rem;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  text-decoration: none;
  border: 1px solid
    ${props => (props.$secondary ? accentText(props) : props.theme.violet)};
  background: ${props =>
    props.$secondary ? 'transparent' : props.theme.violet};
  color: ${props =>
    props.$secondary ? accentText(props) : props.theme.true.white};
  transition: filter 150ms ease-out;

  &:hover {
    filter: brightness(1.12);
    text-decoration: none;
  }

  ${focusRing}

  &:focus-visible {
    border-radius: 1rem;
  }
`;

export const ActionPillButton = styled.button<{ $secondary?: boolean }>`
  ${actionPill}
`;

export const ActionPillLink = styled(Link)<{ $secondary?: boolean }>`
  ${actionPill}
`;

/* ------------------------------ load failure ------------------------------ */

export const LoadError = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 16px;
  padding: 12px 16px;
  border-radius: 8px;
  border: 1px solid ${props => props.theme.red};
  font-size: 0.875rem;
  color: ${props => props.theme.black};
`;

/* --------------------------- scoped table skin --------------------------- */

const rightAligned = RIGHT_ALIGNED_COLUMNS.map(index => index + 1);

/** A `b`, not a span: the shared cell rule pins every span to weight 400, below the pill's 700. */
export const AvailabilityLabel = styled.b`
  font-weight: inherit;
`;

export const ItoTableWrapper = styled.div<{ $failed?: boolean }>`
  ${dataListTableSkin}
  ${compactFilterRow}

  ${assetCardHeaderRules}

  ${props =>
    props.$failed &&
    css`
      ${TableEmptyData} {
        display: none;
      }
    `}

  /* On a phone card the 150px track plus its caption no longer share the
     line with the percentage, so the bar takes a line of its own. */
  @media screen and (max-width: 479.98px) {
    ${MobileTotalRow} {
      flex-wrap: wrap;
    }

    ${MobileTotalRow} > strong {
      white-space: nowrap;
    }

    ${MobileCapRow} {
      order: 1;
      flex-basis: 100%;
      flex-wrap: nowrap;
      margin-right: 0;
      margin-top: 4px;
    }

    /* At 320px the 150px track and its caption no longer fit one line; the
       track gives way, the figures stay whole. */
    ${MobileCapRow} ${ShareTrack} {
      flex: 0 1 150px;
      min-width: 40px;
    }

    ${MobileCapRow} ${MobileCapCaption} {
      white-space: nowrap;
    }
  }

  ${MobileMetaRow} {
    align-items: center;
  }

  ${dataListCardBand(BELOW_ROW)}

  /* Below the row layout only loading rows are TableRows, and the shared
     shape is 204px tall against loaded cards of 145, 120 and 127.25px per
     band (measured). Two bars per line, no headings, the loaded height. */
  @media screen and (max-width: ${BELOW_ROW}) {
    ${TableRow} {
      box-sizing: border-box;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-content: space-between;
      height: ${LOADING_CARD_HEIGHT.band};
    }

    ${TableRow} ${MobileHeader} {
      display: none;
    }

    ${TableRow} ${MobileCardItem} {
      grid-column: span 1;
    }
  }

  @media screen and (max-width: ${props => props.theme.breakpoints.mobile}) {
    ${TableRow} {
      height: ${LOADING_CARD_HEIGHT.tablet};
    }
  }

  @media screen and (max-width: 479.98px) {
    ${TableRow} {
      height: ${LOADING_CARD_HEIGHT.phone};
    }
  }

  @media screen and (min-width: ${ITO_ROW_MIN_WIDTH}px) {
    /* Fixed shares: with auto layout a loading row and a loaded row divide
       the width differently and every heading moves when the data lands. */
    ${TableBody} {
      table-layout: fixed;
      min-width: 0;
    }

    ${ITO_COLUMNS.map(
      (column, index) => `
    ${HeaderItem}:nth-child(${index + 1}),
    ${MobileCardItem}:nth-child(${index + 1}) {
      width: ${column.share}%;
    }`,
    ).join('')}

    /* The shared identity cell holds 280px, more than this column has at the
       narrow end of the row layout; the name gives way instead. */
    ${IdentityCell} {
      min-width: 0;
    }

    /* 140px leaves the hover actions their 52px beside the name at the
       narrow end of the row layout; the shared 1240px row has room for 200. */
    ${AssetName} {
      min-width: 0;
      max-width: 140px;
    }

    @media screen and (min-width: 1240px) {
      ${AssetName} {
        max-width: 200px;
      }
    }

    ${MobileCardItem} {
      height: ${DATA_LIST_ROW_HEIGHT};
    }

    ${rightAligned
      .map(
        position => `
    ${MobileCardItem}:nth-child(${position}),
    ${HeaderItem}:nth-child(${position}) {
      text-align: right;
    }`,
      )
      .join('')}

    ${MobileCardItem}:nth-child(4),
    ${HeaderItem}:nth-child(4) {
      padding-left: 32px;
    }
  }
`;

/* ------------------------------ info blocks ------------------------------ */

export const InfoSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 24px;
  margin-top: 48px;
`;

export const InfoHeading = styled.h2`
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.3;
  color: ${props => props.theme.black};
`;

export const InfoLead = styled.p`
  margin: 4px 0 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: ${props => props.theme.darkText};
`;

export const InfoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;

  @media screen and (max-width: 699.98px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const InfoCard = styled(SummaryCard)`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  margin: 0;
`;

export const InfoCardTitle = styled.h3`
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  color: ${props => props.theme.black};
`;

export const InfoText = styled.p`
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: ${props => props.theme.darkText};
  white-space: pre-line;
`;

export const InfoLink = styled.a`
  margin-top: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  color: ${accentText};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }

  ${focusRing}
`;

export const InfoBand = styled(SummaryCard)`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0;
`;

export const InfoBandText = styled.div`
  flex: 1 1 240px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

export const InfoActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

export const FaqCard = styled(SummaryCard)`
  margin: 0;
  padding-top: 0;
  padding-bottom: 0;
`;

export const FaqItem = styled.div`
  & + & {
    border-top: 1px solid ${props => props.theme.black10};
  }
`;

export const FaqQuestion = styled.h3`
  margin: 0;
  font-size: 1rem;
  font-weight: 500;
`;

export const FaqToggle = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  min-height: 3.5rem;
  padding: 8px 0;
  border: none;
  background: none;
  font: inherit;
  text-align: left;
  color: ${props => props.theme.black};
  cursor: pointer;

  svg {
    flex-shrink: 0;
    color: ${props => props.theme.darkText};
  }

  ${focusRing}
`;

export const FaqAnswer = styled.div`
  padding: 0 32px 16px 0;
`;
