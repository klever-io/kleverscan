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

const settings = {
  ok: true,
  json: async () => ({ receiver_address: 'klv1r', transfer_value: 1 }),
};
const applyRequest = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  AbortSignal.timeout = jest.fn(() => new AbortController().signal);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockWallet.buildTransaction.mockResolvedValue({});
  mockWallet.signTransaction.mockResolvedValue({});
  applyRequest.mockReset();
  global.fetch = jest.fn((url: string, init?: RequestInit) =>
    url === '/api/apply' ? applyRequest(init) : Promise.resolve(settings),
  ) as unknown as typeof fetch;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const expectFormKeptOpen = (props: Awaited<ReturnType<typeof submit>>) => {
  expect(props.setOpenApplyFormModal).not.toHaveBeenCalled();
  expect(props.refetchAssetInfo).not.toHaveBeenCalled();
  expect(props.setLoading).toHaveBeenLastCalledWith(false);
};

describe('asset description form', () => {
  it.each([
    ['', '<p>About</p>'],
    ['Short', ''],
    ['Short', '<p></p>'],
    ['Short', '<h2></h2><ul><li><p></p></li></ul>'],
    ['あ'.repeat(200), '<p>About</p>'],
  ])('refuses %j / %j before the wallet opens', async (short, project) => {
    await submit(short, project);

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(applyRequest).not.toHaveBeenCalled();
  });

  it('counts the short description in bytes', async () => {
    await submit('あ'.repeat(10), '');

    expect(container.textContent).toContain('30 / 500 bytes');
  });

  it('shows a failed submission with its hash and keeps the form open', async () => {
    const error = `Payment sent but the description was not saved ${HASH}`;
    applyRequest.mockResolvedValue({
      ok: false,
      json: async () => ({ error }),
    });
    const props = await submit('Short', '<p>About</p>');

    expect(toast.error).toHaveBeenCalledWith(error, { autoClose: false });
    expectFormKeptOpen(props);
  });

  it.each([
    ['a network failure', () => Promise.reject(new Error('offline'))],
    [
      'a gateway page',
      () =>
        Promise.resolve({
          ok: false,
          json: () => Promise.reject(new SyntaxError('not JSON')),
        }),
    ],
    [
      'a gateway error without a reason',
      () =>
        Promise.resolve({ ok: false, json: async () => ({ message: null }) }),
    ],
  ])('warns that the payment may be out after %s', async (_, reply) => {
    applyRequest.mockImplementation(reply);
    const props = await submit('Short', '<p>About</p>');

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('payment may have been sent'),
      { autoClose: false },
    );
    expectFormKeptOpen(props);
  });

  it('waits 60 seconds, then warns that the payment may be out', async () => {
    const controller = new AbortController();
    AbortSignal.timeout = jest.fn(() => controller.signal);
    applyRequest.mockImplementation(
      ({ signal }: RequestInit) =>
        new Promise((_, reject) =>
          signal!.addEventListener('abort', () => reject(new Error('timeout'))),
        ),
    );

    const props = await submit('Short', '<p>About</p>');
    expect(AbortSignal.timeout).toHaveBeenCalledWith(60000);
    expect(toast.error).not.toHaveBeenCalled();

    await act(async () => controller.abort());
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('payment may have been sent'),
      { autoClose: false },
    );
    expectFormKeptOpen(props);
  });

  it('shows the hash, reloads and closes after a saved submission', async () => {
    applyRequest.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 1, hash: HASH }),
    });
    const props = await submit('Short', '<p>About</p>');

    expect(props.setTxHash).toHaveBeenLastCalledWith(HASH);
    expect(props.refetchAssetInfo).toHaveBeenCalledTimes(1);
    expect(props.setOpenApplyFormModal).toHaveBeenCalledWith(false);
    expect(toast.error).not.toHaveBeenCalled();
    expect(JSON.parse(applyRequest.mock.calls[0][0].body)).toEqual({
      id: 'TKN-1234',
      short_description: 'Short',
      project_description: '<p>About</p>',
      signedTransaction: '{}',
    });
  });
});
