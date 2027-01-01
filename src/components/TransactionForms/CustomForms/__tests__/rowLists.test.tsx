import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { WhitelistSection } from '../ConfigITO';
import { RoyaltiesSection } from '../CreateAsset/RoyaltiesSection';
import { SplitRoyaltiesSection } from '../CreateAsset/SplitRoyaltiesSection';
import { TransferPercentageSection } from '../CreateAsset/TransferPercentageSection';
import { URIsSection } from '../CreateAsset/URIsSection';
import Proposal from '../Proposal';

// The lists of rows a form sends as one object or one array: what a row
// shows is what is sent for it, or the row says why it is refused.
const mockParams = [
  { label: 'Fee per data byte', value: 3, currentValue: 1 },
  { label: 'KApp fee for a transfer', value: 5, currentValue: 1 },
];

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false, queue: [] }),
}));
const mockWallet = { address: '' };
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: mockWallet.address }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('@/services/requests/proposals', () => ({
  getParamsList: jest.fn(),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockParams }),
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockSubmit = jest.fn();

type Values = Record<string, unknown>;

const held: { form?: UseFormReturn<Values> } = {};

const Harness = ({
  defaults,
  children,
}: {
  defaults: Values;
  children: React.ReactNode;
}) => {
  const methods = useForm({ mode: 'all', defaultValues: defaults });
  held.form = methods;
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(data => mockSubmit(data))}>
          {children}
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

// Proposal brings its own form element and its own submit.
const ProposalHarness = ({ defaults }: { defaults: Values }) => {
  const methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Proposal formKey={0} handleFormSubmit={mockSubmit} />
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
  mockWallet.address = '';
});

// The dropdowns load through next/dynamic, one level inside another.
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const render = async (section: React.ReactNode, defaults: Values) => {
  act(() => {
    root.render(<Harness defaults={defaults}>{section}</Harness>);
  });
  await settle();
};

const renderProposal = async (defaults: Values) => {
  act(() => {
    root.render(<ProposalHarness defaults={defaults} />);
  });
  await settle();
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

const errorOf = (name: string) =>
  field(name)?.parentElement?.querySelector('[data-field-error]')
    ?.textContent ?? null;

const errors = () =>
  Array.from(host.querySelectorAll('[data-field-error]')).map(
    el => el.textContent,
  );

const button = (label: string) =>
  host.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;

const ADDRESS_A =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
const ADDRESS_B =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqfyhkm';

describe('Transfer Percentage rows', () => {
  const ROWS = [
    { amount: 1, percentage: 10 },
    { amount: 2, percentage: 20 },
    { amount: 3, percentage: 30 },
  ];
  const amount = (row: number) => `royalties.transferPercentage[${row}].amount`;

  // The third is the case that always worked: the last row.
  it.each([
    [1, [ROWS[1], ROWS[2]]],
    [2, [ROWS[0], ROWS[2]]],
    [3, [ROWS[0], ROWS[1]]],
  ])('removes row %i when its own button is used', async (row, left) => {
    await render(<TransferPercentageSection precision={2} />, {
      transferPercentage: [{}, {}, {}],
      royalties: { transferPercentage: ROWS },
    });

    await click(button(`Remove Transfer percentage ${row}`));

    expect(field(amount(0))?.value).toBe(String(left[0].amount));
    expect(field(amount(1))?.value).toBe(String(left[1].amount));
    expect(field(amount(2))).toBeNull();

    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].royalties.transferPercentage).toEqual(
      left,
    );
  });
});

// Switching on several transactions resets the mounted form to the values
// of its link, which names no row list: the rows stay on screen.
describe('Transfer Percentage rows after a reset of the form around them', () => {
  const ROWS = [
    { amount: 1, percentage: 10 },
    { amount: 2, percentage: 20 },
    { amount: 3, percentage: 30 },
  ];
  const amount = (row: number) => `royalties.transferPercentage[${row}].amount`;
  const start = async () => {
    await render(<TransferPercentageSection precision={2} />, {
      transferPercentage: [{}, {}, {}],
      royalties: { transferPercentage: ROWS },
    });
    await act(async () => {
      held.form!.reset({ name: 'from the link' });
    });
    await settle();
    expect(field(amount(2))?.value).toBe('3');
  };
  const addButton = () =>
    Array.from(host.querySelectorAll('button')).find(
      el => el.textContent?.trim() === 'Add',
    ) as HTMLButtonElement;

  it('adds a row below the rows it shows', async () => {
    await start();

    await click(addButton());

    expect(field(amount(0))?.value).toBe('1');
    expect(field(amount(1))?.value).toBe('2');
    expect(field(amount(2))?.value).toBe('3');
    expect(field(amount(3))).not.toBeNull();
  });

  it('removes the row asked for and keeps the others', async () => {
    await start();

    await click(button('Remove Transfer percentage 1'));

    expect(field(amount(0))?.value).toBe('2');
    expect(field(amount(1))?.value).toBe('3');
    expect(field(amount(2))).toBeNull();
    await submit();
    expect(mockSubmit.mock.calls[0][0].royalties.transferPercentage).toEqual([
      ROWS[1],
      ROWS[2],
    ]);
  });

  it('writes no row list when there are no rows to put it under', async () => {
    await render(<TransferPercentageSection precision={2} />, {});
    const written: string[] = [];
    const watching = held.form!.watch((_values, { name }) => {
      written.push(String(name));
    });

    await act(async () => {
      held.form!.reset({ name: 'from the link' });
    });
    await settle();
    watching.unsubscribe();

    expect(held.form!.getValues('name')).toBe('from the link');
    expect(written).not.toContain('transferPercentage');
  });
});

describe('the receiver of the royalties', () => {
  it('starts as the connected wallet for a new asset', async () => {
    mockWallet.address = ADDRESS_A;

    await render(<RoyaltiesSection isFungible />, {});

    expect(field('royalties.address')?.value).toBe(ADDRESS_A);
  });

  it('is left as it is for royalties that are those of an asset', async () => {
    mockWallet.address = ADDRESS_A;

    await render(<RoyaltiesSection isFungible fromAsset />, {
      royalties: { address: ADDRESS_B },
    });

    expect(field('royalties.address')?.value).toBe(ADDRESS_B);
  });
});

describe('Split Royalties percentages', () => {
  const percent = (key: string) => `royalties.splitRoyalties[0].${key}`;
  const one = { royalties: { splitRoyalties: [{ address: ADDRESS_A }] } };

  it.each([
    'percentMarketPercentage',
    'percentMarketFixed',
    'percentITOPercentage',
    'percentITOFixed',
  ])('refuses a comma decimal in %s and sends nothing', async key => {
    await render(<SplitRoyaltiesSection isFungible={false} />, one);

    await type(percent(key), '4,5');

    expect(errorOf(percent(key))).toBe('Only numbers allowed');

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(percent(key))).toBe('Only numbers allowed');
  });

  // The regions of what a text field can hold, not only the comma.
  it.each([
    ['abc', 'Only numbers allowed'],
    ['-1', 'Only numbers allowed'],
    ['1e2', 'Only numbers allowed'],
    ['Infinity', 'Only numbers allowed'],
    ['NaN', 'Only numbers allowed'],
    ['4.5.6', 'Only numbers allowed'],
    [' ', 'Only numbers allowed'],
    ['150', 'Maximum value is 100'],
    ['100.01', 'Maximum value is 100'],
    ['12.345', 'Maximum 2 decimals allowed'],
  ])('refuses %p in a percentage', async (typed, message) => {
    await render(<SplitRoyaltiesSection isFungible={false} />, one);

    await type(percent('percentITOFixed'), typed);
    await submit();

    expect(errorOf(percent('percentITOFixed'))).toBe(message);
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it.each(['0', '100', '12.25', '.5', '12.'])(
    'takes %p in a percentage',
    async typed => {
      await render(<SplitRoyaltiesSection isFungible={false} />, one);

      await type(percent('percentITOFixed'), typed);
      await submit();

      expect(errors()).toEqual([]);
      expect(
        mockSubmit.mock.calls[0][0].royalties.splitRoyalties[0].percentITOFixed,
      ).toBe(typed);
    },
  );

  it('sends a dot decimal as it is shown', async () => {
    await render(<SplitRoyaltiesSection isFungible={false} />, one);

    await type(percent('percentITOPercentage'), '4.5');
    expect(errorOf(percent('percentITOPercentage'))).toBeNull();
    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(
      mockSubmit.mock.calls[0][0].royalties.splitRoyalties[0]
        .percentITOPercentage,
    ).toBe('4.5');
  });

  it('leaves an empty percentage out of the way', async () => {
    await render(<SplitRoyaltiesSection isFungible={false} />, one);

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });
});

// Each list is sent as an object keyed by this field: a second row with the
// same key would replace the first.
describe.each([
  [
    'Split Royalties',
    <SplitRoyaltiesSection key="split" isFungible={false} />,
    (row: number) => `royalties.splitRoyalties[${row}].address`,
    (keys: string[]) => ({
      royalties: { splitRoyalties: keys.map(address => ({ address })) },
    }),
    (data: any) => data.royalties.splitRoyalties.map((row: any) => row.address),
    'This address is already used in another row',
  ],
  [
    'URIs',
    <URIsSection key="uris" />,
    (row: number) => `uris[${row}].label`,
    (keys: string[]) => ({
      uris: keys.map(label => ({ label, value: 'https://example.test' })),
    }),
    (data: any) => data.uris.map((row: any) => row.label),
    'This label is already used in another URI',
  ],
  [
    'Whitelist',
    <WhitelistSection key="whitelist" precision={0} />,
    (row: number) => `whitelistInfo[${row}].address`,
    (keys: string[]) => ({
      whitelistInfo: keys.map(address => ({ address, limit: 1 })),
    }),
    (data: any) => data.whitelistInfo.map((row: any) => row.address),
    'This address is already used in another row',
  ],
])('%s: one row per key', (_list, section, key, values, sentKeys, message) => {
  it('refuses two rows with the same key and sends nothing', async () => {
    await render(section, values([ADDRESS_A, ADDRESS_A]));

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(key(0))).toBe(message);
    expect(errorOf(key(1))).toBe(message);
  });

  it('marks both rows when one takes the key of the other, and clears both', async () => {
    await render(section, values([ADDRESS_A, ADDRESS_B]));
    expect(errors()).toEqual([]);

    await type(key(1), ADDRESS_A);

    expect(errorOf(key(0))).toBe(message);
    expect(errorOf(key(1))).toBe(message);

    await type(key(1), ADDRESS_B);

    expect(errors()).toEqual([]);
  });

  it('marks only the rows of three that share a key', async () => {
    await render(section, values([ADDRESS_A, ADDRESS_B, ADDRESS_A]));

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errorOf(key(0))).toBe(message);
    expect(errorOf(key(1))).toBeNull();
    expect(errorOf(key(2))).toBe(message);
  });

  it('sends rows with different keys, and a single row, as before', async () => {
    await render(section, values([ADDRESS_A, ADDRESS_B]));
    await submit();

    expect(errors()).toEqual([]);
    expect(sentKeys(mockSubmit.mock.calls[0][0])).toEqual([
      ADDRESS_A,
      ADDRESS_B,
    ]);

    mockSubmit.mockReset();
    await click(host.querySelectorAll('button[aria-label^="Remove"]')[1]);
    await submit();

    expect(errors()).toEqual([]);
    expect(sentKeys(mockSubmit.mock.calls[0][0])).toEqual([ADDRESS_A]);
  });
});

describe('Proposal parameters', () => {
  const base = { description: 'A proposal', epochsDuration: 4 };
  const NO_ROW = 'Add at least one parameter';
  const TAKEN = 'This parameter is already used in another row';

  it('refuses a proposal without a parameter row and says why', async () => {
    await renderProposal(base);

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errors()).toEqual([NO_ROW]);
  });

  it('drops the message once a row is added', async () => {
    await renderProposal(base);
    await submit();
    expect(errors()).toEqual([NO_ROW]);

    const add = Array.from(host.querySelectorAll('button')).find(
      el => el.textContent === 'Add Parameter',
    )!;
    await click(add);

    expect(errors()).not.toContain(NO_ROW);
  });

  it('sends a proposal with one parameter row', async () => {
    await renderProposal({
      ...base,
      parameters: [{ label: 3, value: '10' }],
    });

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].parameters).toEqual({ 3: '10' });
  });

  it('refuses two rows for the same parameter and sends nothing', async () => {
    await renderProposal({
      ...base,
      parameters: [
        { label: 3, value: '10' },
        { label: 3, value: '20' },
      ],
    });

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errors()).toEqual([TAKEN, TAKEN]);
  });

  it('sends two rows for different parameters', async () => {
    await renderProposal({
      ...base,
      parameters: [
        { label: 3, value: '10' },
        { label: 5, value: '20' },
      ],
    });

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit.mock.calls[0][0].parameters).toEqual({
      3: '10',
      5: '20',
    });
  });
});
