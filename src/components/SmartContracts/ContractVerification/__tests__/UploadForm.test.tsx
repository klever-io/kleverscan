import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import { toast } from 'react-toastify';
import theme from '@/styles/theme';
import { submitValidation } from '@/services/requests/contractValidator';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const CONTRACT = `klv1${'c'.repeat(58)}`;
const OWNER = `klv1${'a'.repeat(58)}`;
const ZIP_LIMIT_BYTES = 750 * 1024;

const wallet = { signMessage: jest.fn() };

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ wallet, walletAddress: OWNER }),
}));

jest.mock('@/services/requests/contractValidator', () => ({
  changeCodeVisibility: jest.fn(),
  fetchSourceFiles: jest.fn(),
  submitValidation: jest.fn(),
}));

jest.mock('@/utils/contractValidator/abiVersions', () => ({
  readBuildVersionsFromZip: jest.fn(async () => ({
    kscVersion: '0.45.0',
    rustVersion: '1.80.0',
  })),
}));

jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@monaco-editor/react', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('react-syntax-highlighter', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <pre>{children}</pre>
  ),
}));

jest.mock('react-syntax-highlighter/dist/cjs/styles/hljs', () => ({
  dracula: {},
  xcode: {},
}));

import { ContractVerifyTab } from '../index';

const mockSubmitValidation = submitValidation as jest.MockedFunction<
  typeof submitValidation
>;

let container: HTMLDivElement;
let root: Root;

const selectZip = async (bytes: number) => {
  const input = container.querySelector<HTMLInputElement>('#verify-file')!;
  const file = new File([new Uint8Array(bytes)], 'project.zip');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return file;
};

const submitForm = async () => {
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
};

beforeEach(async () => {
  jest.clearAllMocks();
  wallet.signMessage.mockResolvedValue({ toBase64: () => 'c2ln' });
  mockSubmitValidation.mockResolvedValue({ jobId: 1, message: 'queued' });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <ThemeProvider theme={theme}>
        <ContractVerifyTab
          contractAddress={CONTRACT}
          contractInfo={null}
          latestJob={null}
          hasVerifiedVersions={false}
          onSubmitted={jest.fn()}
        />
      </ThemeProvider>,
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ContractVerifyTab upload', () => {
  it('refuses a zip over 750 KiB before signing or submitting', async () => {
    await selectZip(ZIP_LIMIT_BYTES + 1);

    await submitForm();

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('over the 750 KiB limit'),
    );
    expect(wallet.signMessage).not.toHaveBeenCalled();
    expect(mockSubmitValidation).not.toHaveBeenCalled();
  });

  it('submits a zip of exactly 750 KiB', async () => {
    const file = await selectZip(ZIP_LIMIT_BYTES);

    await submitForm();

    expect(toast.error).not.toHaveBeenCalled();
    expect(wallet.signMessage).toHaveBeenCalledTimes(1);
    expect(mockSubmitValidation).toHaveBeenCalledWith(
      CONTRACT,
      file,
      '0.45.0',
      '1.80.0',
      OWNER,
      'c2ln',
      false,
      '',
    );
  });
});
