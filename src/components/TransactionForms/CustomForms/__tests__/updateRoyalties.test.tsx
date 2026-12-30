import { precisionParse } from '@/components/Contract/utils';
import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';
import AssetTrigger, { ROYALTIES_NOT_LOADED } from '../AssetTrigger';

// The real sections and the real scaling: what the node gets for an Update
// Royalties is compared with what the asset has on chain.
const mockQueue: { elementId: number; collection?: unknown }[] = [
  { elementId: 0 },
];
const mockSubmit = jest.fn();
const mockPrecisions: Record<string, number> = {
  KLV: 6,
  'TST-AAAA': 3,
  'TST-BBBB': 3,
  'NFT-AB12': 0,
};

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: mockQueue,
    metadata: '',
    setMetadata: jest.fn(),
  }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: 'klv1wallet' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(async (id: string) => mockPrecisions[id]),
}));
jest.mock('@/utils/contracts', () => ({
  assetTriggerTypes: [
    { label: 'Update Staking (13)', value: 13 },
    { label: 'Update Royalties (14)', value: 14 },
  ],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('react-toastify', () => ({
  toast: { info: jest.fn(), error: jest.fn(), success: jest.fn() },
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
// The owned asset list of the picker, as react-query counts its fetches.
const mockFetching = { count: 0 };
jest.mock('@tanstack/react-query', () => ({
  useIsFetching: (filters?: { queryKey?: unknown[] }) =>
    filters?.queryKey?.[0] === 'kAssetsList' ? mockFetching.count : 0,
}));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let methods: UseFormReturn<Record<string, unknown>>;

const Harness = ({ triggerType }: { triggerType: number }) => {
  methods = useForm({ mode: 'all', defaultValues: { triggerType } });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <AssetTrigger formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockClear();
  (toast.error as jest.Mock).mockClear();
  mockFetching.count = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = async (triggerType: number, collection: unknown) => {
  mockQueue[0] = { elementId: 0, collection };
  await act(async () => {
    root.render(<Harness triggerType={triggerType} />);
  });
};

const set = async (name: string, value: unknown) => {
  await act(async () => methods.setValue(name, value));
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
};

// What the node is sent: the form's data, scaled as the page scales it.
const sentToNode = async (assetId: string) => {
  await submit();
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  const payload = await precisionParse(
    { ...mockSubmit.mock.calls[0][0], assetId },
    'AssetTriggerContract',
  );
  return payload.royalties;
};

const field = (name: string) =>
  (host.querySelector(`[name="${name}"]`) as HTMLInputElement | null)?.value;

// A keystroke in the input itself, as the form's own change handler gets it.
const type = async (name: string, value: string) => {
  const target = host.querySelector(`[name="${name}"]`) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    setter.call(target, value);
    target.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

// As the API hands them out: smallest units, and a 0 left out.
const ON_CHAIN = {
  address:
    'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z',
  transferFixed: 1500000,
  marketPercentage: 250,
  marketFixed: 2000000,
  itoPercentage: 1000,
  itoFixed: 7,
  transferPercentage: [{}, { amount: 250000, percentage: 7 }],
  splitRoyalties: [
    {
      address: 'klv1split',
      percentTransferPercentage: 5000,
      percentMarketFixed: 2500,
      percentITOPercentage: 10000,
    },
  ],
};
// The same royalties as the node takes them.
const TO_NODE = {
  ...ON_CHAIN,
  transferPercentage: [
    { amount: 0, percentage: 0 },
    { amount: 250000, percentage: 7 },
  ],
  splitRoyalties: {
    klv1split: {
      percentTransferPercentage: 5000,
      percentTransferFixed: 0,
      percentMarketPercentage: 0,
      percentMarketFixed: 2500,
      percentITOPercentage: 10000,
      percentITOFixed: 0,
    },
  },
};

const FUNGIBLE = {
  value: 'TST-AAAA',
  label: 'TST-AAAA',
  isFungible: true,
  isNFT: false,
  precision: 3,
  royalties: ON_CHAIN,
};
const OTHER = {
  ...FUNGIBLE,
  value: 'TST-BBBB',
  label: 'TST-BBBB',
  royalties: { address: 'klv1other', itoPercentage: 300 },
};
const NFT = {
  value: 'NFT-AB12',
  label: 'NFT-AB12',
  isFungible: false,
  isNFT: true,
  precision: 0,
  // The amount of a row is in the units of the asset itself.
  royalties: {
    ...ON_CHAIN,
    transferPercentage: [{}, { amount: 250, percentage: 7 }],
  },
};
const NFT_TO_NODE = {
  ...TO_NODE,
  transferPercentage: [
    { amount: 0, percentage: 0 },
    { amount: 250, percentage: 7 },
  ],
};

describe('Asset Trigger: Update Royalties starts from the royalties of the asset', () => {
  it('shows them in the units of the inputs', async () => {
    await render(14, FUNGIBLE);

    expect(field('royalties.address')).toBe(ON_CHAIN.address);
    expect(field('royalties.transferFixed')).toBe('1.5');
    expect(field('royalties.itoPercentage')).toBe('10');
    expect(field('royalties.itoFixed')).toBe('0.000007');
    expect(field('royalties.transferPercentage[0].amount')).toBe('0');
    expect(field('royalties.transferPercentage[1].amount')).toBe('250');
    expect(field('royalties.transferPercentage[1].percentage')).toBe('0.07');
    expect(field('royalties.splitRoyalties[0].address')).toBe('klv1split');
    expect(field('royalties.splitRoyalties[0].percentTransferPercentage')).toBe(
      '50',
    );
    expect(field('royalties.splitRoyalties[0].percentITOPercentage')).toBe(
      '100',
    );
    // A token shows no market royalties.
    expect(field('royalties.marketFixed')).toBeUndefined();
  });

  it.each([
    ['a token, which hides the market royalties', FUNGIBLE, TO_NODE],
    ['an NFT, which hides the transfer percentage', NFT, NFT_TO_NODE],
  ])(
    'sends back what the asset has when nothing is changed: %s',
    async (_label, collection, expected) => {
      await render(14, collection);

      expect(await sentToNode(collection.value)).toEqual(expected);
    },
  );

  it('changes only the field that was changed', async () => {
    await render(14, FUNGIBLE);
    await set('royalties.itoPercentage', 12.5);

    expect(await sentToNode('TST-AAAA')).toEqual({
      ...TO_NODE,
      itoPercentage: 1250,
    });
  });

  it('gives a new split receiver no value for an input it does not show', async () => {
    await render(14, FUNGIBLE);
    await set('royalties.splitRoyalties', [
      {
        address: 'klv1new',
        percentTransferPercentage: 100,
        percentMarketFixed: 40,
      },
    ]);

    const royalties = await sentToNode('TST-AAAA');
    expect(royalties.splitRoyalties.klv1new.percentTransferPercentage).toBe(
      10000,
    );
    expect('percentMarketFixed' in royalties.splitRoyalties.klv1new).toBe(
      false,
    );
    // The asset's own market royalties still go out as they are.
    expect(royalties).toMatchObject({
      marketPercentage: 250,
      marketFixed: 2000000,
    });
  });

  it('takes them when the trigger type is picked after the asset', async () => {
    await render(13, FUNGIBLE);
    await set('triggerType', 14);

    expect(field('royalties.transferFixed')).toBe('1.5');
    expect(await sentToNode('TST-AAAA')).toEqual(TO_NODE);
  });

  it('takes them when the asset is picked after the trigger type, and again for another asset', async () => {
    await render(14, undefined);
    expect(field('royalties.transferFixed')).toBeUndefined();

    await render(14, FUNGIBLE);
    expect(field('royalties.transferFixed')).toBe('1.5');
    expect(field('royalties.transferPercentage[1].amount')).toBe('250');

    await render(14, OTHER);
    expect(field('royalties.address')).toBe('klv1other');
    expect(field('royalties.transferFixed')).toBe('0');
    expect(field('royalties.itoPercentage')).toBe('3');
    expect(field('royalties.transferPercentage[0].amount')).toBeUndefined();
    expect(field('royalties.splitRoyalties[0].address')).toBeUndefined();
    expect(await sentToNode('TST-BBBB')).toEqual({
      address: 'klv1other',
      transferFixed: 0,
      marketPercentage: 0,
      marketFixed: 0,
      itoPercentage: 300,
      itoFixed: 0,
      transferPercentage: [],
      splitRoyalties: {},
    });
  });
});

describe('Asset Trigger: Update Royalties without the royalties of the asset', () => {
  const UNKNOWN = { ...FUNGIBLE, royalties: undefined };

  it('shows why and sends nothing', async () => {
    await render(14, UNKNOWN);

    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      ROYALTIES_NOT_LOADED,
    );
    expect(field('royalties.transferFixed')).toBeUndefined();
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(ROYALTIES_NOT_LOADED);
  });

  it('sends nothing either when a row has an amount and the asset no precision', async () => {
    await render(14, { ...FUNGIBLE, precision: undefined });

    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(ROYALTIES_NOT_LOADED);
  });

  it('still sends another trigger type of that asset', async () => {
    await render(13, { ...UNKNOWN, staking: { interestType: 'APRI' } });
    await set('staking.minEpochsToClaim', 1);

    await submit();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('Asset Trigger: Update Royalties while the owned asset list is loading', () => {
  const LOADING =
    'The royalties of this asset are still loading. Try again in a moment.';

  it('says so and sends nothing', async () => {
    mockFetching.count = 1;
    await render(14, FUNGIBLE);

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(LOADING);
  });

  it('sends what the list brought once it has loaded', async () => {
    mockFetching.count = 1;
    await render(14, FUNGIBLE);
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    mockFetching.count = 0;
    await render(14, {
      ...FUNGIBLE,
      royalties: { ...ON_CHAIN, itoPercentage: 2000 },
    });

    expect(await sentToNode('TST-AAAA')).toEqual({
      ...TO_NODE,
      itoPercentage: 2000,
    });
  });

  it('still sends another trigger type', async () => {
    mockFetching.count = 1;
    await render(13, { ...FUNGIBLE, staking: { interestType: 'APRI' } });
    await set('staking.minEpochsToClaim', 1);

    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('Asset Trigger: Update Royalties forgets what was typed for another form', () => {
  const reloaded = {
    ...FUNGIBLE,
    royalties: { ...ON_CHAIN, itoPercentage: 2000 },
  };

  it('lets an input typed in for another asset follow a reload of this one', async () => {
    await render(14, OTHER);
    await type('royalties.itoPercentage', '3');

    await render(14, FUNGIBLE);
    expect(field('royalties.itoPercentage')).toBe('10');
    await render(14, reloaded);

    expect(field('royalties.itoPercentage')).toBe('20');
  });

  it('lets an input typed in before the trigger type changed follow a reload', async () => {
    await render(14, FUNGIBLE);
    await type('royalties.itoPercentage', '10');

    await set('triggerType', 13);
    await set('triggerType', 14);
    expect(field('royalties.itoPercentage')).toBe('10');
    await render(14, reloaded);

    expect(field('royalties.itoPercentage')).toBe('20');
  });
});
