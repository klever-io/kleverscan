import { FeesProvider, useFees } from '../fees';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockParams: { parameterLabel: string; currentValue: string }[] | undefined;

jest.mock('@/utils/contracts', () => ({
  paramContractMap: {
    TransferContract: 'KAppFeeTransfer',
    FreezeContract: 'KAppFeeFreeze',
  },
}));

jest.mock('../networkParams', () => ({
  useNetworkParams: () => ({ paramsList: mockParams }),
}));

let fees: ReturnType<typeof useFees>;
let root: Root;

const Capture: React.FC = () => {
  fees = useFees();
  return null;
};

const mount = () => {
  const container = document.createElement('div');
  root = createRoot(container);
  act(() => {
    root.render(
      <FeesProvider>
        <Capture />
      </FeesProvider>,
    );
  });
};

afterEach(() => {
  act(() => root.unmount());
});

describe('FeesProvider', () => {
  it('divides the matching KApp fee param by KLV precision', () => {
    mockParams = [
      { parameterLabel: 'KAppFeeTransfer', currentValue: '500000' },
      { parameterLabel: 'KAppFeeFreeze', currentValue: '2500000' },
    ];
    mount();
    expect(fees.getKappFee('TransferContract')).toBe(0.5);
    expect(fees.getKappFee('FreezeContract')).toBe(2.5);
  });

  it('returns NaN for an unknown contract type or a missing param', () => {
    mockParams = [{ parameterLabel: 'KAppFeeTransfer', currentValue: '1' }];
    mount();
    expect(fees.getKappFee('NopeContract')).toBeNaN();
    expect(fees.getKappFee('FreezeContract')).toBeNaN();
  });

  it('returns NaN while the params list is not loaded', () => {
    mockParams = undefined;
    mount();
    expect(fees.getKappFee('TransferContract')).toBeNaN();
    expect(fees.bandwidthFeeMultiplier).toBeNaN();
  });

  it('derives the bandwidth multiplier from FeePerDataByte', () => {
    mockParams = [{ parameterLabel: 'FeePerDataByte', currentValue: '1000' }];
    mount();
    expect(fees.bandwidthFeeMultiplier).toBe(0.001);
  });
});
