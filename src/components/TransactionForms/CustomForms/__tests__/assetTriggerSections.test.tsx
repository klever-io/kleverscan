import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, get, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import AssetTrigger from '../AssetTrigger';

// The sections of Create Asset are the real ones here: what the form drops
// on submit is compared with the inputs those sections render.
const mockQueue: { elementId: number; collection?: unknown }[] = [
  { elementId: 0 },
];
const mockSubmit = jest.fn();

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
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/contracts', () => ({
  assetTriggerTypes: [
    { label: 'Update Staking (13)', value: 13 },
    { label: 'Update Royalties (14)', value: 14 },
  ],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => false }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useIsFetching: () => 0,
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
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
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// The form empties itself on mount, so the values are filled in after it,
// one by one: an input that a value hides is gone before the next value.
const open = async (
  triggerType: number,
  collection: unknown,
  values: [string, unknown][],
) => {
  mockQueue[0] = { elementId: 0, collection };
  await act(async () => {
    root.render(<Harness triggerType={triggerType} />);
  });
  for (const [name, value] of values) {
    await act(async () => methods.setValue(name, value));
  }
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  return mockSubmit.mock.calls[0][0];
};

const shown = (name: string) => !!host.querySelector(`[name="${name}"]`);

// Update Royalties is not sent without the royalties the asset has.
const ROYALTIES = { address: 'klv1royalty', marketPercentage: 300 };
const NFT = {
  value: 'NFT-AAAA',
  label: 'NFT-AAAA',
  isNFT: true,
  precision: 0,
  royalties: ROYALTIES,
};
const SFT = {
  value: 'SFT-AAAA',
  label: 'SFT-AAAA',
  isNFT: false,
  precision: 0,
  royalties: ROYALTIES,
};
const FUNGIBLE = {
  value: 'FT-AAAA',
  label: 'FT-AAAA',
  isFungible: true,
  precision: 2,
  royalties: ROYALTIES,
};

describe('Asset Trigger: Update Royalties sends what the real section shows', () => {
  const SPLIT = 'royalties.splitRoyalties';
  // The input of a value that only some assets show, and where it is sent.
  const CONDITIONAL = [
    ['royalties.marketPercentage', 'royalties.marketPercentage'],
    ['royalties.marketFixed', 'royalties.marketFixed'],
    ['royalties.transferPercentage[0].amount', 'royalties.transferPercentage'],
    [
      'royalties.transferPercentage[0].percentage',
      'royalties.transferPercentage',
    ],
    [
      `${SPLIT}[0].percentTransferPercentage`,
      `${SPLIT}.klv1split.percentTransferPercentage`,
    ],
    [
      `${SPLIT}[0].percentTransferFixed`,
      `${SPLIT}.klv1split.percentTransferFixed`,
    ],
    [
      `${SPLIT}[0].percentMarketPercentage`,
      `${SPLIT}.klv1split.percentMarketPercentage`,
    ],
    [`${SPLIT}[0].percentMarketFixed`, `${SPLIT}.klv1split.percentMarketFixed`],
  ];

  const values: [string, unknown][] = [
    ['transferPercentage', [{}]],
    ['royalties.transferPercentage', [{ amount: 100, percentage: 50 }]],
    [
      SPLIT,
      [
        {
          address: 'klv1split',
          percentTransferPercentage: 10,
          percentTransferFixed: 20,
          percentMarketPercentage: 30,
          percentMarketFixed: 40,
          percentITOFixed: 50,
        },
      ],
    ],
    ['royalties.address', 'klv1royalty'],
    ['royalties.transferFixed', 1],
    ['royalties.marketPercentage', 5],
    ['royalties.marketFixed', 2],
  ];

  // Without an input a value is not the typed one: it goes out as the asset
  // has it (the market royalties here), or not at all when it has none.
  const TYPED = { marketPercentage: 5, marketFixed: 2 };
  const ON_CHAIN = { marketPercentage: 3, marketFixed: 0 };
  const MARKET = ['royalties.marketPercentage', 'royalties.marketFixed'];

  it.each([
    ['an NFT', NFT, 5, TYPED],
    ['an SFT', SFT, 5, TYPED],
    ['a fungible asset', FUNGIBLE, 3, ON_CHAIN],
  ])('for %s', async (_label, collection, shownCount, market) => {
    await open(14, collection, values);
    const inputs = CONDITIONAL.map(([input]) => [input, shown(input)]);
    const sent = await submit();

    expect(
      CONDITIONAL.map(([input, path]) => [
        input,
        get(sent, path) !== undefined && !MARKET.includes(path),
      ]),
    ).toEqual(
      inputs.map(([input, isShown]) => [
        input,
        isShown && !MARKET.includes(input as string),
      ]),
    );
    expect(inputs.filter(([, isShown]) => isShown)).toHaveLength(shownCount);
    expect(sent.royalties).toMatchObject({
      address: 'klv1royalty',
      transferFixed: 1,
      ...market,
    });
  });
});

describe('Asset Trigger: Update Staking sends the APR the real section shows', () => {
  it.each([
    ['an asset that pays APR', 'APRI', [], true],
    ['an asset that pays FPR', 'FPRI', [], false],
    [
      'a form that is set to FPR',
      'APRI',
      [['staking.interestType', 1]] as [string, unknown][],
      false,
    ],
  ])('for %s', async (_label, interestType, extra, isShown) => {
    await open(13, { ...FUNGIBLE, staking: { interestType } }, [
      ...extra,
      ['staking.apr', 5],
      ['staking.minEpochsToClaim', 1],
    ]);

    expect(shown('staking.apr')).toBe(isShown);
    const sent = await submit();
    expect('apr' in sent.staking).toBe(isShown);
    expect(sent.staking).toMatchObject({ minEpochsToClaim: 1 });
  });
});

describe('Asset Trigger: Update Staking sends the interest type of the asset', () => {
  const staked = (interestType: string) => ({
    ...FUNGIBLE,
    staking: { interestType },
  });

  it.each([
    ['an asset that pays FPR', 'FPRI', 1],
    ['an asset that pays APR', 'APRI', 0],
  ])(
    'when the trigger type is picked after %s',
    async (_label, interestType, sentType) => {
      await open(14, staked(interestType), []);
      await act(async () => methods.setValue('triggerType', 13));
      await act(async () => methods.setValue('staking.minEpochsToClaim', 1));

      const sent = await submit();
      expect(sent.staking).toMatchObject({
        interestType: sentType,
        minEpochsToClaim: 1,
      });
    },
  );

  it('when the form opens on an asset that pays FPR', async () => {
    await open(13, staked('FPRI'), [['staking.minEpochsToClaim', 1]]);

    expect((await submit()).staking.interestType).toBe(1);
  });

  it('when the asset is picked after the trigger type', async () => {
    await open(13, undefined, []);
    await open(13, staked('FPRI'), [['staking.minEpochsToClaim', 1]]);

    expect((await submit()).staking.interestType).toBe(1);
  });
});
