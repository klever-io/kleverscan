import React, { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { KDASelect } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// A Transfer holds an NFT with its asset id while the asset list reloads.
const nft = (royalties: unknown, balance = 3) => ({
  label: 'NFT-AB12',
  value: 'NFT-AB12',
  assetId: 'NFT-AB12',
  isFungible: false,
  isNFT: true,
  assetType: 'NonFungible',
  precision: 0,
  balance,
  royalties,
});

const mockLists: { account: unknown[] } = { account: [] };
const mockNone: unknown[] = [];
const mockQueue: { collection?: Record<string, unknown> }[] = [{}];
const mockRender = { force: () => undefined as void };
const mockSetAssetId = jest.fn();
const mockLinkWrite = jest.fn();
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
  showAssetIdInput: () => true,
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
    selectedContractType: 'TransferContract',
    queue: mockQueue,
    parsedIndex: 0,
    isMultiContract: false,
    setCollection: (collection?: Record<string, unknown>) => {
      mockQueue[0] = { ...mockQueue[0], collection };
      mockRender.force();
    },
    setCollectionAssetId: mockSetAssetId,
  }),
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('@/utils', () => ({
  setQueryAndRouter: (query: unknown) => mockLinkWrite(query),
}));
jest.mock('@/utils/hooks/contract', () => ({
  setQuery: (key: string, value: unknown) => mockLinkWrite({ [key]: value }),
}));
jest.mock('@/utils/hooks', () => ({ useDebounce: (value: unknown) => value }));
jest.mock('@/utils/formatFunctions', () => ({ toLocaleFixed: () => '' }));
jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/create-transaction',
    isReady: true,
    query: { contract: 'TransferContract' },
  }),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === 'assetsList' ? mockLists.account : mockNone,
    refetch: jest.fn(),
    isFetching: false,
  }),
}));

let root: Root;
let host: HTMLDivElement;

const Form: React.FC = () => {
  const [, force] = useState(0);
  mockRender.force = () => force(count => count + 1);
  form = useForm({
    mode: 'all',
    defaultValues: { collection: 'NFT-AB12', collectionAssetId: '7' },
  });
  return (
    <FormProvider {...form}>
      <KDASelect required />
    </FormProvider>
  );
};

beforeEach(async () => {
  mockQueue[0] = {};
  mockLists.account = [nft({ transferFixed: 1000000 })];
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<Form />);
  });
  mockSetAssetId.mockClear();
  mockLinkWrite.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const reload = async (royalties: unknown, balance: number) => {
  mockLists.account = [nft(royalties, balance)];
  await act(async () => mockRender.force());
};

describe('KDASelect: the asset list reloads under a held asset', () => {
  it('takes other royalties and leaves the rest of the asset, its asset id and the link', async () => {
    const held = mockQueue[0].collection;
    expect(held?.value).toBe('NFT-AB12');

    await reload({ transferFixed: 2000000 }, 99);

    expect(mockQueue[0].collection).toEqual({
      ...held,
      royalties: { transferFixed: 2000000 },
    });
    expect(mockQueue[0].collection?.balance).toBe(3);
    expect(form.getValues('collectionAssetId')).toBe('7');
    expect(form.getValues('collection')).toBe('NFT-AB12');
    expect(mockSetAssetId).not.toHaveBeenCalled();
    expect(mockLinkWrite).not.toHaveBeenCalled();
  });

  it('leaves the held asset as it is when the royalties are the same', async () => {
    const held = mockQueue[0].collection;

    await reload({ transferFixed: 1000000 }, 99);

    expect(mockQueue[0].collection).toBe(held);
    expect(form.getValues('collectionAssetId')).toBe('7');
  });
});
