import theme from '@/styles/theme';
import { screen } from '@testing-library/dom';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { KDASelect } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The real dropdown and the real styles: what a screen reader and a user get.
const NFT = {
  label: 'NFT-AB12',
  value: 'NFT-AB12',
  assetId: 'NFT-AB12',
  isFungible: false,
  isNFT: true,
  assetType: 'NonFungible',
};
const mockAssets = [NFT];
const mockNone: unknown[] = [];
const mockQueue: { collection?: unknown }[] = [{ collection: NFT }];
const mockSubmit = jest.fn();
// The picker is disabled, and hidden from a screen reader, while lists load.
const mockLists = { fetching: false };

jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/create-transaction',
    isReady: true,
    query: {},
    push: jest.fn(),
  }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/hooks', () => ({
  useDebounce: (value: unknown) => value,
}));
jest.mock('@/utils/hooks/contract', () => ({ setQuery: jest.fn() }));
jest.mock('@/utils/formatFunctions', () => ({ toLocaleFixed: () => '' }));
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
jest.mock('@/contexts/contract/styles', () => ({
  ReloadWrapper: () => null,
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
    setCollection: jest.fn(),
    setCollectionAssetId: jest.fn(),
  }),
}));
jest.mock('@/services/requests/collection', () => ({
  collectionListCall: jest.fn(),
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: ['assetsList', 'kAssetsList'].includes(queryKey[0])
      ? mockAssets
      : mockNone,
    refetch: jest.fn(),
    isFetching: mockLists.fetching,
    isLoading: false,
  }),
}));

const Harness = () => {
  const methods = useForm({
    mode: 'all',
    defaultValues: { collection: 'NFT-AB12' },
  });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(data => mockSubmit(data))}>
          <KDASelect />
        </form>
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
});

// react-select loads through next/dynamic.
const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const setup = async () => {
  mockLists.fetching = true;
  act(() => {
    root.render(<Harness />);
  });
  await settle();
  mockLists.fetching = false;
  act(() => {
    root.render(<Harness />);
  });
  await settle();
};

const custom = async () => {
  await act(async () => {
    (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
  });
  await settle();
};

const idInput = () =>
  host.querySelector('input[name="collectionAssetId"]') as HTMLInputElement;

const type = async (value: string) => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(idInput(), value);
    idInput().dispatchEvent(new Event('input', { bubbles: true }));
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

const errors = () =>
  Array.from(host.querySelectorAll('[data-field-error]')).map(
    el => el.textContent,
  );

describe('Asset picker: a custom Asset ID', () => {
  it('says why an empty custom Asset ID holds the form back', async () => {
    await setup();
    await custom();

    await submit();

    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errors()).toEqual(['This field is required']);
    expect(idInput().getAttribute('aria-invalid')).toBe('true');
  });

  it('sends a typed custom Asset ID without a message', async () => {
    await setup();
    await custom();
    await type('7');

    await submit();

    expect(errors()).toEqual([]);
    expect(idInput().getAttribute('aria-invalid')).toBeNull();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      collection: 'NFT-AB12',
      collectionAssetId: '7',
    });
  });
});

describe('Asset picker: accessible names', () => {
  it('names the asset dropdown and the Asset ID dropdown', async () => {
    await setup();

    expect(
      screen.getByRole('combobox', { name: 'Select an asset/collection' }),
    ).not.toBeNull();
    expect(screen.getByRole('combobox', { name: 'Asset ID' })).not.toBeNull();
  });

  it('names the custom Asset ID input', async () => {
    await setup();
    await custom();

    expect(screen.getByRole('spinbutton', { name: 'Asset ID' })).toBe(
      idInput(),
    );
  });
});
