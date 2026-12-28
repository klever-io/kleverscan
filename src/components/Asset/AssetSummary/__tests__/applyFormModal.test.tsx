import api from '@/services/api';
import theme from '@/styles/theme';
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

const HASH = 'a'.repeat(64);

let root: Root;
let container: HTMLDivElement;

const submit = async (short: string, project: string) => {
  const props = {
    setOpenApplyFormModal: jest.fn(),
    setTxHash: jest.fn(),
    setLoading: jest.fn(),
    refetchAssetInfo: jest.fn(),
  };
  await act(async () =>
    root.render(
      <ThemeProvider theme={theme}>
        <ApplyFormModal
          isOpenApplyFormModal
          asset={{ assetId: 'TKN-1234' } as never}
          defaultValues={{
            short_description: short,
            project_description: project,
          }}
          {...props}
        />
      </ThemeProvider>,
    ),
  );
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  return props;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWallet.buildTransaction.mockResolvedValue({});
  mockWallet.signTransaction.mockResolvedValue({});
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ receiver_address: 'klv1r', transfer_value: 1 }),
  }) as unknown as typeof fetch;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('asset description form', () => {
  it.each([
    ['', '<p>About</p>'],
    ['Short', ''],
    ['Short', '<p></p>'],
    ['あ'.repeat(200), '<p>About</p>'],
  ])('refuses %j / %j before the wallet opens', async (short, project) => {
    await submit(short, project);

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('shows a failed submission with its hash and keeps the form open', async () => {
    (api.post as jest.Mock).mockResolvedValue({
      data: null,
      error: `Payment sent but the description was not saved ${HASH}`,
    });
    const props = await submit('Short', '<p>About</p>');

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining(HASH), {
      autoClose: false,
    });
    expect(props.setOpenApplyFormModal).not.toHaveBeenCalled();
    expect(props.refetchAssetInfo).not.toHaveBeenCalled();
    expect(props.setLoading).toHaveBeenLastCalledWith(false);
  });

  it('shows the hash, reloads and closes after a saved submission', async () => {
    (api.post as jest.Mock).mockResolvedValue({ id: 1, hash: HASH });
    const props = await submit('Short', '<p>About</p>');

    expect(props.setTxHash).toHaveBeenLastCalledWith(HASH);
    expect(props.refetchAssetInfo).toHaveBeenCalledTimes(1);
    expect(props.setOpenApplyFormModal).toHaveBeenCalledWith(false);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
