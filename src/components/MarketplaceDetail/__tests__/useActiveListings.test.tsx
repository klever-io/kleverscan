import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import React from 'react';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/detailShims').reactDomShim(),
);

const mockCall = jest.fn();
jest.mock('@/services/requests/marketplace', () => ({
  activeListingsCountCall: (...args: unknown[]) => mockCall(...args),
  activeListingsQueryKey: (id: string) => ['marketplaceActiveListings', id],
  OPEN_LISTINGS_QUERY_KEY: ['marketplaceOpenListings'],
}));

import { useActiveListings } from '../useActiveListings';

type Result = ReturnType<typeof useActiveListings>;

const renderHook = (id = 'abc', client = new QueryClient()) => {
  const result: { current: Result } = {
    current: { count: undefined, pending: true },
  };
  const Probe: React.FC = () => {
    result.current = useActiveListings(id);
    return null;
  };
  const view = render(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  return { result, unmount: view.unmount };
};

beforeEach(() => mockCall.mockReset());

afterEach(() => jest.useRealTimers());

describe('useActiveListings', () => {
  it('sends nothing and is not pending without a marketplace id', () => {
    const { result } = renderHook('');
    expect(result.current).toEqual({ count: undefined, pending: false });
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('returns the count once enabled, zero included', async () => {
    mockCall.mockResolvedValue(0);
    const { result } = renderHook();
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current.count).toBe(0);
    expect(mockCall).toHaveBeenCalledWith('abc');
  });

  it('settles to no count, not pending, when the request fails', async () => {
    mockCall.mockRejectedValue(new Error('boom'));
    const { result } = renderHook();
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current.count).toBeUndefined();
  });

  it('settles to no count when the call has no answer', async () => {
    mockCall.mockResolvedValue(undefined);
    const { result } = renderHook();
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current.count).toBeUndefined();
  });
});

describe('useActiveListings does not cache a missing answer', () => {
  const RETRY_MS = 30_000;

  it('asks again on the refetch interval, then stops once it has a count', async () => {
    jest.useFakeTimers();
    mockCall.mockResolvedValueOnce(undefined).mockResolvedValue(4);
    const { result } = renderHook();
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current.count).toBeUndefined();
    expect(mockCall).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS);
    });
    await waitFor(() => expect(result.current.count).toBe(4));
    expect(mockCall).toHaveBeenCalledTimes(2);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(RETRY_MS * 3);
    });
    expect(mockCall).toHaveBeenCalledTimes(2);
  });

  it('asks again on remount while there is no count', async () => {
    mockCall.mockResolvedValue(undefined);
    const client = new QueryClient();
    const first = renderHook('abc', client);
    await waitFor(() => expect(first.result.current.pending).toBe(false));
    first.unmount();
    renderHook('abc', client);
    await waitFor(() => expect(mockCall).toHaveBeenCalledTimes(2));
  });

  it('does not ask again on remount once it has a count, zero included', async () => {
    mockCall.mockResolvedValue(0);
    const client = new QueryClient();
    const first = renderHook('abc', client);
    await waitFor(() => expect(first.result.current.count).toBe(0));
    first.unmount();
    const second = renderHook('abc', client);
    expect(second.result.current.count).toBe(0);
    expect(mockCall).toHaveBeenCalledTimes(1);
  });
});

describe('useActiveListings answers from the shared tally', () => {
  const seed = (complete: boolean) => {
    const client = new QueryClient();
    client.setQueryData(['marketplaceOpenListings'], {
      total: 5,
      byMarketplace: { abc: 5 },
      complete,
      lowerBound: !complete,
      retryable: false,
    });
    return client;
  };

  it('uses a complete tally without a request', async () => {
    const { result } = renderHook('abc', seed(true));
    await waitFor(() => expect(result.current.count).toBe(5));
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('answers 0 for an id absent from a complete tally, without a request', async () => {
    const { result } = renderHook('other', seed(true));
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current.count).toBe(0);
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('answers 0, not a prototype member, for the id constructor', async () => {
    const { result } = renderHook('constructor', seed(true));
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current.count).toBe(0);
  });

  it('still asks when the cached tally is incomplete', async () => {
    mockCall.mockResolvedValue(7);
    const { result } = renderHook('abc', seed(false));
    await waitFor(() => expect(result.current.count).toBe(7));
    expect(mockCall).toHaveBeenCalledWith('abc');
  });

  it('still asks when there is no tally', async () => {
    mockCall.mockResolvedValue(2);
    const { result } = renderHook('abc', new QueryClient());
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(mockCall).toHaveBeenCalledTimes(1);
  });
});
