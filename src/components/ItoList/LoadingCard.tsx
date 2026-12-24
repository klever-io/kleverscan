import {
  LegendItem,
  LegendRow,
  Tile,
  TilesGrid,
} from '@/components/DataList/styles';
import Skeleton from '@/components/Skeleton';
import React from 'react';
import { ItoSummaryCard } from './styles';

/** Bar heights in rem: a px bar held the card 10px taller than loaded at 768 (measured), as the root font shrinks. */
const TILE_LINES = [
  { width: '42%', bar: '0.6875rem', margin: '0.125rem 0' },
  { width: '18%', bar: '1.09375rem', margin: '0.3125rem 0' },
  { width: '36%', bar: '0.65625rem', margin: '0.1875rem 0' },
];

const LEGEND_ITEMS = 3;

const ItoSummaryLoading: React.FC<{ label: string }> = ({ label }) => (
  <ItoSummaryCard aria-busy="true" aria-label={label}>
    <TilesGrid>
      {Array.from({ length: 4 }, (unused, tileIndex) => (
        <Tile key={tileIndex}>
          {TILE_LINES.map((line, lineIndex) => (
            <Skeleton
              key={lineIndex}
              width={line.width}
              height={line.bar}
              containerCustomStyles={{ margin: line.margin }}
            />
          ))}
        </Tile>
      ))}
    </TilesGrid>
    <div>
      <Skeleton
        width="100%"
        height={8}
        containerCustomStyles={{ marginTop: 16 }}
      />
      <LegendRow>
        {Array.from({ length: LEGEND_ITEMS }, (unused, index) => (
          // A real legend item around the bar, with a zero-width character, so
          // the line box comes from the same font metrics as the loaded one.
          <LegendItem key={index} aria-hidden="true">
            {'\u200B'}
            <Skeleton width="4.5rem" height="0.5rem" />
          </LegendItem>
        ))}
      </LegendRow>
    </div>
  </ItoSummaryCard>
);

export default ItoSummaryLoading;
