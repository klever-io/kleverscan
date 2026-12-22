import { act, render } from '@testing-library/react';
import React from 'react';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/detailShims').reactDomShim(),
);

import { NOW } from '../__mocks__/order';
import { useNowSeconds } from '../useNowSeconds';

const INTERVAL_MS = 30_000;

const values: number[] = [];
const Probe: React.FC = () => {
  values.push(useNowSeconds(INTERVAL_MS));
  return null;
};

beforeEach(() => {
  values.length = 0;
  jest.useFakeTimers();
  jest.setSystemTime(NOW * 1000);
});

afterEach(() => jest.useRealTimers());

describe('useNowSeconds', () => {
  it('starts at the current time in whole seconds', () => {
    jest.setSystemTime(NOW * 1000 + 999);
    render(<Probe />);
    expect(values[values.length - 1]).toBe(NOW);
  });

  it('moves to the new time once the interval has passed', () => {
    render(<Probe />);
    act(() => {
      jest.advanceTimersByTime(INTERVAL_MS);
    });
    expect(values[values.length - 1]).toBe(NOW + 30);
  });

  it('keeps the old value, without a re-render, before the interval has passed', () => {
    render(<Probe />);
    const renders = values.length;
    act(() => {
      jest.advanceTimersByTime(INTERVAL_MS - 1);
    });
    expect(values).toHaveLength(renders);
    expect(values[values.length - 1]).toBe(NOW);
  });

  it('clears its interval on unmount', () => {
    const clear = jest.spyOn(global, 'clearInterval');
    const view = render(<Probe />);
    expect(jest.getTimerCount()).toBe(1);
    view.unmount();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
    clear.mockRestore();
  });
});
