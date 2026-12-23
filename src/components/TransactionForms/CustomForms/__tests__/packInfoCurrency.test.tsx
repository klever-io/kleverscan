import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { getPrecision } from '@/utils/precisionFunctions';
import ConfigITO, { PackInfoSection } from '../ConfigITO';
import { parsePackInfo } from '../utils';

const mockAssets = [
  { assetId: 'SIX-AAAA', precision: 6 },
  { assetId: 'FOUR-BBBB', precision: 4 },
  { assetId: 'KLV', precision: 6 },
];
const mockQueue = [
  { elementId: 0, collection: { precision: 2, isNFT: false } },
];
const mockDebounce = { real: false };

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
jest.mock('@/utils/hooks', () => {
  const actual = jest.requireActual('@/utils/hooks');
  return {
    ...actual,
    useDebounce: (value: unknown, delay: number) =>
      mockDebounce.real ? actual.useDebounce(value, delay) : value,
    useFetchPartial: () => [mockAssets, jest.fn(), false, jest.fn()],
  };
});
jest.mock('../utils', () => {
  const actual = jest.requireActual('../utils');
  return { ...actual, parsePackInfo: jest.fn(actual.parsePackInfo) };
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

const mockGetPrecision = getPrecision as unknown as jest.Mock;
const mockParsePackInfo = parsePackInfo as jest.Mock;
const mockSubmit = jest.fn();

const LOADING = 'Loading this currency';
const FAILED = 'Could not load this currency';
const DUPLICATE = 'This currency is already used in another block';
const REQUIRED = 'This field is required';

const precisions: Record<string, number> = {
  KLV: 6,
  'FOUR-BBBB': 4,
  'TWO-CCCC': 2,
};

type Values = Record<string, unknown>;

const linkBlock = (currencyId: string, price: number) => ({
  currencyId,
  packType: 0,
  packs: [{ amount: 1000000, price }],
});

// The whole form, so a submit runs the real parseConfigITO or is refused.
const ItoHarness = ({ defaultValues }: { defaultValues?: Values }) => {
  const methods = useForm({ mode: 'all', defaultValues });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <ConfigITO formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

const Harness = ({ defaultValues }: { defaultValues?: Values }) => {
  const methods = useForm({ mode: 'onChange', defaultValues });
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
  mockDebounce.real = false;
  mockSubmit.mockReset();
  mockParsePackInfo.mockClear();
  mockGetPrecision.mockReset();
  mockGetPrecision.mockImplementation(async (assetId: string) => {
    if (!(assetId in precisions)) throw new Error('asset not found');
    return precisions[assetId];
  });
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

const amount = (block: number) => `packInfo[${block}].packs[0].amount`;
const currencyField = (block: number) => `packInfo[${block}].currencyId`;

const errors = () =>
  Array.from(host.querySelectorAll('[data-field-error]')).map(
    el => el.textContent,
  );

const required = { receiverAddress: 'klv1receiver', status: 1 };

const renderLink = async (packInfo: unknown[], whole = true) => {
  const Form = whole ? ItoHarness : Harness;
  act(() => {
    root.render(<Form defaultValues={{ ...required, packInfo }} />);
  });
  await settle();
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};

// Sets the "Custom value?" switch of a block's currency field to Text first.
const typeCurrency = async (block: number, value: string) => {
  const box = Array.from(host.querySelectorAll('label')).filter(label =>
    label.textContent?.includes('Pack Currency ID'),
  )[block].parentElement!;
  if (box.querySelector('[data-option="SIX-AAAA"]'))
    await click(box.querySelector('[data-option="Text"]')!);
  await type(currencyField(block), value);
  await settle();
};

const deferred = () => {
  let resolve!: (value: unknown) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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

describe('Pack Info currency that was not picked in this session', () => {
  it('shows the packs of a link block with their values and checks them', async () => {
    await renderLink([linkBlock('KLV', 0.000001)]);

    expect(mockGetPrecision).toHaveBeenCalledWith('KLV');
    expect(field(amount(0)).value).toBe('1000000');
    expect(field(price(0)).value).toBe('0.000001');
    expect(errors()).toEqual([]);

    await type(price(0), '1.1234567');
    expect(errorOf(price(0))).toBe('Maximum 6 decimals allowed');
  });

  it('refuses a link price with more decimals than its currency has', async () => {
    await renderLink([linkBlock('FOUR-BBBB', 0.00001)]);

    await submit();

    expect(errorOf(price(0))).toBe('Maximum 4 decimals allowed');
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('sends a link block once its currency is known', async () => {
    await renderLink([linkBlock('KLV', 0.000001)]);

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      KLV: { packs: [{ amount: 1000000, price: 0.000001 }] },
    });
  });

  it('shows and sends a link block with a variable pack value', async () => {
    await renderLink([
      {
        currencyId: 'KLV',
        packType: 1,
        packs: [
          { amount: 100, price: 0.5 },
          { amount: 0, price: 0.25 },
        ],
      },
    ]);

    expect(field(price(0)).value).toBe('0.5');
    expect(field('packInfo[0].packs[1].price').value).toBe('0.25');

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      KLV: {
        packs: [
          { amount: 100, price: 0.5 },
          { amount: 101, price: 0.25 },
        ],
      },
    });
  });

  it('shows both of two link blocks, each on its own currency', async () => {
    await renderLink([
      linkBlock('KLV', 0.000001),
      linkBlock('FOUR-BBBB', 0.0001),
    ]);

    expect(field(price(0)).value).toBe('0.000001');
    expect(field(price(1)).value).toBe('0.0001');

    await type(price(0), '1.12345');
    await type(price(1), '1.12345');
    expect(errorOf(price(0))).toBeNull();
    expect(errorOf(price(1))).toBe('Maximum 4 decimals allowed');
  });

  it('refuses to submit while the currency is still loading', async () => {
    const lookup = deferred();
    mockGetPrecision.mockReturnValue(lookup.promise);
    await renderLink([linkBlock('KLV', 0.000001)]);

    expect(field(price(0))).toBeNull();
    await submit();

    expect(errors()).toContain(LOADING);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();

    await act(async () => lookup.resolve(6));
    await settle();

    expect(errors()).toEqual([]);
    expect(field(price(0)).value).toBe('0.000001');
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the request fails', () => Promise.reject(new Error('down'))],
    ['the asset is unknown', () => Promise.resolve(undefined)],
    ['the precision is not a number', () => Promise.resolve('6')],
    ['the precision is NaN', () => Promise.resolve(NaN)],
    ['the precision is negative', () => Promise.resolve(-1)],
    ['the precision is fractional', () => Promise.resolve(1.5)],
    ['the precision is Infinity', () => Promise.resolve(Infinity)],
  ])('refuses to submit when %s', async (_label, answer) => {
    mockGetPrecision.mockImplementation(answer);
    await renderLink([linkBlock('KLV', 0.000001)]);

    expect(errors()).toEqual([FAILED]);
    expect(field(price(0))).toBeNull();

    await submit();

    expect(errors()).toEqual([FAILED]);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('lets a pick from the list replace a failed lookup', async () => {
    mockGetPrecision.mockRejectedValue(new Error('down'));
    await renderLink([linkBlock('KLV', 0.000001)]);
    expect(errors()).toEqual([FAILED]);

    await pick(0, 'KLV');

    expect(errors()).toEqual([]);
    expect(field(price(0)).value).toBe('0.000001');
    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it('asks again for a failed currency when the blocks change', async () => {
    mockGetPrecision.mockRejectedValueOnce(new Error('down'));
    await renderLink([linkBlock('KLV', 0.000001)]);
    expect(errors()).toEqual([FAILED]);

    await addBlock();

    expect(mockGetPrecision).toHaveBeenCalledTimes(2);
    expect(errors()).toEqual([]);
    expect(field(price(0)).value).toBe('0.000001');
  });

  it('holds back the whole form when one of two link blocks fails', async () => {
    mockGetPrecision.mockImplementation(async (assetId: string) => {
      if (assetId !== 'KLV') throw new Error('down');
      return 6;
    });
    await renderLink([
      linkBlock('KLV', 0.000001),
      linkBlock('FOUR-BBBB', 0.0001),
    ]);

    expect(field(price(0)).value).toBe('0.000001');
    expect(field(price(1))).toBeNull();

    await submit();

    expect(errors()).toEqual([FAILED]);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
  });

  it('holds back a link currency that is neither listed nor found', async () => {
    await renderLink([linkBlock('NOPE-XXXX', 0.0001)]);

    expect(errors()).toHaveLength(1);
    expect(field(price(0))).toBeNull();
    await submit();

    expect(errors()).toHaveLength(1);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('takes a typed currency that exists', async () => {
    await renderLink([]);
    await addBlock();
    await typeCurrency(0, 'two-cccc');

    expect(mockGetPrecision).toHaveBeenCalledWith('TWO-CCCC');
    expect(errors()).toEqual([]);
    await click(host.querySelector('[data-option="Fixed"]')!);
    await type(price(0), '1.123');
    expect(errorOf(price(0))).toBe('Maximum 2 decimals allowed');
    await type(price(0), '1.12');
    await type(amount(0), '5');

    await submit();

    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      'TWO-CCCC': { packs: [{ amount: 5, price: 1.12 }] },
    });
  });

  it('refuses a typed currency that does not exist', async () => {
    await renderLink([]);
    await addBlock();
    await typeCurrency(0, 'NOPE-XXXX');

    expect(errors()).toEqual([FAILED]);
    expect(field(price(0))).toBeNull();

    await submit();

    expect(errors()).toEqual([FAILED]);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('keeps a block on its typed currency when an older answer comes late', async () => {
    const slow = deferred();
    mockGetPrecision.mockImplementation((assetId: string) =>
      assetId === 'SLOW-AAAA' ? slow.promise : Promise.resolve(4),
    );
    await renderLink([], false);
    await addBlock();
    await typeCurrency(0, 'SLOW-AAAA');
    await typeCurrency(0, 'FOUR-BBBB');

    await act(async () => slow.resolve(6));
    await settle();

    await type(price(0), '1.12345');
    expect(errorOf(price(0))).toBe('Maximum 4 decimals allowed');
  });

  it('asks once for a currency, however often the form renders', async () => {
    await renderLink([linkBlock('KLV', 0.000001), linkBlock('KLV', 0.000002)]);
    await type(price(0), '1.1');
    await type(price(1), '1.2');
    await addBlock();

    expect(mockGetPrecision).toHaveBeenCalledTimes(1);
  });

  it('does not ask for a picked currency', async () => {
    await setup(1);
    await pick(0, 'SIX-AAAA');
    await type(price(0), '1.1');

    expect(mockGetPrecision).not.toHaveBeenCalled();
    expect(errors()).toEqual([]);
  });

  it('waits for the typing to stop before it asks', async () => {
    jest.useFakeTimers();
    try {
      mockDebounce.real = true;
      await renderLink([], false);
      await addBlock();
      await typeCurrency(0, 'T');
      await typeCurrency(0, 'TWO');
      await typeCurrency(0, 'TWO-CCCC');
      await act(async () => {
        jest.advanceTimersByTime(499);
      });
      expect(mockGetPrecision).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      await settle();

      expect(mockGetPrecision.mock.calls).toEqual([['TWO-CCCC']]);
      expect(field(price(0))).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Pack Info: one block per currency', () => {
  const currencyError = (block: number) =>
    Array.from(host.querySelectorAll('label'))
      .filter(label => label.textContent?.includes('Pack Currency ID'))
      [block].parentElement!.querySelector('[data-field-error]')?.textContent ??
    null;

  it('refuses two link blocks in one currency', async () => {
    await renderLink([linkBlock('KLV', 0.000001), linkBlock('KLV', 0.000002)]);

    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);

    await submit();

    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('refuses a typed currency that another block has in another case', async () => {
    await renderLink([linkBlock('KLV', 0.000001), {}]);
    await typeCurrency(1, 'klv');

    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);

    await submit();

    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);
    expect(mockParsePackInfo).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('clears both blocks when one of them changes its currency', async () => {
    await setup(2);
    await pick(0, 'SIX-AAAA');
    expect(errors()).toEqual([]);
    await pick(1, 'SIX-AAAA');
    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);

    await pick(1, 'FOUR-BBBB');

    expect(errors()).toEqual([]);
  });

  it('clears the block that is left when the other one is removed', async () => {
    await setup(2);
    await pick(0, 'SIX-AAAA');
    await pick(1, 'SIX-AAAA');
    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);

    await removeBlock('1st');

    expect(errors()).toEqual([]);
  });

  it('marks only the two blocks of three that share a currency', async () => {
    await setup(3);
    await pick(0, 'SIX-AAAA');
    await pick(1, 'FOUR-BBBB');
    await pick(2, 'SIX-AAAA');

    expect(currencyError(0)).toBe(DUPLICATE);
    expect(currencyError(1)).toBeNull();
    expect(currencyError(2)).toBe(DUPLICATE);
  });

  it('sends the blocks once the currencies differ', async () => {
    await renderLink([linkBlock('KLV', 0.000001), linkBlock('KLV', 0.0002)]);
    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);

    await pick(1, 'FOUR-BBBB');
    expect(errors()).toEqual([]);
    await submit();

    expect(mockSubmit.mock.calls[0][0].packInfo).toEqual({
      KLV: { packs: [{ amount: 1000000, price: 0.000001 }] },
      'FOUR-BBBB': { packs: [{ amount: 1000000, price: 0.0002 }] },
    });
  });

  // The order on one field: required, then this one, then the lookup.
  it('asks for a currency first when two blocks have none', async () => {
    await renderLink([{}, {}]);

    await submit();

    expect(errors()).toEqual([REQUIRED, REQUIRED]);
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('names the shared currency before a lookup that still runs', async () => {
    mockGetPrecision.mockReturnValue(deferred().promise);
    await renderLink([linkBlock('KLV', 0.000001), linkBlock('KLV', 0.000002)]);

    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);
  });

  it('names the shared currency before a lookup that failed, and that one after', async () => {
    await setup(2);
    await typeCurrency(0, 'NOPE-XXXX');
    await typeCurrency(1, 'nope-xxxx');
    expect(errors()).toEqual([DUPLICATE, DUPLICATE]);

    await removeBlock('2nd');

    expect(errors()).toEqual([FAILED]);
  });
});

describe('parsePackInfo', () => {
  it.each([
    ['in the same case', 'KLV'],
    ['in another case', 'klv'],
  ])('refuses two blocks in one currency, %s', (_label, second) => {
    const data = { packInfo: [linkBlock('KLV', 1), linkBlock(second, 2)] };
    const before = JSON.parse(JSON.stringify(data));

    expect(() => parsePackInfo(data)).toThrow(`${DUPLICATE}: KLV`);
    expect(data).toEqual(before);
  });

  it('keys blocks in different currencies as before', () => {
    const data: Values = {
      packInfo: [linkBlock('klv', 1), linkBlock('FOUR-BBBB', 2)],
    };

    parsePackInfo(data);

    expect(data.packInfo).toEqual({
      KLV: { packs: [{ amount: 1000000, price: 1 }] },
      'FOUR-BBBB': { packs: [{ amount: 1000000, price: 2 }] },
    });
  });
});
