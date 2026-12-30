import { belowWidth } from '@/components/DataList/layout';
import {
  AddressLink,
  DATA_LIST_ROW_HEIGHT,
  compactFilterRow,
  dataListCardBand,
  dataListTableSkin,
  inCard,
  MobileMetaRow,
} from '@/components/DataList/styles';
import {
  HeaderItem,
  MobileCardItem,
  TableBody,
} from '@/components/Table/styles';
import { FactHash, FactValueRow } from '@/components/BlockDetail/styles';
import Link from 'next/link';
import styled from 'styled-components';
import { RIGHT_ALIGNED_COLUMNS } from './columns';

/** Measured at 1100px: a 16-digit price, the buy button and a 24-character
 *  NFT id share one row without overlap. Below it the list shows cards. */
export const ORDERS_ROW_MIN_WIDTH = 1100;
const BELOW_ROW = belowWidth(ORDERS_ROW_MIN_WIDTH);

const WIDTHS = [17, 10, 19, 13, 10, 15, 16];

const rightAligned = RIGHT_ALIGNED_COLUMNS.map(index => index + 1);

export const OrdersSection = styled.section`
  margin-top: 32px;
`;

export const OrdersHeading = styled.h2`
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: ${props => props.theme.black};
`;

// The basis is the narrowest the text may get beside the controls; below it
// the controls drop to their own row.
export const OrdersIntro = styled.div`
  flex: 1 1 7rem;
  min-width: 0;
`;

export const OrdersSub = styled.p`
  margin: 4px 0 0;
  font-size: 0.875rem;
  color: ${props => props.theme.darkText};
`;

export const NftLink = styled(AddressLink)`
  ${inCard('inline-flex')}

  && {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const PriceStack = styled.span`
  display: flex;
  flex-direction: column;

  // The table centres every span in a cell; doubled to win over that rule.
  && {
    align-items: flex-end;
  }
`;

export const PriceLabel = styled.span`
  font-size: 0.75rem;
  font-weight: 500;
  color: ${props => props.theme.darkText};
`;

export const BuyActionSlot = styled.div`
  display: flex;
  justify-content: flex-end;

  button {
    width: auto;
    min-width: 0;
    max-width: 100%;
    padding: 4px 14px;
    white-space: nowrap;
  }
`;

export const MobileBuySlot = styled.div`
  margin-top: 12px;

  button {
    width: 100%;
    max-width: none;
    align-self: stretch;
  }
`;

export const CardPriceRow = styled(MobileMetaRow)`
  align-items: baseline;

  strong {
    font-size: 1rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: ${props => props.theme.black};
  }
`;

export const OrdersTableWrapper = styled.div`
  ${dataListTableSkin}
  ${dataListCardBand(BELOW_ROW)}
  ${compactFilterRow}

  @media screen and (min-width: ${ORDERS_ROW_MIN_WIDTH}px) {
    ${TableBody} {
      table-layout: fixed;
      min-width: 0;
    }

    ${WIDTHS.map(
      (width, index) => `
    ${HeaderItem}:nth-child(${index + 1}),
    ${MobileCardItem}:nth-child(${index + 1}) {
      width: ${width}%;
    }`,
    ).join('')}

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

    ${rightAligned
      .map(
        position => `
    ${MobileCardItem}:nth-child(${position}),
    ${HeaderItem}:nth-child(${position}) {
      text-align: right;
    }`,
      )
      .join('')}
  }
`;

// Measured: a full address, its copy button and the Owner badge need 900px.
const ADDRESS_WRAP_BELOW = '899.98px';

export const FactAddress = styled(FactHash)`
  flex: 0 1 auto;

  @media (max-width: ${ADDRESS_WRAP_BELOW}) {
    overflow: visible;
    white-space: normal;
    overflow-wrap: anywhere;
  }
`;

export const FactLink = styled(Link)`
  color: inherit;
  font-family: inherit;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }
`;

export const FactId = styled(FactHash)`
  flex: 0 1 auto;

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    overflow: visible;
    white-space: normal;
    overflow-wrap: anywhere;
  }
`;

export const AddressValueRow = styled(FactValueRow)`
  [data-testid='owner-badge'] {
    flex-shrink: 0;
  }

  @media (max-width: ${ADDRESS_WRAP_BELOW}) {
    flex-wrap: wrap;

    ${FactAddress} {
      flex: 1 1 0;
    }

    &::after {
      content: '';
      flex-basis: 100%;
      order: 1;
    }

    [data-testid='owner-badge'] {
      order: 2;
    }
  }
`;
