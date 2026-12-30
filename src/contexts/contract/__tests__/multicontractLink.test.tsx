import {
  IQueue,
  MulticontractProvider,
  useMulticontract,
} from '../multicontract';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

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

let mockQuery: Record<string, string | string[] | undefined> = {};

jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/create-transaction',
    isReady: true,
    query: mockQuery,
    push: jest.fn(),
  }),
}));

const RECEIVER =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';

let queue: IQueue[] = [];
let resetForms: ReturnType<typeof useMulticontract>['resetForms'];
let root: Root;
let consoleError: jest.SpyInstance;

const Capture: React.FC = () => {
  ({ queue, resetForms } = useMulticontract());
  return null;
};

const mountWith = (contractDetails?: string | string[]): unknown => {
  mockQuery = { contract: 'TransferContract', contractDetails };
  let thrown: unknown;
  try {
    act(() => {
      root.render(
        <MulticontractProvider>
          <Capture />
        </MulticontractProvider>,
      );
    });
  } catch (error) {
    thrown = error;
  }
  return thrown;
};

const defaultsOf = (item: IQueue): unknown =>
  (item.ref.props as { defaultValues: unknown }).defaultValues;

beforeEach(() => {
  queue = [];
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  consoleError.mockRestore();
});

describe('MulticontractProvider with a contractDetails link', () => {
  it.each([
    ['malformed JSON', '{not-json'],
    ['null', 'null'],
    ['a number', '5'],
    ['an array', '[]'],
    ['a JSON string', '"x"'],
    ['a repeated param', ['{"amount":1}', '{"amount":2}']],
  ])('mounts with empty defaults for %s', (_label, contractDetails) => {
    const thrown = mountWith(contractDetails);

    expect(thrown).toBeUndefined();
    expect(queue).toHaveLength(1);
    expect(queue[0].contractType).toBe('TransferContract');
    expect(defaultsOf(queue[0])).toEqual({});
  });

  it('matches a link without contractDetails', () => {
    expect(mountWith(undefined)).toBeUndefined();

    expect(queue).toHaveLength(1);
    expect(defaultsOf(queue[0])).toEqual({});
  });

  it('restores the defaults of a valid link', () => {
    const thrown = mountWith(
      JSON.stringify({ amount: 1.5, receiver: RECEIVER }),
    );

    expect(thrown).toBeUndefined();
    expect(queue).toHaveLength(1);
    expect(defaultsOf(queue[0])).toEqual({ amount: 1.5, receiver: RECEIVER });
  });

  it('gives the values of a clicked button over a draft still in the URL', () => {
    mountWith(JSON.stringify({ amount: 99, receiver: RECEIVER }));

    act(() => resetForms({ amount: 12.5 }, 'TransferContract'));

    expect(defaultsOf(queue[0])).toEqual({ amount: 12.5 });
  });

  it('gives an opener with empty values an empty form, not the draft', () => {
    mountWith(JSON.stringify({ amount: 99 }));

    act(() => resetForms({}, 'TransferContract'));

    expect(defaultsOf(queue[0])).toEqual({});
  });
});
