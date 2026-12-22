import FormSkeletonGate, { FormSkeleton } from '..';
import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('FormSkeleton', () => {
  let container: HTMLDivElement;
  let root: Root;

  const render = (node: React.ReactNode) => {
    act(() => {
      root.render(<ThemeProvider theme={theme as any}>{node}</ThemeProvider>);
    });
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('announces one status and hides the placeholders from assistive tech', () => {
    render(<FormSkeleton />);
    const statuses = container.querySelectorAll('[role="status"]');
    expect(statuses).toHaveLength(1);
    expect(statuses[0].textContent).toBe('Loading form');
    expect(statuses[0].closest('[aria-hidden="true"]')).toBeNull();
    expect(
      container.querySelector('[aria-hidden="true"]')?.textContent,
    ).toContain('Transaction type');
  });

  it('shows the skeleton while the queue is empty', () => {
    render(<FormSkeletonGate queueLength={0} />);
    expect(container.textContent).toContain('Loading form');
  });

  it('shows nothing once the queue has an item', () => {
    render(<FormSkeletonGate queueLength={1} />);
    expect(container.textContent).toBe('');
  });
});
