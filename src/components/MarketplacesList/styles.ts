import { belowWidth } from '@/components/DataList/layout';
import {
  accentText,
  AddressLink,
  DATA_LIST_ROW_HEIGHT,
  dataListCardBand,
  dataListTableSkin,
  focusRing,
  inCard,
  MobileMetaRow,
  MobileTopRow,
  SummaryCard,
  Tile,
  TilesGrid,
} from '@/components/DataList/styles';
import {
  HeaderItem,
  MobileCardItem,
  TableBody,
} from '@/components/Table/styles';
import Link from 'next/link';
import styled from 'styled-components';
import { RIGHT_ALIGNED_COLUMNS } from './columns';

// Measured: below 1160px the referral address and its Owner badge collide.
export const MARKETPLACES_ROW_MIN_WIDTH = 1160;
const BELOW_ROW = belowWidth(MARKETPLACES_ROW_MIN_WIDTH);

export const MarketplacesSummaryCard = styled(SummaryCard)`
  margin-top: 1.5rem;

  ${Tile} {
    min-height: 66.5px;
  }

  ${TilesGrid} {
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  }
`;

export const MarketplaceLink = styled(Link)`
  ${inCard('block')}

  && {
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 20px;
  }

  color: ${props => props.theme.black};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }

  ${focusRing}
`;

export const IdCell = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

export const AddressCellRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;

  > * {
    flex-shrink: 0;
  }
`;

export const OwnerAddressLink = styled(AddressLink)`
  ${inCard('inline-flex')}
`;

export const MobileNameLink = styled(Link)`
  ${inCard('block')}

  && {
    flex: 1 1 0;
    line-height: 1.25rem;
    overflow-wrap: anywhere;
  }

  font-size: 0.9375rem;
  font-weight: 600;
  color: ${props => props.theme.black};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }

  ${focusRing}
`;

export const CardTopRow = styled(MobileTopRow)`
  align-items: flex-start;
  min-height: 24px;
`;

export const CardIdGroup = styled.span`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 4px;
  font-family: 'Fira Mono', monospace;
  font-size: 0.75rem;
  color: ${accentText};
`;

export const CardLine = styled(MobileMetaRow)`
  align-items: center;
`;

export const CardValue = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
  min-height: 24px;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  color: ${props => props.theme.black};
`;

const rightAligned = RIGHT_ALIGNED_COLUMNS.map(index => index + 1);

export const MarketplacesTableWrapper = styled.div`
  ${dataListTableSkin}
  ${dataListCardBand(BELOW_ROW)}

  @media screen and (min-width: ${MARKETPLACES_ROW_MIN_WIDTH}px) {
    ${TableBody} {
      table-layout: fixed;
      min-width: 0;
    }

    ${HeaderItem}:nth-child(1),
    ${MobileCardItem}:nth-child(1) {
      width: 17.5%;
    }

    ${HeaderItem}:nth-child(2),
    ${MobileCardItem}:nth-child(2) {
      width: 18%;
    }

    ${HeaderItem}:nth-child(3),
    ${MobileCardItem}:nth-child(3) {
      width: 17.5%;
    }

    ${HeaderItem}:nth-child(4),
    ${MobileCardItem}:nth-child(4) {
      width: 23.5%;
    }

    ${HeaderItem}:nth-child(5),
    ${MobileCardItem}:nth-child(5) {
      width: 10.5%;
    }

    ${HeaderItem}:nth-child(6),
    ${MobileCardItem}:nth-child(6) {
      width: 13%;
    }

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

export const CardNameSlot = styled.div`
  flex: 1 1 0;
  min-width: 0;
  line-height: 1.25rem;
`;
