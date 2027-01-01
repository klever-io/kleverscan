import { precisionParse } from '@/components/Contract/utils';
import theme from '@/styles/theme';
import { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { toast } from 'react-toastify';
import { OWNED_ASSETS_NOT_LOADED } from '../../KDASelect';
import AssetTrigger, { ROYALTIES_ROWS_CHANGED } from '../AssetTrigger';

// The real picker and the real form: the asset list reloads under an open
// Update Royalties, and what the node gets is compared with the newest list.
type Item = {
  elementId: number;
  contractType: string;
  collection?: Record<string, unknown>;
};
const mockQueue: Item[] = [
  { elementId: 0, contractType: 'AssetTriggerContract' },
];
const mockLists: { owned: unknown[]; failed?: boolean } = { owned: [] };
const mockWallet = { address: 'klv1wallet' };
const mockRender = { force: () => undefined as void };
const mockSetAssetId = jest.fn();
const mockSubmit = jest.fn();
const mockPrecisions: Record<string, number> = { KLV: 6, 'TST-AAAA': 3 };

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: mockQueue,
    parsedIndex: 0,
    selectedId: 0,
    selectedContractType: 'AssetTriggerContract',
    metadata: '',
    setMetadata: jest.fn(),
    setCollection: (collection?: Record<string, unknown>) => {
      mockQueue[0] = { ...mockQueue[0], collection };
      mockRender.force();
    },
    setCollectionAssetId: mockSetAssetId,
  }),
}));
jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    getAssets: jest.fn(),
    getKAssets: jest.fn(),
    senderAccount: 'klv1wallet',
  }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: mockWallet.address }),
}));
jest.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQuery: () => ({
    data: mockLists.owned,
    refetch: jest.fn(),
    isFetching: false,
    isError: !!mockLists.failed,
  }),
}));
jest.mock('@/components/Contract/utils', () => ({
  ...jest.requireActual('@/components/Contract/utils'),
  getAssetsList: (list: unknown[]) => list,
}));
jest.mock('@/components/Contract/Select', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Contract/styles', () => {
  const plain = ({ children }: { children?: unknown }) => children ?? null;
  return {
    AssetIDInput: plain,
    BalanceLabel: plain,
    FieldLabel: plain,
    SelectContainer: plain,
    SelectContent: plain,
  };
});
jest.mock('@/contexts/contract/styles', () => ({ ReloadWrapper: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({
    query: {},
    pathname: '/create-transaction',
    isReady: true,
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/hooks/contract', () => ({ setQuery: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(async (id: string) => mockPrecisions[id]),
}));
jest.mock('@/utils/contracts', () => ({
  assetTriggerTypes: [{ label: 'Update Royalties (14)', value: 14 }],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('react-toastify', () => ({
  toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() },
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let methods: UseFormReturn<Record<string, unknown>>;

const Harness = () => {
  const [, force] = useState(0);
  mockRender.force = () => force(count => count + 1);
  methods = useForm({
    mode: 'all',
    defaultValues: { triggerType: 14, collection: 'TST-AAAA' },
  });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <AssetTrigger formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

// As the API hands them out: smallest units, and a 0 left out.
const CACHED = {
  address:
    'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z',
  transferFixed: 1500000,
  marketPercentage: 250,
  marketFixed: 2000000,
  itoPercentage: 1000,
  itoFixed: 7000000,
  transferPercentage: [{ amount: 250000, percentage: 700 }],
  splitRoyalties: [
    {
      address: 'klv1split',
      percentTransferPercentage: 5000,
      percentITOPercentage: 10000,
    },
  ],
};

const listed = (royalties: unknown, balance = 10) => ({
  label: 'TST-AAAA',
  value: 'TST-AAAA',
  assetId: 'TST-AAAA',
  assetType: 'Fungible',
  isFungible: true,
  isNFT: false,
  precision: 3,
  balance,
  royalties,
});

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockClear();
  mockSetAssetId.mockClear();
  (toast.error as jest.Mock).mockClear();
  mockQueue[0] = { elementId: 0, contractType: 'AssetTriggerContract' };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  mockLists.failed = false;
  mockWallet.address = 'klv1wallet';
});

const open = async (royalties: unknown = CACHED) => {
  mockLists.owned = [listed(royalties)];
  await act(async () => {
    root.render(<Harness />);
  });
};

// The list as a refetch hands it over: new objects, whatever they hold.
const reload = async (royalties: unknown, balance?: number) => {
  mockLists.owned = [listed(JSON.parse(JSON.stringify(royalties)), balance)];
  await act(async () => mockRender.force());
};

const input = (name: string) =>
  host.querySelector(`[name="${name}"]`) as HTMLInputElement | null;

const field = (name: string) => input(name)?.value;

// A keystroke in the input itself, as the form's own change handler gets it.
const type = async (name: string, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    setter.call(input(name), value);
    input(name)!.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const press = async (button: Element | null | undefined) => {
  expect(button).toBeTruthy();
  await act(async () => {
    (button as HTMLButtonElement).click();
  });
};

// The Add button of the list a row input belongs to.
const addRowButton = (rowInput: string) => {
  let section = input(rowInput)?.parentElement;
  while (section) {
    const add = Array.from(section.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Add',
    );
    if (add) return add;
    section = section.parentElement;
  }
  return undefined;
};

const submitForm = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
};

// A list kept as typed against other rows of the asset is not sent: the
// owner is told, and the rows of the asset are on screen again.
const refusedForItsRows = async () => {
  await submitForm();
  expect(mockSubmit).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith(ROYALTIES_ROWS_CHANGED);
};

const sentToNode = async () => {
  await submitForm();
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  const payload = await precisionParse(
    { ...mockSubmit.mock.calls[0][0], assetId: 'TST-AAAA' },
    'AssetTriggerContract',
  );
  return payload.royalties;
};

describe('Update Royalties: the asset list reloads with other royalties', () => {
  it('sends the reloaded ITO percentage when only another input was changed', async () => {
    await open();
    expect(field('royalties.itoPercentage')).toBe('10');

    await reload({ ...CACHED, itoPercentage: 2000 });
    expect(field('royalties.itoPercentage')).toBe('20');
    await type('royalties.transferFixed', '3');

    expect(await sentToNode()).toMatchObject({
      transferFixed: 3000000,
      itoPercentage: 2000,
      itoFixed: 7000000,
    });
  });

  it('keeps what was typed in an input the reload has another value for', async () => {
    await open();
    await type('royalties.itoFixed', '3');

    await reload({ ...CACHED, itoPercentage: 2000, itoFixed: 9000000 });

    expect(field('royalties.itoFixed')).toBe('3');
    expect(field('royalties.itoPercentage')).toBe('20');
    expect(await sentToNode()).toMatchObject({
      itoFixed: 3000000,
      itoPercentage: 2000,
    });
  });

  it('changes nothing when the reload brings the same royalties', async () => {
    await open();
    await type('royalties.transferFixed', '2.5');
    const held = mockQueue[0].collection;

    await reload(CACHED);

    expect(mockQueue[0].collection).toBe(held);
    expect(field('royalties.transferFixed')).toBe('2.5');
    expect(field('royalties.itoPercentage')).toBe('10');
    expect(await sentToNode()).toMatchObject({
      transferFixed: 2500000,
      itoPercentage: 1000,
    });
  });

  it('sends a royalty without an input as the reload brought it', async () => {
    await open();
    // A token shows no market royalties.
    expect(input('royalties.marketPercentage')).toBeNull();

    await reload({ ...CACHED, marketPercentage: 400 });

    expect(await sentToNode()).toMatchObject({
      marketPercentage: 400,
      marketFixed: 2000000,
    });
  });

  it('takes the royalties only: the rest of the held asset stays', async () => {
    await open();
    const held = mockQueue[0].collection;
    mockSetAssetId.mockClear();

    const newer = { ...CACHED, itoPercentage: 2000 };
    await reload(newer, 99);

    expect(mockQueue[0].collection).toEqual({ ...held, royalties: newer });
    expect(mockQueue[0].collection?.balance).toBe(10);
    expect(mockSetAssetId).not.toHaveBeenCalled();
    expect(methods.getValues('collection')).toBe('TST-AAAA');
  });
});

describe('Update Royalties: what does not come from the asset', () => {
  it('keeps the receiver of the asset when the wallet connects again or changes', async () => {
    await open();
    expect(field('royalties.address')).toBe(CACHED.address);

    mockWallet.address = 'klv1another';
    await act(async () => mockRender.force());

    expect(field('royalties.address')).toBe(CACHED.address);
    const royalties = await sentToNode();
    expect(royalties.address).toBe(CACHED.address);
  });

  it('says it aloud when the owned assets could not be loaded again', async () => {
    await open();
    mockLists.failed = true;
    await act(async () => mockRender.force());

    await submitForm();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(OWNED_ASSETS_NOT_LOADED, {
      toastId: OWNED_ASSETS_NOT_LOADED,
    });
  });

  it('says nothing aloud when the asset field refuses for another reason', async () => {
    await open();
    await act(async () => {
      methods.setValue('collection', '');
    });

    await submitForm();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(methods.getFieldState('collection').error?.message).toBe(
      'This field is required',
    );
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('Update Royalties: the row lists under a reload', () => {
  const SPLIT = 'royalties.splitRoyalties[0]';

  it('gives an untouched cell of a row its new value and keeps an edited one', async () => {
    await open();
    await type(`${SPLIT}.percentTransferPercentage`, '40');
    await type('royalties.transferPercentage[0].amount', '300');

    await reload({
      ...CACHED,
      transferPercentage: [{ amount: 250000, percentage: 900 }],
      splitRoyalties: [
        {
          address: 'klv1split',
          percentTransferPercentage: 6000,
          percentITOPercentage: 2500,
        },
      ],
    });

    expect(field(`${SPLIT}.percentTransferPercentage`)).toBe('40');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('25');
    expect(field('royalties.transferPercentage[0].amount')).toBe('300');
    expect(field('royalties.transferPercentage[0].percentage')).toBe('9');
    const royalties = await sentToNode();
    expect(toast.error).not.toHaveBeenCalled();
    expect(royalties.transferPercentage).toEqual([
      { amount: 300000, percentage: 900 },
    ]);
    expect(royalties.splitRoyalties.klv1split).toMatchObject({
      percentTransferPercentage: 4000,
      percentITOPercentage: 2500,
    });
  });

  // Transfer rows have no address: after a removal the row at the top is
  // another one than the reload means by its first.
  it('writes no reloaded value into transfer rows once one was removed and one added', async () => {
    const twoRows = {
      ...CACHED,
      transferPercentage: [
        { amount: 100000, percentage: 500 },
        { amount: 200000, percentage: 500 },
      ],
    };
    await open(twoRows);
    await press(
      host.querySelector('[aria-label="Remove Transfer percentage 1"]'),
    );
    await press(addRowButton('royalties.transferPercentage[0].amount'));
    await type('royalties.transferPercentage[1].amount', '300');
    await type('royalties.transferPercentage[1].percentage', '7');
    expect(field('royalties.transferPercentage[0].amount')).toBe('200');
    expect(field('royalties.transferPercentage[0].percentage')).toBe('5');

    await reload({
      ...twoRows,
      transferPercentage: [
        { amount: 100000, percentage: 800 },
        { amount: 200000, percentage: 500 },
      ],
    });

    expect(field('royalties.transferPercentage[0].percentage')).toBe('5');

    await refusedForItsRows();
    const royalties = await sentToNode();
    expect(royalties.transferPercentage).toEqual([
      { amount: 100000, percentage: 800 },
      { amount: 200000, percentage: 500 },
    ]);
  });

  // Switching "Multiple transactions in one" resets the mounted form to the
  // values of its link, which holds no rows for a list nobody typed in.
  const hostReset = async () => {
    await act(async () => {
      methods.reset({ triggerType: 14, collection: 'TST-AAAA' });
    });
  };
  const TWO_ROWS = {
    ...CACHED,
    transferPercentage: [
      { amount: 100000, percentage: 500 },
      { amount: 200000, percentage: 500 },
    ],
  };

  it('still lets untouched transfer rows follow a reload after the form was reset by its host', async () => {
    await open(TWO_ROWS);
    await hostReset();
    expect(field('royalties.transferPercentage[1].amount')).toBe('200');

    await reload({
      ...TWO_ROWS,
      itoPercentage: 2000,
      transferPercentage: [
        { amount: 100000, percentage: 800 },
        { amount: 200000, percentage: 500 },
      ],
    });

    expect(field('royalties.itoPercentage')).toBe('20');
    expect(field('royalties.transferPercentage[0].percentage')).toBe('8');
    const royalties = await sentToNode();
    expect(royalties.transferPercentage).toEqual([
      { amount: 100000, percentage: 800 },
      { amount: 200000, percentage: 500 },
    ]);
  });

  it('keeps the transfer rows it shows when one is added after the form was reset by its host', async () => {
    await open(TWO_ROWS);
    await hostReset();

    await press(addRowButton('royalties.transferPercentage[0].amount'));

    expect(field('royalties.transferPercentage[0].amount')).toBe('100');
    expect(field('royalties.transferPercentage[1].amount')).toBe('200');
    expect(input('royalties.transferPercentage[2].amount')).toBeTruthy();
  });

  it('removes only the row asked for after the form was reset by its host', async () => {
    await open(TWO_ROWS);
    await hostReset();

    await press(
      host.querySelector('[aria-label="Remove Transfer percentage 1"]'),
    );

    expect(field('royalties.transferPercentage[0].amount')).toBe('200');
    expect(input('royalties.transferPercentage[1].amount')).toBeNull();
    const royalties = await sentToNode();
    expect(royalties.transferPercentage).toEqual([
      { amount: 200000, percentage: 500 },
    ]);
  });

  it('follows a second reload after a first one changed the number of rows', async () => {
    await open(TWO_ROWS);
    await reload({
      ...TWO_ROWS,
      transferPercentage: [{ amount: 100000, percentage: 500 }],
    });
    expect(input('royalties.transferPercentage[1].amount')).toBeNull();

    await reload({
      ...TWO_ROWS,
      transferPercentage: [{ amount: 100000, percentage: 800 }],
    });

    expect(field('royalties.transferPercentage[0].percentage')).toBe('8');
  });

  it('does not move a typed percentage to another receiver the reload has in its place', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '40');

    await reload({
      ...CACHED,
      splitRoyalties: [
        {
          address: 'klv1other',
          percentTransferPercentage: 5000,
          percentITOPercentage: 10000,
        },
      ],
    });

    expect(field(`${SPLIT}.address`)).toBe('klv1split');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('40');

    await refusedForItsRows();
    expect(field(`${SPLIT}.address`)).toBe('klv1other');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
    const royalties = await sentToNode();
    expect(Object.keys(royalties.splitRoyalties)).toEqual(['klv1other']);
    expect(royalties.splitRoyalties.klv1other.percentITOPercentage).toBe(10000);
  });

  it('keeps the cells of a row whose address was typed over', async () => {
    await open();
    await type(`${SPLIT}.address`, 'klv1other');

    await reload({
      ...CACHED,
      splitRoyalties: [
        {
          address: 'klv1split',
          percentTransferPercentage: 5000,
          percentITOPercentage: 2500,
        },
      ],
    });

    expect(field(`${SPLIT}.address`)).toBe('klv1other');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
  });

  it('keeps a row the user just added when the list reloads', async () => {
    await open();
    await press(addRowButton(`${SPLIT}.address`));
    expect(input('royalties.splitRoyalties[1].address')).toBeTruthy();

    await reload({ ...CACHED, itoPercentage: 2000 });

    expect(field('royalties.itoPercentage')).toBe('20');
    expect(input('royalties.splitRoyalties[1].address')).toBeTruthy();
    expect(field(`${SPLIT}.address`)).toBe('klv1split');
  });

  it('refuses once and shows the rows of the asset when a typed list no longer matches them', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '40');
    const both = [
      ...CACHED.splitRoyalties,
      {
        address: 'klv1other',
        percentTransferPercentage: 5000,
        percentITOPercentage: 0,
      },
    ];

    await reload({ ...CACHED, splitRoyalties: both });
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('40');
    expect(input('royalties.splitRoyalties[1].address')).toBeNull();

    await refusedForItsRows();
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
    expect(field('royalties.splitRoyalties[1].address')).toBe('klv1other');
    const royalties = await sentToNode();
    expect(Object.keys(royalties.splitRoyalties)).toEqual([
      'klv1split',
      'klv1other',
    ]);
  });

  it('sends a typed list as it is when the asset still has the rows it had', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '40');

    await reload({ ...CACHED, itoPercentage: 2000 });

    const royalties = await sentToNode();
    expect(toast.error).not.toHaveBeenCalled();
    expect(royalties.itoPercentage).toBe(2000);
    expect(royalties.splitRoyalties.klv1split.percentITOPercentage).toBe(4000);
  });

  it('sends rows the asset has taken over from the form without asking again', async () => {
    const second =
      'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqfyhkm';
    // The transfer percentage of the new row stays empty: a number input
    // holds NaN then, which goes out as nothing.
    const half = [{ ...CACHED.splitRoyalties[0], percentITOPercentage: 5000 }];
    await open({ ...CACHED, splitRoyalties: half });
    await press(addRowButton(`${SPLIT}.address`));
    await type('royalties.splitRoyalties[1].address', second);
    await type('royalties.splitRoyalties[1].percentITOPercentage', '50');

    await reload({
      ...CACHED,
      splitRoyalties: [
        ...half,
        { address: second, percentITOPercentage: 5000 },
      ],
    });

    const royalties = await sentToNode();
    expect(toast.error).not.toHaveBeenCalled();
    expect(Object.keys(royalties.splitRoyalties)).toEqual([
      'klv1split',
      second,
    ]);
  });

  it('keeps a typed cell when the asset got other rows and then its own again', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '40');
    await reload({
      ...CACHED,
      splitRoyalties: [
        ...CACHED.splitRoyalties,
        { address: 'klv1other', percentTransferPercentage: 5000 },
      ],
    });

    await reload(CACHED);

    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('40');
    const royalties = await sentToNode();
    expect(toast.error).not.toHaveBeenCalled();
    expect(royalties.splitRoyalties.klv1split.percentITOPercentage).toBe(4000);
  });

  // Marks name a cell by its place: after a removal the place is another row.
  it('starts over with what was typed in a list once the asset has its rows', async () => {
    const first = { address: 'klv1first', percentITOPercentage: 6000 };
    const second = { address: 'klv1second', percentITOPercentage: 4000 };
    await open({ ...CACHED, splitRoyalties: [first, second] });
    await type(`${SPLIT}.percentITOPercentage`, '55');
    await press(host.querySelector('[aria-label="Remove split royalty 1"]'));
    expect(field(`${SPLIT}.address`)).toBe('klv1second');

    await reload({ ...CACHED, splitRoyalties: [second] });
    await reload({
      ...CACHED,
      splitRoyalties: [{ ...second, percentITOPercentage: 10000 }],
    });

    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
    const royalties = await sentToNode();
    expect(royalties.splitRoyalties.klv1second.percentITOPercentage).toBe(
      10000,
    );
  });

  it('lets an empty cell of rows the asset took over follow the next reload', async () => {
    const second =
      'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqfyhkm';
    const half = [{ ...CACHED.splitRoyalties[0], percentITOPercentage: 5000 }];
    const added = { address: second, percentITOPercentage: 5000 };
    await open({ ...CACHED, splitRoyalties: half });
    await press(addRowButton(`${SPLIT}.address`));
    await type('royalties.splitRoyalties[1].address', second);
    await type('royalties.splitRoyalties[1].percentITOPercentage', '50');
    await reload({ ...CACHED, splitRoyalties: [...half, added] });

    await reload({
      ...CACHED,
      splitRoyalties: [...half, { ...added, percentITOFixed: 200 }],
    });

    expect(field('royalties.splitRoyalties[1].percentITOFixed')).toBe('2');
    const royalties = await sentToNode();
    expect(royalties.splitRoyalties[second].percentITOFixed).toBe(200);
  });

  it('keeps what was typed elsewhere when one list settles on the rows of the asset', async () => {
    // Typed to the values they were filled with: only their marks say so.
    await open(TWO_ROWS);
    await type('royalties.itoFixed', '7');
    await type(`${SPLIT}.percentITOPercentage`, '100');
    await press(
      host.querySelector('[aria-label="Remove Transfer percentage 1"]'),
    );
    const one = [TWO_ROWS.transferPercentage[1]];
    await reload({ ...TWO_ROWS, transferPercentage: one });

    await reload({
      ...TWO_ROWS,
      transferPercentage: one,
      itoFixed: 1000000,
      splitRoyalties: [
        { ...CACHED.splitRoyalties[0], percentITOPercentage: 2500 },
      ],
    });

    expect(field('royalties.itoFixed')).toBe('7');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
  });

  describe('after the rows were loaded again', () => {
    const OTHER = {
      address: 'klv1other',
      percentTransferPercentage: 5000,
      percentITOPercentage: 0,
    };

    it('lets a cell that was typed before follow the next reload', async () => {
      await open();
      await type(`${SPLIT}.percentITOPercentage`, '40');
      await reload({
        ...CACHED,
        splitRoyalties: [...CACHED.splitRoyalties, OTHER],
      });
      await refusedForItsRows();

      await reload({
        ...CACHED,
        splitRoyalties: [
          { ...CACHED.splitRoyalties[0], percentITOPercentage: 2500 },
          OTHER,
        ],
      });

      expect(field(`${SPLIT}.percentITOPercentage`)).toBe('25');
      await sentToNode();
    });

    it('takes another number of transfer rows as its own, not as rows changed by hand', async () => {
      const three = [
        ...TWO_ROWS.transferPercentage,
        { amount: 300000, percentage: 500 },
      ];
      await open(TWO_ROWS);
      await press(
        host.querySelector('[aria-label="Remove Transfer percentage 1"]'),
      );
      await reload({ ...TWO_ROWS, transferPercentage: three });
      await refusedForItsRows();
      expect(field('royalties.transferPercentage[2].amount')).toBe('300');

      await reload({
        ...TWO_ROWS,
        transferPercentage: [
          three[0],
          three[1],
          { amount: 300000, percentage: 900 },
        ],
      });

      expect(field('royalties.transferPercentage[2].percentage')).toBe('9');
      (toast.error as jest.Mock).mockClear();
      await sentToNode();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('holds nothing against another asset that is picked after', async () => {
      await open();
      await type(`${SPLIT}.percentITOPercentage`, '40');
      await reload({
        ...CACHED,
        splitRoyalties: [...CACHED.splitRoyalties, OTHER],
      });

      const second = {
        ...listed({ ...CACHED, splitRoyalties: [OTHER] }),
        label: 'TST-BBBB',
        value: 'TST-BBBB',
        assetId: 'TST-BBBB',
      };
      mockLists.owned = [...mockLists.owned, second];
      await act(async () => {
        methods.setValue('collection', 'TST-BBBB');
        mockQueue[0] = { ...mockQueue[0], collection: second };
        mockRender.force();
      });
      expect(field(`${SPLIT}.address`)).toBe('klv1other');

      await sentToNode();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('holds nothing against a form that was filled anew for another trigger type and back', async () => {
      await open();
      await type(`${SPLIT}.percentITOPercentage`, '40');
      await reload({
        ...CACHED,
        splitRoyalties: [...CACHED.splitRoyalties, OTHER],
      });

      await act(async () => {
        methods.setValue('triggerType', 6);
      });
      await act(async () => {
        methods.setValue('triggerType', 14);
      });

      expect(field('royalties.splitRoyalties[1].address')).toBe('klv1other');
      await sentToNode();
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  // Transfer rows are told apart by their amount alone.
  it('asks the owner to look again when a transfer row got another amount under a typed cell', async () => {
    const rows = (...amounts: number[]) =>
      amounts.map(amount => ({ amount: amount * 1000, percentage: 500 }));
    await open({ ...CACHED, transferPercentage: rows(100, 200) });
    await type('royalties.transferPercentage[1].percentage', '6');

    await reload({ ...CACHED, transferPercentage: rows(200, 300) });
    expect(field('royalties.transferPercentage[1].amount')).toBe('200');
    expect(field('royalties.transferPercentage[1].percentage')).toBe('6');

    await refusedForItsRows();
    const royalties = await sentToNode();
    expect(royalties.transferPercentage).toEqual(rows(200, 300));
  });

  it('sends rows the user removed one of when the asset still has the rows it had', async () => {
    await open(TWO_ROWS);
    await press(
      host.querySelector('[aria-label="Remove Transfer percentage 1"]'),
    );

    await reload({ ...TWO_ROWS, itoPercentage: 2000 });

    const royalties = await sentToNode();
    expect(toast.error).not.toHaveBeenCalled();
    expect(royalties.transferPercentage).toEqual([
      { amount: 200000, percentage: 500 },
    ]);
  });

  it('takes a list with other rows when none of its rows was touched', async () => {
    await open();
    await type('royalties.transferFixed', '3');

    await reload({
      ...CACHED,
      transferPercentage: [
        { amount: 250000, percentage: 700 },
        { amount: 900000, percentage: 100 },
      ],
      splitRoyalties: [],
    });

    expect(field('royalties.transferPercentage[1].amount')).toBe('900');
    expect(field(`${SPLIT}.address`)).toBeUndefined();
    const royalties = await sentToNode();
    expect(royalties.transferFixed).toBe(3000000);
    expect(royalties.transferPercentage).toEqual([
      { amount: 250000, percentage: 700 },
      { amount: 900000, percentage: 100 },
    ]);
    expect(royalties.splitRoyalties).toEqual({});
  });

  it('keeps a list as typed when the reload has other rows than the edited ones', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '40');

    await reload({ ...CACHED, itoPercentage: 2000, splitRoyalties: [] });

    expect(field(`${SPLIT}.address`)).toBe('klv1split');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('40');
    expect(field('royalties.itoPercentage')).toBe('20');
  });
});

describe('Update Royalties: an input changed by hand under a reload', () => {
  const SPLIT = 'royalties.splitRoyalties[0]';

  it('keeps a typed value that equals what the input was filled with', async () => {
    await open();
    await type('royalties.itoPercentage', '10');

    await reload({ ...CACHED, itoPercentage: 2000 });

    expect(field('royalties.itoPercentage')).toBe('10');
    expect(await sentToNode()).toMatchObject({ itoPercentage: 1000 });
  });

  it('keeps a typed value a reload happened to equal through the next reload', async () => {
    await open();
    await type('royalties.itoFixed', '9');

    await reload({ ...CACHED, itoFixed: 9000000 });
    await reload({ ...CACHED, itoFixed: 11000000 });

    expect(field('royalties.itoFixed')).toBe('9');
    expect(await sentToNode()).toMatchObject({ itoFixed: 9000000 });
  });

  it('lets an input that was never changed follow two reloads in a row', async () => {
    await open();
    await type('royalties.transferFixed', '3');

    await reload({ ...CACHED, itoPercentage: 2000, itoFixed: 9000000 });
    expect(field('royalties.itoPercentage')).toBe('20');
    await reload({ ...CACHED, itoPercentage: 3000, itoFixed: 11000000 });

    expect(field('royalties.itoPercentage')).toBe('30');
    expect(field('royalties.itoFixed')).toBe('11');
    expect(await sentToNode()).toMatchObject({
      transferFixed: 3000000,
      itoPercentage: 3000,
      itoFixed: 11000000,
    });
  });

  it('keeps a cell of a row typed to the value it was filled with', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '100');

    await reload({
      ...CACHED,
      splitRoyalties: [
        {
          address: 'klv1split',
          percentTransferPercentage: 6000,
          percentITOPercentage: 2500,
        },
      ],
    });

    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
    expect(field(`${SPLIT}.percentTransferPercentage`)).toBe('60');
  });

  it('keeps a list with such a cell when the reload has other rows', async () => {
    await open();
    await type(`${SPLIT}.percentITOPercentage`, '100');

    await reload({ ...CACHED, splitRoyalties: [] });

    expect(field(`${SPLIT}.address`)).toBe('klv1split');
    expect(field(`${SPLIT}.percentITOPercentage`)).toBe('100');
  });
});
