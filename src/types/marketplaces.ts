import { IPaginatedResponse, IPagination } from '.';

export interface IMarketplace {
  id: string;
  name: string;
  ownerAddress: string;
  referralAddress: string;
  referralPercentage?: number;
  assets: null | Record<string, unknown>;
}

export interface IMarketplaceResponse extends IPaginatedResponse {
  data: {
    assets: IMarketplace;
  };
  pagination: IPagination;
}

export interface IMarketplacesResponse extends IPaginatedResponse {
  data: {
    marketplaces: IMarketplace[];
  };
  pagination: IPagination;
}

export interface IMarketplaceOrder {
  orderId: string;
  marketType: 'BuyItNow' | 'Auction';
  marketplaceId: string;
  collectionId: string;
  assetId: string;
  currencyId: string;
  price: number;
  reservePrice: number;
  currentBidder: string;
  currentBid: number;
  currentBuyOrderTxHash: string;
  endTime: number;
  status: 'created' | 'fulfilled' | 'canceled';
  buyOrders: null | unknown[];
  orderTxHash: string;
  ownerAddress: string;
  timestamp?: number;
}

export type IMarketplaceOrderRow = IMarketplaceOrder & { precision?: number };

export interface IMarketplaceOrdersResponse extends IPaginatedResponse {
  data: {
    orders: IMarketplaceOrderRow[];
  };
  pagination: IPagination;
}
