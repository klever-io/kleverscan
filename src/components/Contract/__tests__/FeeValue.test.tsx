import FeeValue from '@/components/Contract/FeeValue';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const multi = { kdaFeePoolIsFetching: false };
const fees = { paramsList: [] as unknown[] | undefined };

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => multi,
}));

jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => fees,
}));

describe('FeeValue', () => {
  let container: HTMLDivElement;
  let root: Root;

  const renderValue = (text: string) => {
    act(() => {
      root.render(<FeeValue text={text} />);
    });
  };
  const skeletons = () =>
    container.querySelectorAll('[data-testid="skeleton"]');

  beforeEach(() => {
    multi.kdaFeePoolIsFetching = false;
    fees.paramsList = [];
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows the value when the params and the pool are there', () => {
    renderValue('1 KLV');
    expect(container.textContent).toBe('1 KLV');
    expect(skeletons()).toHaveLength(0);
  });

  it('shows a skeleton while the network params are undefined', () => {
    fees.paramsList = undefined;
    renderValue('1 KLV');
    expect(skeletons()).toHaveLength(1);
    expect(container.textContent).not.toContain('1 KLV');
  });

  it('shows a skeleton while the fee pool is fetching', () => {
    multi.kdaFeePoolIsFetching = true;
    renderValue('1 KLV');
    expect(skeletons()).toHaveLength(1);
    expect(container.textContent).not.toContain('1 KLV');
  });

  it('never renders NaN even when the params are present', () => {
    renderValue('NaN KLV');
    expect(skeletons()).toHaveLength(1);
    expect(container.textContent).not.toContain('NaN');
  });
});
