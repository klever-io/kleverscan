import { MULTISIGN_PENDING_MESSAGE } from '@/utils/multisign';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { WizCreateITO } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockWallet = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ queue: [{ elementId: 0 }], parsedIndex: 0 }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ wallet: mockWallet, walletAddress: 'klv1wallet' }),
}));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(async () => ({ result: {} })),
  getType: () => 15,
  precisionParse: jest.fn(),
}));
jest.mock('@/components/TransactionForms/CustomForms/utils', () => ({
  parseDates: jest.fn(),
  parseKda: (data: unknown) => data,
  parsePackInfo: jest.fn(),
  parseUndefinedValues: jest.fn(),
  parseWhitelistInfo: jest.fn(),
}));
jest.mock('react-syntax-highlighter', () => ({}));
jest.mock('react-syntax-highlighter/dist/cjs/prism-light', () => ({}));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('../..', () => ({ propertiesCommonDefaultValuesITO: {} }));
jest.mock('../../../createAsset', () => ({ infinitySymbol: '' }));
jest.mock('../../../createAsset/styles', () => ({
  WizardBody: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('../../../utils', () => ({
  createITO: () => ({
    commonValues: { basicTotalSteps: 9 },
    stepsInformations: { basicStepsLabels: [] },
  }),
}));
jest.mock('../../../createAsset/ConfirmSuccessTransaction', () => ({
  ConfirmSuccessTransaction: () => null,
}));
jest.mock('../../../createAsset/CreateAssetWelcomeStep', () => ({
  CreateAssetWelcomeStep: () => null,
}));
jest.mock('../../../createAsset/DesktopStepsComponent', () => ({
  DesktopStepsComponent: () => null,
}));
jest.mock('../../../createAsset/StepsBasics', () => ({
  StepsBasics: () => null,
}));
jest.mock('../../ConfirmTransaction', () => ({
  ConfirmTransaction: () => null,
}));
jest.mock('../../CreateITOFourthStep', () => ({
  CreateITOFourthStep: () => null,
}));
jest.mock('../../CreateITOSecondStep', () => ({
  CreateITOSecondStep: () => null,
}));
jest.mock('../../CreateITOSevenStep', () => ({
  CreateITOSevenStep: () => null,
}));
jest.mock('../../CreateITOSixStep', () => ({ CreateITOSixStep: () => null }));
jest.mock('../../CreateITOThirdStep', () => ({
  CreateITOThirdStep: () => null,
}));
jest.mock('../../CreatePackInfoSteps', () => ({
  CreatePackInfoSteps: () => null,
}));
jest.mock('../../CreateWhiteListSettingsSteps', () => ({
  CreateWhiteListSettingsSteps: () => null,
}));

let root: Root;
let container: HTMLDivElement;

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

it('reports an ITO setup as sent when the wallet hands it to Multisign', async () => {
  const setTxHash = jest.fn();
  await act(async () => root.render(<WizCreateITO setTxHash={setTxHash} />));
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  expect(mockWallet.signTransaction).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE);
  expect(toast.error).not.toHaveBeenCalled();
  expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
  expect(setTxHash).not.toHaveBeenCalled();
});
