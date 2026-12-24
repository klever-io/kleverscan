import MultiContract from '..';
import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const editContract = jest.fn();
const removeContractQueue = jest.fn();
const addToQueue = jest.fn();

const multi = {
  queue: [] as any[],
  selectedId: 0,
  editContract,
  removeContractQueue,
  addToQueue,
};

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => multi,
}));

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    elementId: 10 + i,
    contractName: `Contract ${i + 1}`,
  }));

describe('MultiContract queue strip', () => {
  let container: HTMLDivElement;
  let root: Root;

  const render = () =>
    act(() => {
      root.render(
        <ThemeProvider theme={theme}>
          <MultiContract />
        </ThemeProvider>,
      );
    });
  const chips = () =>
    Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[aria-pressed]'),
    );
  const removes = () =>
    Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        'button[aria-label^="Remove transaction"]',
      ),
    );

  beforeEach(() => {
    jest.clearAllMocks();
    multi.queue = items(3);
    multi.selectedId = 11;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('renders the heading and one chip per item in queue order', () => {
    render();
    expect(container.querySelector('h2')?.textContent).toBe('Queue (3)');
    expect(chips().map(c => c.textContent)).toEqual([
      '1Contract 1',
      '2Contract 2',
      '3Contract 3',
    ]);
  });

  it('selects an item when its chip is clicked', () => {
    render();
    act(() => chips()[2].click());
    expect(editContract).toHaveBeenCalledWith(12);
  });

  it('shows no remove button for a single item and one per item for two', () => {
    multi.queue = items(1);
    render();
    expect(removes()).toHaveLength(0);
    multi.queue = items(2);
    render();
    expect(removes()).toHaveLength(2);
  });

  it('removes without selecting the chip', () => {
    render();
    act(() => removes()[0].click());
    expect(removeContractQueue).toHaveBeenCalledTimes(1);
    expect(removeContractQueue.mock.calls[0][0]).toBe(10);
    expect(editContract).not.toHaveBeenCalled();
  });

  it('marks only the selected chip as pressed', () => {
    render();
    expect(chips().map(c => c.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('adds a transaction from the add button', () => {
    render();
    const add = Array.from(container.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Add transaction'),
    );
    act(() => add!.click());
    expect(addToQueue).toHaveBeenCalledTimes(1);
  });
});
