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
  getType: jest.fn(() => 0),
}));

jest.mock('@/services/requests/pool', () => ({
  getParsedAssetPool: jest.fn(),
}));

jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));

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

const click = { stopPropagation: () => undefined };
const ids = () => context.queue.map(item => item.elementId);
const remove = (id: number) =>
  act(() => context.removeContractQueue(id, click));

// Every setter that writes to the selected item, called in one go.
const writeToSelected = () => {
  act(() => context.setMetadata('note'));
  act(() => context.setCollection(undefined));
  act(() => context.setSelectedContractType('FreezeContract'));
  act(() => context.setCollectionAssetId(7));
  act(() => context.setSelectedRoyaltiesFees(3));
};

beforeEach(() => {
  root = createRoot(document.createElement('div'));
  act(() => {
    root.render(
      <MulticontractProvider>
        <Capture />
      </MulticontractProvider>,
    );
  });
  act(() => context.setIsMultiContract(true));
  act(() => context.addToQueue());
  act(() => context.addToQueue());
});

afterEach(() => {
  act(() => root.unmount());
});

describe('removing an item from a queue of three', () => {
  it.each([
    ['the selected first item', 0, 0, 2],
    ['the selected middle item', 1, 1, 2],
    ['the selected last item', 2, 2, 1],
    ['the first item while the middle is selected', 1, 0, 1],
    ['the middle item while the first is selected', 0, 1, 0],
    ['the last item while the first is selected', 0, 2, 0],
  ])('%s', (_label, selected, removed, expected) => {
    expect(ids()).toEqual([0, 1, 2]);
    act(() => context.editContract(selected));

    remove(removed);

    expect(ids()).not.toContain(removed);
    expect(ids()).toContain(context.selectedId);
    expect(context.selectedId).toBe(expected);
    expect(writeToSelected).not.toThrow();
    expect(context.queue[context.parsedIndex].metadata).toBe('note');
  });

  it('keeps an existing item selected down to the last one, which stays', () => {
    act(() => context.editContract(1));

    remove(context.selectedId);
    expect(ids()).toContain(context.selectedId);

    remove(context.selectedId);
    expect(ids()).toHaveLength(1);
    expect(ids()).toContain(context.selectedId);

    remove(context.selectedId);
    expect(ids()).toHaveLength(1);
    expect(ids()).toContain(context.selectedId);
    expect(writeToSelected).not.toThrow();
  });
});

describe('a setter while no item is selected', () => {
  it('writes nothing and does not throw', () => {
    act(() => context.setSelectedId(99));
    expect(context.parsedIndex).toBe(-1);

    expect(writeToSelected).not.toThrow();

    expect(context.queue.map(item => item.metadata)).toEqual(['', '', '']);
    expect(context.queue.map(item => item.contractType)).toEqual([
      'TransferContract',
      'TransferContract',
      'TransferContract',
    ]);
  });
});
