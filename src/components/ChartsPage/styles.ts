import {
  focusRing,
  LegendItem,
  SummaryCard,
  Tile,
  TileSub,
} from '@/components/DataList/styles';
import { ROW_LAYOUT_MIN_WIDTH } from '@/components/DataList/layout';
import { TableGradientBorder } from '@/components/Table/styles';
import styled from 'styled-components';

export const CHART_HEIGHT = 240;
export const CHART_HEIGHT_MOBILE = 200;

export const PeriodGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    margin-top: 16px;
  }
`;

export const PeriodLabel = styled.span`
  margin-right: 4px;
  font-size: 0.875rem;
  font-weight: 600;
  color: ${props => props.theme.darkText};
`;

// Styled after the page-size pills of the list pages, as real buttons.
export const PeriodButton = styled.button<{ $active: boolean }>`
  height: 32px;
  padding: 0 16px;
  border-radius: 16px;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1rem;
  cursor: pointer;
  background-color: ${props =>
    props.$active
      ? props.theme.violet
      : props.theme.dark
        ? props.theme.blue
        : props.theme.black10};
  color: ${props =>
    props.$active
      ? props.theme.true.white
      : props.theme.dark
        ? props.theme.darkText
        : props.theme.blueGray300};
  transition: 0.2s ease;

  &:hover {
    background-color: ${props => props.theme.violet};
    color: ${props => props.theme.true.white};
  }

  ${focusRing}

  &:focus-visible {
    border-radius: 16px;
  }
`;

export const ChartsSummaryCard = styled(SummaryCard)`
  margin-top: 1.5rem;

  /* One line each, in both states: the loading card then has the height of
     the loaded one at every width. */
  ${Tile} > * {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  ${TileSub} {
    display: block;
  }
`;

export const ChartsGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;

  @media (min-width: ${ROW_LAYOUT_MIN_WIDTH}px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

export const Card = styled.section`
  ${TableGradientBorder}
  min-width: 0;
  padding: 20px;
  border-radius: 16px;
`;

export const CardTitle = styled.h2`
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.5rem;
  color: ${props => props.theme.black};
`;

export const CardRange = styled.p`
  margin-top: 2px;
  font-size: 0.75rem;
  line-height: 1.125rem;
  color: ${props => props.theme.darkText};
`;

/* Below the title at every width, and one item per line on a phone: placed
   beside the title it wrapped or not depending on the length of the totals,
   so the card changed height when the figures arrived. */
export const CardLegend = styled.div`
  display: flex;
  flex-wrap: nowrap;
  gap: 4px 16px;
  margin-top: 8px;

  ${LegendItem} {
    min-width: 0;
    line-height: 1.125rem;
    white-space: nowrap;
  }

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    flex-direction: column;
  }
`;

export const ChartArea = styled.div`
  position: relative;
  height: ${CHART_HEIGHT}px;
  margin-top: 12px;

  @media (max-width: ${props => props.theme.breakpoints.mobile}) {
    height: ${CHART_HEIGHT_MOBILE}px;
  }

  /* recharts outlines its surface on click. */
  .recharts-surface:focus,
  .recharts-wrapper:focus {
    outline: none;
  }
`;

export const ChartMessage = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  height: 100%;
  font-size: 0.875rem;
  text-align: center;
  color: ${props => props.theme.darkText};
`;

export const RetryButton = styled.button`
  height: 32px;
  padding: 0 16px;
  border-radius: 16px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  background-color: ${props => props.theme.violet};
  color: ${props => props.theme.true.white};

  ${focusRing}

  &:focus-visible {
    border-radius: 16px;
  }
`;

export const TooltipBox = styled.div`
  ${TableGradientBorder}
  padding: 10px 12px;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
  font-size: 0.75rem;
  color: ${props => props.theme.darkText};
`;

export const TooltipDate = styled.p`
  margin-bottom: 4px;
  font-weight: 600;
  color: ${props => props.theme.black};
`;

export const TooltipRow = styled.p`
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;

  strong {
    margin-left: auto;
    padding-left: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: ${props => props.theme.black};
  }
`;
