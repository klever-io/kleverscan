import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import AssetTrigger from '../AssetTrigger';

const mockQueue: { elementId: number; collection?: unknown }[] = [
  { elementId: 0 },
];
const mockKvm = { available: false };
const mockSetMetadata = jest.fn();
const mockSubmit = jest.fn();

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: mockQueue,
    metadata: '',
    setMetadata: mockSetMetadata,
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
    { label: 'Mint (0)', value: 0 },
    { label: 'Add Role (6)', value: 6 },
    { label: 'Update Metadata (8)', value: 8 },
    { label: 'Update Logo (10)', value: 10 },
    { label: 'Update Royalties (13)', value: 13 },
    { label: 'Update KDA Fee Pool (14)', value: 14 },
  ],
}));
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => mockKvm.available }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useIsFetching: () => 0,
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('../CreateAsset/RoyaltiesSection', () => ({
  RoyaltiesSection: () => null,
}));
jest.mock('../CreateAsset/StakingSection', () => ({
  StakingSection: () => null,
}));
jest.mock('../CreateAsset/URIsSection', () => ({ URIsSection: () => null }));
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
  mockSetMetadata.mockClear();
  mockKvm.available = false;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const NFT = { value: 'NFT-AAAA', label: 'NFT-AAAA', isNFT: true };
const SFT = { value: 'SFT-AAAA', label: 'SFT-AAAA', isNFT: false };

// The form empties itself on mount, so the values are filled in after it.
const open = async (
  triggerType: number,
  collection: unknown,
  values: Record<string, unknown>,
) => {
  mockQueue[0] = { elementId: 0, collection };
  await act(async () => {
    root.render(<Harness triggerType={triggerType} />);
  });
  await act(async () => {
    Object.entries(values).forEach(([name, value]) =>
      methods.setValue(name, value),
    );
  });
};

// Types as a user does: a change event and then leaving the field.
const type = async (name: string, text: string) => {
  const field = host.querySelector(`[name="${name}"]`) as HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    'value',
  )!.set!;
  await act(async () => {
    setValue.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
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

const hex = (text: string) => Buffer.from(text).toString('hex');

describe('Asset Trigger: Update Metadata', () => {
  it('sends the text of an NFT in the transaction data only', async () => {
    await open(8, NFT, { mime: 'text/plain', receiver: 'klv1holder' });
    await type('metadata', 'hello');

    expect(mockSetMetadata).toHaveBeenLastCalledWith('hello', 0);
    expect(await submit()).toStrictEqual({
      triggerType: 8,
      mime: 'text/plain',
      receiver: 'klv1holder',
    });
    expect(methods.getValues('metadata')).toBe('hello');
  });

  it('sends the name and text of an SFT in the transaction data only', async () => {
    await open(8, SFT, { mime: 'text/plain' });
    await type('name', 'Sub');
    await type('metadata', 'hello');

    expect(mockSetMetadata).toHaveBeenLastCalledWith(
      `${hex('Sub')}@${hex('hello')}`,
      0,
    );
    expect(await submit()).toStrictEqual({
      triggerType: 8,
      mime: 'text/plain',
    });
    expect(methods.getValues('metadata')).toBe('hello');
    expect(methods.getValues('name')).toBe('Sub');
  });

  it('writes no data for an Update Metadata without an asset, whatever the form holds', async () => {
    await open(8, undefined, {
      mime: 'text/plain',
      name: 'Sub',
      metadata: 'hello',
    });
    mockSetMetadata.mockClear();
    await submit();

    expect(mockSetMetadata).toHaveBeenCalledWith('', 0);
    expect(mockSetMetadata).not.toHaveBeenCalledWith(
      expect.stringContaining('hello'),
      0,
    );
  });

  it('leaves the fields of another trigger type alone', async () => {
    await open(10, NFT, {
      logo: 'https://logo.example/a.png',
      name: 'Sub',
      metadata: 'hello',
      mime: 'text/plain',
      receiver: 'klv1holder',
    });

    expect(await submit()).toStrictEqual({
      triggerType: 10,
      logo: 'https://logo.example/a.png',
      name: 'Sub',
      metadata: 'hello',
      mime: 'text/plain',
      receiver: 'klv1holder',
    });
  });
});

describe('Asset Trigger: a field the form does not show is not sent', () => {
  const FUNGIBLE = { value: 'FT-AAAA', label: 'FT-AAAA', isFungible: true };
  const shown = (name: string) => !!host.querySelector(`[name="${name}"]`);

  it('drops the holder of an SFT on Update Metadata and keeps it in the form', async () => {
    await open(8, SFT, { mime: 'text/plain', receiver: 'klv1other' });
    await type('metadata', 'x');

    expect(shown('receiver')).toBe(false);
    expect(await submit()).toStrictEqual({
      triggerType: 8,
      mime: 'text/plain',
    });
    expect(methods.getValues('receiver')).toBe('klv1other');
  });

  it('keeps the holder of an NFT on Update Metadata', async () => {
    await open(8, NFT, { mime: 'text/plain', receiver: 'klv1other' });
    await type('metadata', 'x');

    expect(shown('receiver')).toBe(true);
    expect(await submit()).toStrictEqual({
      triggerType: 8,
      mime: 'text/plain',
      receiver: 'klv1other',
    });
  });

  // The max amount comes last, as a link brings it: once the form knows
  // whether it shows the field. The amount is typed, it is a number input.
  const openMint = async (collection: unknown, extra = {}) => {
    await open(0, collection, { ...extra, receiver: 'klv1holder' });
    await act(async () => methods.setValue('value', 5));
    await type('amount', '2');
    // In this harness the type input stays empty for the value 0, and the
    // required rule reads the input: without this no Mint is submitted.
    (host.querySelector('[name="triggerType"]') as HTMLInputElement).value =
      '0';
  };

  it('keeps the max amount of a mint into a new SFT id', async () => {
    await openMint(SFT);

    expect(shown('value')).toBe(true);
    expect(await submit()).toStrictEqual({
      triggerType: 0,
      receiver: 'klv1holder',
      amount: 2,
      value: 5,
    });
  });

  it.each([
    ['an NFT', NFT, {}],
    ['a fungible asset', FUNGIBLE, {}],
    ['an SFT id that is filled in', SFT, { collectionAssetId: 3 }],
    ['an SFT id in the asset itself', { ...SFT, value: 'SFT-AAAA/3' }, {}],
  ])(
    'drops the max amount of a mint for %s',
    async (_label, collection, extra) => {
      await openMint(collection, extra);

      expect(shown('value')).toBe(false);
      expect(await submit()).toStrictEqual({
        triggerType: 0,
        receiver: 'klv1holder',
        amount: 2,
        ...extra,
      });
      expect(methods.getValues('value')).toBe(5);
    },
  );

  const role = { address: 'klv1role', hasRoleTransfer: true };

  it('drops the transfer role where the network does not show it', async () => {
    mockKvm.available = false;
    await open(6, NFT, { role });

    expect(shown('role.hasRoleTransfer')).toBe(false);
    expect((await submit()).role).not.toHaveProperty('hasRoleTransfer');
  });

  it('keeps the transfer role where the network shows it', async () => {
    mockKvm.available = true;
    await open(6, NFT, { role });

    expect(shown('role.hasRoleTransfer')).toBe(true);
    expect((await submit()).role).toHaveProperty('hasRoleTransfer', true);
  });

  const staking = { apr: 5, minEpochsToClaim: 1 };

  it('keeps the APR of an asset that pays APR', async () => {
    await open(
      13,
      { ...FUNGIBLE, staking: { interestType: 'APRI' } },
      {
        staking,
      },
    );

    expect((await submit()).staking).toStrictEqual(staking);
  });

  it.each([
    ['an asset that pays FPR', { interestType: 'FPRI' }, {}],
    [
      'a form that is set to FPR',
      { interestType: 'APRI' },
      { interestType: 1 },
    ],
  ])('drops the APR of %s', async (_label, assetStaking, extra) => {
    await open(
      13,
      { ...FUNGIBLE, staking: assetStaking },
      {
        staking: { ...staking, ...extra },
      },
    );

    expect((await submit()).staking).toStrictEqual({
      minEpochsToClaim: 1,
      ...extra,
    });
  });

  const royalties = {
    address: 'klv1royalty',
    transferFixed: 1,
    marketPercentage: 5,
    marketFixed: 2,
    transferPercentage: [{ amount: 100, percentage: 50 }],
    splitRoyalties: [
      {
        address: 'klv1split',
        percentTransferPercentage: 10,
        percentTransferFixed: 20,
        percentMarketPercentage: 30,
        percentMarketFixed: 40,
        percentITOFixed: 50,
      },
    ],
  };

  // Update Royalties is not sent without the royalties the asset has, and a
  // value without an input goes out as the asset has it.
  const OWNED_NFT = {
    ...NFT,
    precision: 0,
    royalties: { address: 'klv1chain' },
  };
  const OWNED_FUNGIBLE = {
    ...FUNGIBLE,
    precision: 2,
    royalties: {
      address: 'klv1chain',
      marketPercentage: 300,
      marketFixed: 4000000,
    },
  };

  it('drops the royalties that only a fungible asset shows', async () => {
    await open(14, OWNED_NFT, { royalties, transferPercentage: [{}] });

    expect(await submit()).toStrictEqual({
      triggerType: 14,
      royalties: {
        address: 'klv1royalty',
        transferFixed: 1,
        marketPercentage: 5,
        marketFixed: 2,
        splitRoyalties: {
          klv1split: {
            percentTransferFixed: 20,
            percentMarketPercentage: 30,
            percentMarketFixed: 40,
            percentITOFixed: 50,
          },
        },
      },
    });
    expect(methods.getValues('royalties.transferPercentage')).toEqual(
      royalties.transferPercentage,
    );
  });

  it('sends the royalties that a fungible asset does not show as the asset has them', async () => {
    await open(14, OWNED_FUNGIBLE, { royalties, transferPercentage: [{}] });

    expect(await submit()).toStrictEqual({
      triggerType: 14,
      royalties: {
        address: 'klv1royalty',
        transferFixed: 1,
        marketPercentage: 3,
        marketFixed: 4,
        transferPercentage: [{ amount: 100, percentage: 50 }],
        splitRoyalties: {
          klv1split: { percentTransferPercentage: 10, percentITOFixed: 50 },
        },
      },
    });
    expect(methods.getValues('royalties.marketFixed')).toBe(2);
  });

  it('drops a fungible-only list that sits outside the royalties', async () => {
    await open(14, OWNED_NFT, { transferPercentage: [{ amount: 1 }] });

    // The form starts from the royalties of the asset, which has no list.
    expect(await submit()).toStrictEqual({
      triggerType: 14,
      royalties: {
        address: 'klv1chain',
        transferFixed: 0,
        marketPercentage: 0,
        marketFixed: 0,
        itoPercentage: 0,
        itoFixed: 0,
        splitRoyalties: {},
      },
    });
  });
});
