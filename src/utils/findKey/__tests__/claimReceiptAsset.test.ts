import { IClaimReceipt } from '@/types';
import { claimReceiptAsset } from '../index';

const claimReceipt = (overrides: Partial<IClaimReceipt>): IClaimReceipt => ({
  cID: 0,
  amount: 146080489,
  assetId: 'KFI',
  assetIdReceived: 'KLV',
  claimType: 0,
  claimTypeString: 'StakingClaim',
  marketplaceId: '',
  orderId: '',
  type: 17,
  typeString: 'Claim',
  ...overrides,
});

describe('claimReceiptAsset', () => {
  it('returns the received asset of an FPR staking claim, not the bucket asset', () => {
    expect(claimReceiptAsset(claimReceipt({}))).toBe('KLV');
  });

  it('returns the same asset for an APR claim', () => {
    expect(
      claimReceiptAsset(
        claimReceipt({ assetId: 'DVK-34ZH', assetIdReceived: 'DVK-34ZH' }),
      ),
    ).toBe('DVK-34ZH');
  });

  it('falls back to the claimed asset when the receipt has no received asset', () => {
    expect(
      claimReceiptAsset(
        claimReceipt({ assetIdReceived: undefined as unknown as string }),
      ),
    ).toBe('KFI');
    expect(claimReceiptAsset(claimReceipt({ assetIdReceived: '' }))).toBe(
      'KFI',
    );
  });

  it('returns an empty string without a receipt', () => {
    expect(claimReceiptAsset(undefined)).toBe('');
  });
});
