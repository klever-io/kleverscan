import { sumAllRoyaltiesFees } from '..';

jest.mock('@/contexts/contract', () => ({ useContract: jest.fn() }));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: jest.fn(),
}));
jest.mock('@/contexts/mobile', () => ({ useMobile: jest.fn() }));

const item = (royaltiesFeeAmount?: number, collection?: any) =>
  ({ royaltiesFeeAmount, collection }) as any;

describe('sumAllRoyaltiesFees', () => {
  it('returns an empty object for an empty queue or no royalties', () => {
    expect(sumAllRoyaltiesFees([])).toEqual({});
    expect(sumAllRoyaltiesFees([item(0), item(undefined)])).toEqual({});
  });

  it('groups fungible collections by asset id with their precision', () => {
    const tkn = { value: 'TKN', precision: 2, isNFT: false };
    const out = sumAllRoyaltiesFees([item(1.5, tkn), item(2.25, tkn)]);
    expect(out).toEqual({ TKN: { totalFee: '3.75', precision: 2 } });
  });

  it('books NFT collections and items without a collection under KLV at precision 6', () => {
    const nft = { value: 'NFT', precision: 0, isNFT: true };
    const out = sumAllRoyaltiesFees([item(1, nft), item(0.5), item(0.25, nft)]);
    expect(out).toEqual({ KLV: { totalFee: '1.750000', precision: 6 } });
  });

  it('keeps precision 0 for an asset without decimals', () => {
    const whole = { value: 'WHL', precision: 0, isNFT: false };
    expect(sumAllRoyaltiesFees([item(3, whole)])).toEqual({
      WHL: { totalFee: '3', precision: 0 },
    });
  });

  it('falls back to precision 6 when the collection carries none', () => {
    const bare = { value: 'BARE', isNFT: false };
    expect(sumAllRoyaltiesFees([item(3, bare)])).toEqual({
      BARE: { totalFee: '3', precision: 6 },
    });
  });

  it('keeps separate totals per asset', () => {
    const a = { value: 'AAA', precision: 3, isNFT: false };
    const b = { value: 'BBB', precision: 1, isNFT: false };
    const out = sumAllRoyaltiesFees([item(1, a), item(2, b), item(0.5)]);
    expect(out).toEqual({
      AAA: { totalFee: '1.000', precision: 3 },
      BBB: { totalFee: '2.0', precision: 1 },
      KLV: { totalFee: '0.500000', precision: 6 },
    });
  });

  it('rounds the total with toFixed at the asset precision', () => {
    const tkn = { value: 'TKN', precision: 2, isNFT: false };
    expect(sumAllRoyaltiesFees([item(1.005, tkn)])).toEqual({
      TKN: { totalFee: '1.00', precision: 2 },
    });
  });
});
