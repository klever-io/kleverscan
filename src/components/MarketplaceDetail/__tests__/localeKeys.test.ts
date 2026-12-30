import enMarketPlaces from '../../../../public/locales/en/marketPlaces.json';
import ptMarketPlaces from '../../../../public/locales/pt-BR/marketPlaces.json';
import { bundleFor, lookup, present, readKeys } from '@/utils/localeKeys';
import { ORDER_COLUMNS } from '../columns';

const PLURAL_KEYS = [
  'Orders.Ends.FutureMinute',
  'Orders.Ends.FutureHour',
  'Orders.Ends.FutureDay',
  'Orders.Ends.PastMinute',
  'Orders.Ends.PastHour',
  'Orders.Ends.PastDay',
];

const USED_KEYS = [
  'Detail.Title',
  'Detail.Aria',
  'Detail.Overview',
  'Detail.Name',
  'Detail.Id',
  'Detail.Owner',
  'Detail.Referral',
  'Detail.ReferralFee',
  'Detail.ActiveListings',
  'Orders.Heading',
  'Orders.Sub',
  'Orders.Empty',
  'Orders.Amount.Bid',
  'Orders.Amount.Reserve',
  'Orders.Buy',
  'Orders.Status.Open',
  'Orders.Status.Expired',
  'Orders.Status.Ended',
  'Orders.Status.Sold',
  'Orders.Status.Canceled',
  'Orders.Type.BuyItNow',
  'Orders.Type.Auction',
  'Orders.Card.Ended',
  'Orders.Common.CopySeller',
  'Orders.Common.SellerCopied',
];

describe('marketPlaces locale bundle for the detail page', () => {
  it.each(ORDER_COLUMNS)('carries the heading for the $key column', column => {
    const path = column.i18nKey.split(':')[1];
    expect(typeof lookup(enMarketPlaces, path)).toBe('string');
  });

  it.each(USED_KEYS)('carries %s', path => {
    expect(typeof lookup(enMarketPlaces, path)).toBe('string');
  });

  it.each(PLURAL_KEYS)('carries both plural forms of %s', path => {
    expect(present(enMarketPlaces, path)).toBe(true);
    expect(present(ptMarketPlaces, path)).toBe(true);
  });

  it('keeps pt-BR in step for every key the detail page uses', () => {
    const missing = [
      ...ORDER_COLUMNS.map(column => column.i18nKey.split(':')[1]),
      ...USED_KEYS,
    ].filter(path => typeof lookup(ptMarketPlaces, path) !== 'string');
    expect(missing).toEqual([]);
  });

  it('does not promise an order the API does not give', () => {
    expect(lookup(enMarketPlaces, 'Orders.Sub')).toBe(
      'Every sell order placed through this marketplace.',
    );
    expect(lookup(ptMarketPlaces, 'Orders.Sub')).toBe(
      'Todas as ordens de venda feitas neste marketplace.',
    );
  });

  it('names the amount of an auction in pt-BR', () => {
    expect(lookup(ptMarketPlaces, 'Orders.Amount.Bid')).toBe('Lance atual');
    expect(lookup(ptMarketPlaces, 'Orders.Amount.Reserve')).toBe(
      'Preço de reserva',
    );
  });

  const sources = [
    'src/components/MarketplaceDetail/BuyCell.tsx',
    'src/components/MarketplaceDetail/MobileCard.tsx',
    'src/components/MarketplaceDetail/Facts.tsx',
    'src/components/MarketplaceDetail/Orders.tsx',
    'src/components/MarketplaceDetail/columns.ts',
    'src/components/MarketplaceDetail/cells.tsx',
  ] as const;

  it.each(sources)('%s asks for keys that exist in the bundle', file => {
    const { keys, prefixes } = readKeys(file, 'marketPlaces');
    expect(keys.length + prefixes.length).toBeGreaterThan(0);

    const bundle = bundleFor('en', 'marketPlaces');
    expect(keys.filter(key => !present(bundle, key))).toEqual([]);
  });
});
