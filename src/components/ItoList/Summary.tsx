import { NUMBER_LOCALE } from '@/components/DataList/format';
import {
  DistBar,
  DistSegment,
  LegendDot,
  LegendItem,
  LegendRow,
  Tile,
  TileLabel,
  TileSub,
  TileValue,
  TilesGrid,
} from '@/components/DataList/styles';
import { useTheme } from '@/contexts/theme';
import { itoSummaryCall } from '@/services/requests/ito/list';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'next-i18next';
import React from 'react';
import { nowInSeconds } from './cells';
import ItoSummaryLoading from './LoadingCard';
import { currencyTicker, ItoAvailability, summarizeItos } from './model';
import { ItoSummaryCard } from './styles';

export const ITO_SUMMARY_QUERY_KEY = ['itoSummary'];

const SHOWN_CURRENCIES = 2;

const ItoSummary: React.FC = () => {
  const { t } = useTranslation(['itos']);
  const { theme } = useTheme();

  const { data, isLoading } = useQuery({
    queryKey: ITO_SUMMARY_QUERY_KEY,
    queryFn: itoSummaryCall,
    staleTime: 60 * 1000,
    retry: 1,
  });

  const label = t('itos:Summary.Aria', { defaultValue: 'ITO overview' });

  if (isLoading) return <ItoSummaryLoading label={label} />;
  if (!data) return null;

  const { counts, currencies } = summarizeItos(data.active, nowInSeconds());
  const number = (value: number): string => value.toLocaleString(NUMBER_LOCALE);

  const tickers = currencies.map(currencyTicker);
  const shown = tickers.slice(0, SHOWN_CURRENCIES).join(', ');
  const hidden = tickers.length - SHOWN_CURRENCIES;
  let currencySub = t('itos:Summary.NoCurrencies', {
    defaultValue: 'no priced offering',
  });
  if (tickers.length > 0) {
    currencySub =
      hidden > 0
        ? t('itos:Summary.CurrenciesMore', {
            defaultValue: '{{shown}} +{{count}}',
            shown,
            count: hidden,
          })
        : shown;
  }

  const segments: { kind: ItoAvailability; label: string; color: string }[] = [
    {
      kind: 'public',
      label: t('itos:List.Public', { defaultValue: 'Public' }),
      color: theme.violet,
    },
    {
      kind: 'whitelist',
      label: t('itos:List.WhitelistOnly', { defaultValue: 'Whitelist only' }),
      color: theme.purple,
    },
    {
      kind: 'upcoming',
      label: t('itos:List.Upcoming', { defaultValue: 'Not open yet' }),
      color: theme.gray700,
    },
    {
      kind: 'soldOut',
      label: t('itos:List.SoldOut', { defaultValue: 'Sold out' }),
      color: theme.lightPurple,
    },
    {
      kind: 'notOnSale',
      label: t('itos:List.NotOnSale', { defaultValue: 'Not on sale' }),
      color: theme.gray800,
    },
  ];
  const visible = segments.filter(segment => counts[segment.kind] > 0);
  const counted = visible.reduce(
    (sum, segment) => sum + counts[segment.kind],
    0,
  );

  return (
    <ItoSummaryCard aria-label={label} data-testid="ito-summary">
      <TilesGrid>
        <Tile>
          <TileLabel>
            {t('itos:Summary.Active', { defaultValue: 'Active ITOs' })}
          </TileLabel>
          <TileValue data-testid="ito-summary-active">
            {number(data.activeTotal)}
          </TileValue>
          <TileSub>
            {t('itos:Summary.Ended', {
              defaultValue: '{{count}} ended',
              count: data.endedTotal,
            })}
          </TileSub>
        </Tile>
        <Tile>
          <TileLabel>
            {t('itos:Summary.Open', { defaultValue: 'Open to buy' })}
          </TileLabel>
          <TileValue>{number(counts.public + counts.whitelist)}</TileValue>
          <TileSub>
            {counts.whitelist > 0
              ? t('itos:Summary.OpenSub', {
                  defaultValue: '{{count}} whitelist only',
                  count: counts.whitelist,
                })
              : t('itos:Summary.OpenPublic', {
                  defaultValue: 'all public',
                })}
          </TileSub>
        </Tile>
        <Tile>
          <TileLabel>
            {t('itos:List.SoldOut', { defaultValue: 'Sold out' })}
          </TileLabel>
          <TileValue>{number(counts.soldOut)}</TileValue>
          <TileSub>
            {t('itos:Summary.SoldOutSub', { defaultValue: 'fully minted' })}
          </TileSub>
        </Tile>
        <Tile>
          <TileLabel>
            {t('itos:Summary.Currencies', {
              defaultValue: 'Currencies',
            })}
          </TileLabel>
          <TileValue>{number(currencies.length)}</TileValue>
          <TileSub title={tickers.join(', ')}>{currencySub}</TileSub>
        </Tile>
      </TilesGrid>
      {counted > 0 && (
        <div>
          <DistBar
            role="img"
            aria-label={visible
              .map(segment => `${segment.label} ${counts[segment.kind]}`)
              .join(', ')}
          >
            {visible.map((segment, index) => (
              <DistSegment
                key={segment.kind}
                $color={segment.color}
                $delay={index * 60}
                style={{
                  width: `${(counts[segment.kind] / counted) * 100}%`,
                }}
                title={`${segment.label} · ${number(counts[segment.kind])}`}
                aria-hidden="true"
              />
            ))}
          </DistBar>
          <LegendRow>
            {visible.map(segment => (
              <LegendItem key={segment.kind}>
                <LegendDot $color={segment.color} />
                {segment.label} <strong>{number(counts[segment.kind])}</strong>
              </LegendItem>
            ))}
          </LegendRow>
        </div>
      )}
    </ItoSummaryCard>
  );
};

export default ItoSummary;
