import { IMarketplaceOrderRow } from '@/types/marketplaces';

export const NOW = 1_800_000_000;

export const order = (
  overrides: Partial<IMarketplaceOrderRow> = {},
): IMarketplaceOrderRow => ({
  orderId: 'order-1',
  marketType: 'BuyItNow',
  marketplaceId: 'c0ffee0000000001',
  collectionId: 'TESTCOL-ABCD',
  assetId: '7',
  currencyId: 'KLV',
  price: 12_500_000_000,
  reservePrice: 0,
  currentBidder: '',
  currentBid: 0,
  currentBuyOrderTxHash: '',
  endTime: NOW + 8 * 86400,
  status: 'created',
  buyOrders: null,
  orderTxHash: 'tx',
  ownerAddress: 'klv1seller0000',
  precision: 6,
  ...overrides,
});
