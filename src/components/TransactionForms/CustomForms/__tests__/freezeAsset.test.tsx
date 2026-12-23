import theme from '@/styles/theme';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Freeze from '../Freeze';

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
const mockQueue: { elementId: number; collection?: unknown }[] = [
  { elementId: 0 },
];
const mockSubmit = jest.fn();

// The real picker is mounted; only its dropdown, layout and data are stubbed.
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
    selectedContractType: 'FreezeContract',
    queue: mockQueue,
    parsedIndex: 0,
    isMultiContract: false,
    setCollection: (collection?: unknown) => {
      mockQueue[0].collection = collection;
    },
    setCollectionAssetId: jest.fn(),
  }),
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/hooks/contract', () => ({ setQuery: jest.fn() }));
jest.mock('@/utils/formatFunctions', () => ({ toLocaleFixed: () => '' }));
jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/create-transaction',
    isReady: true,
    query: {},
  }),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === 'assetsList' ? mockAssets : mockNone,
    refetch: jest.fn(),
    isFetching: false,
  }),
}));

const Harness = ({
  defaults,
  formKey = 0,
}: {
  defaults: Record<string, unknown>;
  formKey?: number;
}) => {
  const methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Freeze formKey={formKey} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockClear();
  mockQueue[0] = { elementId: 0 };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// The amount is always filled in, so the asset is the only thing in play.
const setup = async (defaults: Record<string, unknown> = {}) => {
  await act(async () => {
    root.render(<Harness defaults={{ amount: 5, ...defaults }} />);
  });
};

const pick = async (label: string) => {
  const option = Array.from(host.querySelectorAll('button')).find(
    item => item.textContent === label,
  ) as HTMLButtonElement;
  await act(async () => {
    option.click();
  });
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
};

const errors = () =>
  Array.from(host.querySelectorAll('[data-field-error]')).map(
    node => node.textContent,
  );

const isRequired = () =>
  (host.textContent || '').includes('Select an asset/collection (required)');

describe('Freeze asset', () => {
  it('does not submit without an asset and says the field is required', async () => {
    await setup();
    expect(isRequired()).toBe(true);

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errors()).toEqual(['This field is required']);
  });

  it('submits the asset once it is picked', async () => {
    await setup();
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();

    await pick('TST-AAAA');
    expect(errors()).toEqual([]);
    await submit();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      collection: 'TST-AAAA',
      amount: 5,
    });
  });

  // The Assets tab opens the form with the asset already set.
  it('submits a required asset that is preset', async () => {
    await setup({ collection: 'KLV' });
    expect(isRequired()).toBe(true);

    await submit();

    expect(errors()).toEqual([]);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      collection: 'KLV',
      amount: 5,
    });
  });

  // After a removal the item with id 1 is the first one in the queue.
  it('reads the asset of the queue item with its own id', async () => {
    mockQueue[0] = { elementId: 1, collection: { ...TST, precision: 2 } };
    await act(async () => {
      root.render(
        <Harness
          formKey={1}
          defaults={{ collection: 'TST-AAAA', amount: 1.234 }}
        />,
      );
    });

    await submit();

    expect(errors()).toEqual(['Maximum 2 decimals allowed']);
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});
