import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { PackInfoSection } from '../ConfigITO';

const mockAssets = [
  { assetId: 'SIX-AAAA', precision: 6 },
  { assetId: 'FOUR-BBBB', precision: 4 },
];

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false, queue: [] }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/hooks', () => ({
  ...jest.requireActual('@/utils/hooks'),
  useDebounce: (value: unknown) => value,
  useFetchPartial: () => [mockAssets, jest.fn(), false, jest.fn()],
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: ({
    options = [],
    onChange,
  }: {
    options?: { label: string }[];
    onChange: (option: unknown) => void;
  }) =>
    options.map(option => (
      <button
        type="button"
        key={option.label}
        data-option={option.label}
        onClick={() => onChange(option)}
      />
    )),
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Harness = () => {
  const methods = useForm({ mode: 'onChange' });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form>
          <PackInfoSection collection={{ precision: 2, isNFT: false } as any} />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// The dropdowns load through next/dynamic, one level inside another.
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const click = async (el: Element) => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await settle();
};

const addBlock = async () => {
  const add = Array.from(host.querySelectorAll('button')).find(button =>
    /^Add Pack/.test(button.textContent || ''),
  ) as HTMLButtonElement;
  await click(add);
};

const pick = async (block: number, assetId: string) =>
  click(host.querySelectorAll(`[data-option="${assetId}"]`)[block]);

const removeBlock = async (order: string) => {
  const trash = Array.from(host.querySelectorAll('svg')).find(svg =>
    svg.parentElement?.textContent?.includes(`Pack Info for ${order} Currency`),
  ) as SVGElement;
  await click(trash);
};

const field = (name: string) =>
  host.querySelector(`input[name="${name}"]`) as HTMLInputElement;

const type = async (name: string, value: string) => {
  await act(async () => {
    const input = field(name);
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const errorOf = (name: string) =>
  field(name).parentElement?.querySelector('[data-field-error]')?.textContent ??
  null;

const price = (block: number) => `packInfo[${block}].packs[0].price`;

const setup = async (blocks: number) => {
  act(() => {
    root.render(<Harness />);
  });
  for (let i = 0; i < blocks; i++) await addBlock();
};

describe('Pack Info currency per block', () => {
  it.each([
    ['in block order', [0, 1]],
    ['in the opposite order', [1, 0]],
  ])(
    'checks each price against its own currency, picked %s',
    async (_label, order) => {
      await setup(2);
      const currencies = ['SIX-AAAA', 'FOUR-BBBB'];
      for (const block of order) await pick(block, currencies[block]);

      await type(price(0), '1.123456');
      await type(price(1), '1.12345');

      expect(errorOf(price(0))).toBeNull();
      expect(errorOf(price(1))).toBe('Maximum 4 decimals allowed');
    },
  );

  it('keeps the second block on its own currency after the first is removed', async () => {
    await setup(2);
    await pick(1, 'FOUR-BBBB');
    await pick(0, 'SIX-AAAA');

    await removeBlock('1st');
    expect(field(price(1))).toBeNull();

    await type(price(0), '1.12345');
    expect(errorOf(price(0))).toBe('Maximum 4 decimals allowed');
    await type(price(0), '1.1234');
    expect(errorOf(price(0))).toBeNull();
  });

  it('revalidates only the block whose currency changed', async () => {
    await setup(3);
    await pick(0, 'SIX-AAAA');
    await pick(1, 'FOUR-BBBB');
    await type(price(1), '1.12345');
    expect(errorOf(price(1))).toBe('Maximum 4 decimals allowed');

    await pick(1, 'SIX-AAAA');
    expect(errorOf(price(1))).toBeNull();
    expect(host.textContent).not.toContain('This field is required');

    await pick(1, 'FOUR-BBBB');
    expect(errorOf(price(1))).toBe('Maximum 4 decimals allowed');
  });
});
