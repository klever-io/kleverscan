import React, { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { KDASelect, OWNED_ASSETS_NOT_LOADED } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const owned = (
  id: string,
  royalties: unknown = { transferFixed: 1000000 },
) => ({
  label: id,
  value: id,
  assetId: id,
  isFungible: true,
  isNFT: false,
  assetType: 'Fungible',
  precision: 3,
  balance: 10,
  royalties,
});

const mockQueue: { contractType: string; collection?: unknown }[] = [
  { contractType: 'AssetTriggerContract' },
];
const mockRender = { force: () => undefined as void };
const mockRefetchOwned = jest.fn();
// One list object for every render: a new one each time would loop.
const mockNone: unknown[] = [];
const mockOwned = { failed: false };
let form: UseFormReturn<Record<string, unknown>>;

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
jest.mock('@/components/TransactionForms/FormInput/styles', () => {
  const plain = ({ children }: { children?: unknown }) => children ?? null;
  return {
    DropdownCustomLabel: plain,
    ErrorMessage: plain,
    RequiredSpan: plain,
  };
});
jest.mock('@/contexts/contract/styles', () => ({ ReloadWrapper: () => null }));
jest.mock('@/components/Contract/utils', () => ({
  getAssetsList: (list: unknown[]) => list,
  showAssetIdInput: () => false,
}));
jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    getAssets: jest.fn(),
    getKAssets: jest.fn(),
    senderAccount: 'klv1wallet',
  }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: 'klv1wallet' }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    selectedContractType: mockQueue[0].contractType,
    queue: mockQueue,
    parsedIndex: 0,
    isMultiContract: false,
    setCollection: jest.fn(),
    setCollectionAssetId: jest.fn(),
  }),
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/hooks/contract', () => ({ setQuery: jest.fn() }));
jest.mock('@/utils/hooks', () => ({ useDebounce: (value: unknown) => value }));
jest.mock('@/utils/formatFunctions', () => ({ toLocaleFixed: () => '' }));
jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/create-transaction',
    isReady: true,
    query: { contract: 'AssetTriggerContract' },
  }),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: mockNone,
    refetch: queryKey[0] === 'kAssetsList' ? mockRefetchOwned : jest.fn(),
    isFetching: false,
    isError: queryKey[0] === 'kAssetsList' && mockOwned.failed,
  }),
}));

let root: Root;
let host: HTMLDivElement;

const Form: React.FC<{ triggerType: number }> = ({ triggerType }) => {
  const [, force] = useState(0);
  mockRender.force = () => force(count => count + 1);
  form = useForm({ mode: 'all', defaultValues: {} });
  return (
    <FormProvider {...form}>
      <KDASelect required assetTriggerType={triggerType} />
    </FormProvider>
  );
};

// A pick writes the asset to the queue item of the form.
const pick = async (asset: unknown) => {
  mockQueue[0] = { ...mockQueue[0], collection: asset };
  await act(async () => mockRender.force());
};

const open = async (
  triggerType: number,
  contractType = 'AssetTriggerContract',
  held?: unknown,
) => {
  mockQueue[0] = { contractType, collection: held };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  mockRefetchOwned.mockClear();
  await act(async () => {
    root.render(<Form triggerType={triggerType} />);
  });
  // Mounting asks for both lists by itself, once.
  const atMount = mockRefetchOwned.mock.calls.length;
  mockRefetchOwned.mockClear();
  return atMount;
};

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  mockOwned.failed = false;
});

describe('KDASelect: picking an asset under Update Royalties', () => {
  it('asks for the owned assets again at every pick of another asset', async () => {
    await open(14);

    await pick(owned('TST-AAAA'));
    expect(mockRefetchOwned).toHaveBeenCalledTimes(1);

    await pick(owned('TST-BBBB'));
    expect(mockRefetchOwned).toHaveBeenCalledTimes(2);
  });

  it('does not ask again when the held asset only took other royalties', async () => {
    await open(14);
    await pick(owned('TST-AAAA'));
    mockRefetchOwned.mockClear();

    await pick(owned('TST-AAAA', { transferFixed: 2000000 }));

    expect(mockRefetchOwned).not.toHaveBeenCalled();
  });

  it('does not ask a second time for the asset it was opened with', async () => {
    const atMount = await open(14, 'AssetTriggerContract', owned('TST-AAAA'));
    await act(async () => mockRender.force());

    expect(atMount).toBe(1);
    expect(mockRefetchOwned).not.toHaveBeenCalled();
  });

  it.each([
    ['another trigger type', 0, 'AssetTriggerContract'],
    ['another contract', 14, 'TransferContract'],
  ])(
    'does not ask at a pick under %s',
    async (_what, triggerType, contract) => {
      await open(triggerType, contract);

      await pick(owned('TST-AAAA'));

      expect(mockRefetchOwned).not.toHaveBeenCalled();
    },
  );
});

describe('KDASelect: the owned assets could not be loaded again', () => {
  // The form holds the asset, as after a pick, and is checked as at a send.
  const refusal = async (triggerType: number, contract?: string) => {
    await open(triggerType, contract, owned('TST-AAAA'));
    await act(async () => {
      form.setValue('collection', 'TST-AAAA');
    });
    mockOwned.failed = true;
    await act(async () => mockRender.force());
    let valid = true;
    await act(async () => {
      valid = await form.trigger('collection');
    });
    return valid ? undefined : form.getFieldState('collection').error?.message;
  };

  it('refuses Update Royalties, which would send what an older list said', async () => {
    expect(await refusal(14)).toBe(OWNED_ASSETS_NOT_LOADED);
  });

  it('accepts it again once a load has succeeded', async () => {
    expect(await refusal(14)).toBe(OWNED_ASSETS_NOT_LOADED);

    mockOwned.failed = false;
    await act(async () => mockRender.force());

    let valid = false;
    await act(async () => {
      valid = await form.trigger('collection');
    });
    expect(valid).toBe(true);
  });

  it.each([
    ['another trigger type', 0, 'AssetTriggerContract'],
    ['another contract', 14, 'TransferContract'],
  ])('refuses nothing for %s', async (_what, triggerType, contract) => {
    expect(await refusal(triggerType, contract)).toBeUndefined();
  });
});
