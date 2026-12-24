import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { useDialog } from '../useDialog';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Dialog: React.FC<{ open: boolean; onEscape: () => void }> = ({
  open,
  onEscape,
}) => {
  const ref = useDialog(open, onEscape);
  return (
    <>
      <button id="opener">opener</button>
      <div ref={ref} tabIndex={-1} id="dialog" />
    </>
  );
};

let host: HTMLDivElement;
let root: Root;

const draw = (open: boolean, onEscape: () => void) =>
  act(() => {
    root.render(<Dialog open={open} onEscape={onEscape} />);
  });
const press = (key: string) =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key }));
  });
const settle = () =>
  act(() => {
    jest.advanceTimersByTime(100);
  });
const byId = (id: string) => document.getElementById(id);

describe('useDialog', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    jest.useRealTimers();
  });

  it('does nothing on Escape or focus while closed', () => {
    const onEscape = jest.fn();
    draw(false, onEscape);

    settle();
    press('Escape');

    expect(byId('dialog')).not.toBeNull();
    expect(onEscape).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(byId('dialog'));
  });

  it('focuses the dialog and calls the handler only on Escape while open', () => {
    const onEscape = jest.fn();
    draw(true, onEscape);

    settle();
    expect(document.activeElement).toBe(byId('dialog'));

    press('Enter');
    expect(onEscape).not.toHaveBeenCalled();
    press('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('calls the latest handler after a rerender', () => {
    const first = jest.fn();
    const second = jest.fn();
    draw(true, first);
    draw(true, second);

    press('Escape');

    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('removes the listener on close and on unmount', () => {
    const onEscape = jest.fn();
    draw(true, onEscape);
    press('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);

    draw(false, onEscape);
    press('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);

    draw(true, onEscape);
    act(() => root.unmount());
    press('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);
    root = createRoot(host);
  });

  it('returns focus to the opener on close', () => {
    draw(false, jest.fn());
    byId('opener')?.focus();
    draw(true, jest.fn());
    settle();
    expect(document.activeElement).toBe(byId('dialog'));

    draw(false, jest.fn());
    expect(document.activeElement).toBe(byId('opener'));
  });
});
