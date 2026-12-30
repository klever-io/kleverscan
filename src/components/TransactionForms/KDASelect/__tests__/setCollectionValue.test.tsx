import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { KDASelect } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const KLV = { label: 'KLV', value: 'KLV', assetId: 'KLV', isFungible: true };
const TST = {
  label: 'TST-AAAA',
  value: 'TST-AAAA',
  assetId: 'TST-AAAA',
  isFungible: true,
};

const mockAssets = [KLV, TST];
const mockNone: unknown[] = [];
const mockQueue: { collection?: unknown }[] = [{}];
const mockRouter: { pathname: string; isReady: boolean; query: any } = {
  pathname: '/create-transaction',
  isReady: true,
  query: {},
};
let mockIsMultiContract = false;
// Every write of the shared link, with the asset the form held at that moment.
let mockLinkWrites: { details: unknown; formCollection: unknown }[] = [];
let form: UseFormReturn<any>;

const mockRecord = (details: unknown) =>
  mockLinkWrites.push({
    details,
    formCollection: form.getValues('collection'),
  });

jest.mock('@/components/Contract/Select', () => {
  const mockReact = jest.requireActual('react');
  return {
    __esModule: true,
    default: ({ options, onChange }: any) =>
      options.map((option: any) =>
        mockReact.createElement(
          'button',
          {
            key: option.value,
            type: 'button',
            onClick: () => onChange(option),
          },
          option.label,
        ),
      ),
  };
});
jest.mock('@/components/Contract/styles', () => {
  const mockReact = jest.requireActual('react');
  const plain = ({ children }: any) =>
    mockReact.createElement('div', null, children);
  return {
    AssetIDInput: plain,
    BalanceLabel: plain,
    FieldLabel: plain,
    SelectContainer: plain,
    SelectContent: plain,
  };
});
jest.mock('@/components/TransactionForms/FormInput/styles', () => {
  const mockReact = jest.requireActual('react');
  const plain = ({ children }: any) =>
    mockReact.createElement('span', null, children);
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
    selectedContractType: 'TransferContract',
    queue: mockQueue,
    parsedIndex: 0,
    isMultiContract: mockIsMultiContract,
    setCollection: (collection?: unknown) => {
      mockQueue[0].collection = collection;
    },
    setCollectionAssetId: jest.fn(),
  }),
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('@/utils', () => ({
  setQueryAndRouter: (query: any) =>
    mockRecord(JSON.parse(query.contractDetails)),
}));
// The link writer the pick used before: one key per call, each awaited.
jest.mock('@/utils/hooks/contract', () => ({
  setQuery: async (key: string, value: unknown) => mockRecord({ [key]: value }),
}));
jest.mock('@/utils/hooks', () => ({ useDebounce: (value: unknown) => value }));
jest.mock('@/utils/formatFunctions', () => ({ toLocaleFixed: () => '' }));
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === 'assetsList' ? mockAssets : mockNone,
    refetch: jest.fn(),
    isFetching: false,
  }),
}));

let root: Root;
let host: HTMLDivElement;

const Form: React.FC = () => {
  form = useForm({ mode: 'all', defaultValues: { amount: 5 } });
  return (
    <FormProvider {...form}>
      <KDASelect required />
    </FormProvider>
  );
};

const mount = async (contractDetails?: Record<string, unknown>) => {
  mockRouter.query = contractDetails
    ? {
        contract: 'TransferContract',
        contractDetails: JSON.stringify(contractDetails),
      }
    : { contract: 'TransferContract' };
  await act(async () => {
    root.render(<Form />);
  });
  mockLinkWrites = [];
};

// Clicks an option and reads the form before any awaited step has run.
const pick = async (label: string) => {
  const option = Array.from(host.querySelectorAll('button')).find(
    item => item.textContent === label,
  ) as HTMLButtonElement;
  act(() => {
    option.click();
  });
  const atOnce = {
    collection: form.getValues('collection'),
    collectionAssetId: form.getValues('collectionAssetId'),
    queued: mockQueue[0].collection,
  };
  await act(async () => undefined);
  return atOnce;
};

beforeEach(() => {
  mockQueue[0] = {};
  mockIsMultiContract = false;
  mockLinkWrites = [];
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('picking an asset', () => {
  it('holds the asset in the form and in the queue item right after the pick', async () => {
    await mount();

    const atOnce = await pick('TST-AAAA');

    expect(atOnce).toEqual({
      collection: 'TST-AAAA',
      collectionAssetId: '',
      queued: TST,
    });
  });

  it('writes the link once, from a form that already holds the asset', async () => {
    await mount({ amount: 5, receiver: 'klv1link' });

    await pick('TST-AAAA');

    expect(mockLinkWrites).toEqual([
      {
        details: { amount: 5, receiver: 'klv1link', collection: 'TST-AAAA' },
        formCollection: 'TST-AAAA',
      },
    ]);
  });

  it('replaces the asset of the link and drops its asset ID', async () => {
    await mount({ amount: 5, collection: 'KLV', collectionAssetId: '7' });
    expect(form.getValues('collection')).toBe('KLV');

    const atOnce = await pick('TST-AAAA');

    expect(atOnce.collection).toBe('TST-AAAA');
    expect(atOnce.collectionAssetId).toBe('');
    expect(mockLinkWrites.map(write => write.details)).toEqual([
      { amount: 5, collection: 'TST-AAAA' },
    ]);
  });

  it('writes no link for an item of a multi-contract queue', async () => {
    mockIsMultiContract = true;
    await mount();

    const atOnce = await pick('TST-AAAA');

    expect(atOnce.collection).toBe('TST-AAAA');
    expect(atOnce.queued).toBe(TST);
    expect(mockLinkWrites).toEqual([]);
  });
});
