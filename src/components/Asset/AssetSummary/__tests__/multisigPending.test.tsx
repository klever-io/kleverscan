import FungibleITO from '@/components/FungibleITO';
import NonFungibleITO from '@/components/NonFungileITO';
import api from '@/services/api';
import theme from '@/styles/theme';
import {
  MULTISIGN_PENDING_MESSAGE,
  MULTISIGN_PENDING_PAYMENT_MESSAGE,
} from '@/utils/multisign';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';
import { ApplyFormModal } from '../ApplyFormModal';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockWallet = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    wallet: mockWallet,
    walletAddress: 'klv1wallet',
    extensionInstalled: true,
    checkKleverWebObject: () => true,
  }),
}));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/legacy/image', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@tiptap/react', () => ({
  useEditor: () => null,
  EditorContent: () => null,
}));
jest.mock('@tiptap/starter-kit', () => ({
  __esModule: true,
  default: { configure: () => ({}) },
}));
jest.mock('../ApplyFormModal/Toolbar', () => ({ Toolbar: () => null }));
jest.mock('@/components/Logo/AssetLogo', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/MultsignComponent/styles', () => ({
  InfoIcon: () => null,
}));
jest.mock('@/components/Layout/Title/styles', () => ({
  StyledArrow: () => null,
}));
const pack = { key: 'KLV', precision: 6, packs: [{ amount: 10, price: 2 }] };
const ITO = {
  assetId: 'TKN-1234',
  ticker: 'TKN',
  precision: 6,
  assetType: 'Fungible',
  assetLogo: '',
  packData: [pack],
} as never;

let root: Root;
let container: HTMLDivElement;

const show = async (ui: React.ReactElement) => {
  await act(async () =>
    root.render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>),
  );
};

const click = async (label: string) => {
  const button = Array.from(container.querySelectorAll('span')).find(
    ({ textContent }) => textContent?.trim() === label,
  )!;
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

const type = async (input: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const expectSentToMultisign = () => {
  expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE);
  expect(toast.error).not.toHaveBeenCalled();
  expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWallet.buildTransaction.mockResolvedValue({});
  mockWallet.signTransaction.mockRejectedValue(
    new Error('Failed to sign transaction: MULTISIG_PENDING'),
  );
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('asset pages when the wallet hands the transaction to Multisign', () => {
  it('reports a fungible ITO purchase as sent', async () => {
    await show(<FungibleITO ITO={ITO} packInfo={pack} packInfoIndex={0} />);
    await type(container.querySelector('input')!, '5');
    await click('ITO.Buy Token');

    expectSentToMultisign();
  });

  it('reports an NFT pack purchase as sent', async () => {
    await show(
      <NonFungibleITO
        selectedITO={ITO}
        pack={{ amount: 1, price: 2, rawPrice: 2 }}
        currencyId="KLV"
      />,
    );
    await click('assets:ITO.Buy Pack');

    expectSentToMultisign();
  });

  it('warns that an asset application was not submitted, and keeps the form open', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ receiver_address: 'klv1r', transfer_value: 1 }),
    }) as unknown as typeof fetch;
    const setOpen = jest.fn();
    const setLoading = jest.fn();
    await show(
      <ApplyFormModal
        isOpenApplyFormModal
        setOpenApplyFormModal={setOpen}
        asset={{ assetId: 'TKN-1234' } as never}
        defaultValues={{
          short_description: 'Short',
          project_description: '<p>About</p>',
        }}
        setTxHash={jest.fn()}
        setLoading={setLoading}
        refetchAssetInfo={jest.fn()}
      />,
    );
    await act(async () => {
      container
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
    });

    expect(toast.warning).toHaveBeenCalledWith(
      MULTISIGN_PENDING_PAYMENT_MESSAGE,
      { autoClose: false },
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
    expect(setOpen).not.toHaveBeenCalled();
    expect(setLoading).toHaveBeenLastCalledWith(false);
  });
});
