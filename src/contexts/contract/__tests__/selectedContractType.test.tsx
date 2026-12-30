import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MulticontractProvider, useMulticontract } from '../multicontract';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/components/Contract', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/components/Contract/utils', () => ({
  getType: jest.fn((name: string) => (name === 'FreezeContract' ? 1 : 0)),
}));

jest.mock('@/services/requests/pool', () => ({
  getParsedAssetPool: jest.fn(),
}));

const mockSetQueryAndRouter = jest.fn();
jest.mock('@/utils', () => ({
  setQueryAndRouter: (...args: unknown[]) => mockSetQueryAndRouter(...args),
}));

jest.mock('@/contexts/mobile', () => ({
  useMobile: () => ({ isTablet: false }),
}));

jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 0, bandwidthFeeMultiplier: 1 }),
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isFetching: false }),
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockRouter = {
  pathname: '/create-transaction',
  isReady: true,
  query: { contract: 'TransferContract' },
  push: jest.fn(),
};

jest.mock('next/router', () => ({ useRouter: () => mockRouter }));

let context: ReturnType<typeof useMulticontract>;
let root: Root;

const Capture: React.FC = () => {
  context = useMulticontract();
  return null;
};

beforeEach(() => {
  mockSetQueryAndRouter.mockClear();
  mockRouter.pathname = '/create-transaction';
  root = createRoot(document.createElement('div'));
  act(() => {
    root.render(
      <MulticontractProvider>
        <Capture />
      </MulticontractProvider>,
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
});

const selected = () => context.queue[context.parsedIndex];

describe('the contract type of the selected item', () => {
  it('is set by a type and left as it is by none', () => {
    expect(selected().contractType).toBe('TransferContract');
    act(() => context.setSelectedContractType('FreezeContract'));
    expect(selected().contractType).toBe('FreezeContract');
    const before = context.queue;

    act(() => context.setSelectedContractType(undefined as unknown as string));

    expect(selected().contractType).toBe('FreezeContract');
    expect(context.queue).toBe(before);
  });
});

describe('choosing a contract and writing the link', () => {
  it('sets the type of the item and writes the type alone to the link', () => {
    act(() => context.setSelectedContractAndQuery('FreezeContract'));

    expect(selected().contractType).toBe('FreezeContract');
    expect(mockSetQueryAndRouter).toHaveBeenCalledTimes(1);
    expect(mockSetQueryAndRouter).toHaveBeenCalledWith(
      { contract: 'FreezeContract' },
      mockRouter,
    );
  });

  it('changes nothing on a page that has no contract picker', () => {
    mockRouter.pathname = '/blocks';

    act(() => context.setSelectedContractAndQuery('FreezeContract'));

    expect(selected().contractType).toBe('TransferContract');
    expect(mockSetQueryAndRouter).not.toHaveBeenCalled();
  });
});
