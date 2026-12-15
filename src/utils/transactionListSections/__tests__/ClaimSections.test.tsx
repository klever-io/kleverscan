import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { IReceipt } from '@/types';
import { IParameter } from '@/types/contracts';
import { ClaimSections } from '../index';

jest.mock('@/utils/precisionFunctions', () => ({}));
jest.mock('@/components/ExplorerLink', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const claimReceipt = (
  assetId: string,
  assetIdReceived: string | undefined,
  amount: number,
  cID = 0,
) => ({
  cID,
  amount,
  assetId,
  assetIdReceived,
  claimType: 0,
  claimTypeString: 'StakingClaim',
  marketplaceId: '',
  orderId: '',
  type: 17,
  typeString: 'Claim',
});

const transferReceipt = (assetId: string, value: number) => ({
  assetId,
  assetType: 'Fungible',
  cID: 0,
  collection: assetId,
  from: 'klv1qqqqqqqqqqqqqqqpqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqllls5lrszq',
  to: 'klv1zd0pqt6atzy0qd0z7fth7tfvldnwfatt4e3ff9602e6d4yg83y5smnh4gm',
  type: 0,
  typeString: 'Transfer',
  value,
});

const renderCells = (
  id: string,
  receipts: unknown[],
  precision: number,
): string[] => {
  const cells = ClaimSections({
    par: { claimType: 'StakingClaim', id } as unknown as IParameter,
    receipts: receipts as IReceipt[],
    precision,
  });
  return cells.map(cell => {
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(cell));
    const text = container.textContent ?? '';
    act(() => root.unmount());
    return text;
  });
};

describe('ClaimSections', () => {
  it('labels an FPR staking claim with the received asset and keeps the bucket asset in its own column', () => {
    const [amount, claimType, assetColumn] = renderCells(
      'KFI',
      [
        transferReceipt('KLV', 146080489),
        claimReceipt('KFI', 'KLV', 146080489),
      ],
      6,
    );

    expect(amount).toBe('146.08 KLV');
    expect(amount).not.toContain('KFI');
    expect(claimType).toBe('StakingClaim');
    expect(assetColumn).toBe('KFI');
  });

  it('labels a multi-asset FPR claim with the first received asset and its amount', () => {
    const [amount, , assetColumn] = renderCells(
      'DXB-3SBO',
      [
        transferReceipt('DVK-34ZH', 7958399),
        claimReceipt('DXB-3SBO', 'DVK-34ZH', 7958399),
        transferReceipt('KFI', 313932),
        claimReceipt('DXB-3SBO', 'KFI', 313932),
        transferReceipt('KLV', 9161661981),
        claimReceipt('DXB-3SBO', 'KLV', 9161661981),
      ],
      6,
    );

    expect(amount).toBe('7.95 DVK-34ZH');
    expect(assetColumn).toBe('DXB-3SBO');
  });

  it('renders an APR claim as before', () => {
    const [amount, , assetColumn] = renderCells(
      'KLV',
      [claimReceipt('KLV', 'KLV', 2100388858)],
      6,
    );

    expect(amount).toBe('2.1 K KLV');
    expect(assetColumn).toBe('KLV');
  });

  it('falls back to the claimed asset when the receipt has no received asset', () => {
    const [amount] = renderCells(
      'KFI',
      [claimReceipt('KFI', undefined, 146080489)],
      6,
    );

    expect(amount).toBe('146.08 KFI');
  });

  it('leaves the amount empty without a claim receipt', () => {
    const [amount, claimType, assetColumn] = renderCells('KFI', [], 6);

    expect(amount.trim()).toBe('');
    expect(claimType).toBe('StakingClaim');
    expect(assetColumn).toBe('KFI');
  });
});
