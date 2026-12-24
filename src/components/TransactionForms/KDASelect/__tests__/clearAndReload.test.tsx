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

const SFT = {
  label: 'SFT-AB12',
  value: 'SFT-AB12',
  assetId: 'SFT-AB12',
  isFungible: false,
  isNFT: false,
  assetType: 'SemiFungible',
  balance: 10,
};

const mockAssets = [KLV, TST, SFT];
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
// What the Clear button hands to the picker.
const mockClearWith: { value: unknown } = { value: undefined };
const mockRefetch: Record<string, jest.Mock> = {};
const mockIds: { assetId: string; nftNonce: number; balance: number }[] = [];

const mockRecord = (details: unknown) =>
  mockLinkWrites.push({
    details,
    formCollection: form.getValues('collection'),
  });

jest.mock('@/components/Contract/Select', () => {
  const mockReact = jest.requireActual('react');
  return {
    __esModule: true,
    default: ({ options, onChange, zIndex }: any) => [
      ...options.map((option: any) =>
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
      zIndex === 3 &&
        mockReact.createElement(
          'button',
          {
            key: 'clear',
            type: 'button',
            onClick: () => onChange(mockClearWith.value),
          },
          'Clear',
        ),
    ],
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
jest.mock('@/contexts/contract/styles', () => ({
  ReloadWrapper: ({ onClick }: any) => {
    const mockReact = jest.requireActual('react');
    return mockReact.createElement('button', {
      'data-reload': '',
      type: 'button',
      onClick,
    });
  },
}));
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
    data:
      queryKey[0] === 'assetsList'
        ? mockAssets
        : queryKey[0] === 'collectionList'
          ? mockIds
          : mockNone,
    refetch: (mockRefetch[queryKey[0]] ||= jest.fn()),
    isFetching: false,
  }),
}));

let root: Root;
let host: HTMLDivElement;
let heldDefaults: Record<string, unknown> = {};
let outerClicks = 0;

const Form: React.FC = () => {
  form = useForm({
    mode: 'all',
    defaultValues: { amount: 5, ...heldDefaults },
  });
  return (
    <FormProvider {...form}>
      <div onClick={() => outerClicks++}>
        <KDASelect required />
      </div>
    </FormProvider>
  );
};

const mount = async (contractDetails?: Record<string, unknown>) => {
  mockRouter.query = {
    contract: 'TransferContract',
    ...(contractDetails
      ? { contractDetails: JSON.stringify(contractDetails) }
      : {}),
  };
  await act(async () => {
    root.render(<Form />);
  });
  mockLinkWrites = [];
};

const click = async (label: string) => {
  const button = Array.from(host.querySelectorAll('button')).find(
    item => item.textContent === label,
  ) as HTMLButtonElement;
  await act(async () => {
    button.click();
  });
};

beforeEach(() => {
  mockQueue[0] = {};
  mockIsMultiContract = false;
  mockLinkWrites = [];
  mockClearWith.value = undefined;
  Object.keys(mockRefetch).forEach(key => delete mockRefetch[key]);
  heldDefaults = {};
  outerClicks = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('clearing the asset picker', () => {
  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an option without a value', { label: 'None', value: '' }],
  ])('empties the form and the queue item for %s', async (_label, cleared) => {
    await mount();
    await click('TST-AAAA');
    expect(form.getValues('collection')).toBe('TST-AAAA');
    expect(mockQueue[0].collection).toBe(TST);

    mockClearWith.value = cleared;
    await click('Clear');

    expect(form.getValues('collection')).toBe('');
    expect(mockQueue[0].collection).toBeUndefined();
  });

  it('writes the link without the asset id the link carried', async () => {
    await mount({ collection: 'SFT-AB12', collectionAssetId: '7' });
    await click('Clear');

    expect(mockLinkWrites).toHaveLength(1);
    expect(mockLinkWrites[0].details).not.toHaveProperty('collectionAssetId');
  });

  it('writes no link when the link carried no asset id', async () => {
    await mount({ amount: 5 });
    await click('TST-AAAA');
    mockLinkWrites = [];

    await click('Clear');

    expect(form.getValues('collection')).toBe('');
    expect(mockLinkWrites).toEqual([]);
  });
});

describe('a link that names no listed asset', () => {
  it('keeps the listed asset the form holds and takes the asset id of the link', async () => {
    heldDefaults = { collection: 'SFT-AB12' };
    mockQueue[0] = { collection: SFT };

    await mount({ collectionAssetId: '7' });

    expect(form.getValues('collection')).toBe('SFT-AB12');
    expect(form.getValues('collectionAssetId')).toBe('7');
  });
});

describe('the reload button of the asset id', () => {
  const reloadButtons = () =>
    Array.from(host.querySelectorAll('button[data-reload]'));

  const openIds = async (balance: number) => {
    mockIds.splice(0, mockIds.length, {
      assetId: 'SFT-AB12/7',
      nftNonce: 7,
      balance,
    });
    heldDefaults = { collection: 'SFT-AB12', collectionAssetId: '7' };
    mockQueue[0] = { collection: SFT };
    await mount();
  };

  afterEach(() => mockIds.splice(0, mockIds.length));

  it('fetches the list of ids again and leaves the click to itself', async () => {
    await openIds(10);
    const ids = mockRefetch['collectionList'];
    const before = ids.mock.calls.length;
    const buttons = reloadButtons();
    expect(buttons).toHaveLength(2);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    outerClicks = 0;

    await act(async () => {
      buttons[1].dispatchEvent(event);
    });

    expect(ids.mock.calls.length).toBe(before + 1);
    expect(event.defaultPrevented).toBe(true);
    expect(outerClicks).toBe(0);
  });

  it('shows no reload button for an asset id without a balance', async () => {
    await openIds(0);

    expect(reloadButtons()).toHaveLength(1);
  });
});
