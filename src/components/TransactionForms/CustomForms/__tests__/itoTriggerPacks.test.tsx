import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import ITOTrigger from '../ITOTrigger';

const mockAssets = [{ assetId: 'KLV', precision: 6 }];
const mockQueue: { elementId: number; collection: unknown }[] = [
  { elementId: 0, collection: undefined },
];

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false, queue: mockQueue }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/contracts', () => ({
  ITOTriggerTypes: [{ label: 'Set ITO Prices', value: 0 }],
}));
jest.mock('@/utils/hooks', () => {
  const actual = jest.requireActual('@/utils/hooks');
  return {
    ...actual,
    useDebounce: (value: unknown) => value,
    useFetchPartial: () => [mockAssets, jest.fn(), false, jest.fn()],
  };
});
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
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

const mockSubmit = jest.fn();

const Harness = () => {
  const methods = useForm({ mode: 'all', defaultValues: { triggerType: 0 } });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <ITOTrigger formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockReset();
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

const field = (name: string) =>
  host.querySelector(`input[name="${name}"]`) as HTMLInputElement | null;

const type = async (name: string, value: string) => {
  await act(async () => {
    const input = field(name)!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};

const amount = (pack: number) => `packInfo[0].packs[${pack}].amount`;
const price = (pack: number) => `packInfo[0].packs[${pack}].price`;

// One block in KLV, with the two packs the form starts a block with.
const openBlock = async (collection: unknown) => {
  mockQueue[0] = { elementId: 0, collection };
  act(() => {
    root.render(<Harness />);
  });
  await settle();
  const add = Array.from(host.querySelectorAll('button')).find(
    button => button.textContent === 'Add Pack Info',
  )!;
  await click(add);
  await click(host.querySelector('[data-option="KLV"]')!);
};

describe('ITO Trigger: Set ITO Prices', () => {
  it('asks an NFT collection for the amount of every pack and sends those', async () => {
    await openBlock({ precision: 0, isNFT: true });

    expect(field(amount(1))?.disabled).toBe(false);
    expect(field(amount(1))?.type).toBe('number');

    await type(amount(0), '2');
    await type(amount(1), '5');
    await type(price(0), '10');
    await type(price(1), '40');
    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      KLV: {
        packs: [
          { amount: 2, price: 10 },
          { amount: 5, price: 40 },
        ],
      },
    });
  });

  it('adds an NFT pack and leaves the typed ones as they are', async () => {
    await openBlock({ precision: 0, isNFT: true });
    await type(amount(0), '1');
    await type(price(0), '5');
    await type(amount(1), '3');
    await type(price(1), '12');

    const addPack = Array.from(host.querySelectorAll('button')).find(
      button => button.textContent === 'Add Pack',
    ) as HTMLButtonElement;
    await click(addPack);
    await type(price(2), '100');
    await submit();

    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      KLV: {
        packs: [
          { amount: 1, price: 5 },
          { amount: 3, price: 12 },
          { amount: 30, price: 100 },
        ],
      },
    });
  });

  it('refuses an NFT pack whose amount is left empty', async () => {
    await openBlock({ precision: 0, isNFT: true });

    await type(amount(1), '');
    await type(price(0), '10');
    await type(price(1), '40');
    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(host.textContent).toContain('This field is required');
  });

  it('keeps the open last range of a token: from the pack before, plus one', async () => {
    await openBlock({ precision: 2, isNFT: false });

    expect(field(amount(1))?.disabled).toBe(true);

    await type(price(0), '10');
    await type(price(1), '40');
    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      KLV: {
        packs: [
          { amount: 100, price: 10 },
          { amount: 101, price: 40 },
        ],
      },
    });
  });
});
