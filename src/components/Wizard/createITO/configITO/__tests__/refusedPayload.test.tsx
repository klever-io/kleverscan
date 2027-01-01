import { buildTransaction, precisionParse } from '@/components/Contract/utils';
import { mapTransactionError } from '@/utils/transactionError';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { WizCreateITO } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
  getType: jest.fn(),
  precisionParse: jest.fn(),
}));
jest.mock('@/components/TransactionForms/CustomForms/ConfigITO', () => ({}));
jest.mock('@/components/TransactionForms/CustomForms/utils', () => ({
  parseDates: jest.fn(),
  parseKda: (data: Record<string, unknown>) => ({ ...data }),
  parsePackInfo: jest.fn(),
  parseUndefinedValues: jest.fn(),
  parseWhitelistInfo: jest.fn(),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ queue: [{ elementId: 0 }], parsedIndex: 0 }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    walletAddress: 'klv1wallet',
    wallet: { signTransaction: jest.fn(), broadcastTransactions: jest.fn() },
  }),
}));
jest.mock('@/utils/transactionError', () => ({
  mapTransactionError: jest.fn(() => 'mapped error'),
}));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('@/utils/parseValues', () => ({ parseAddress: () => '' }));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn() },
}));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));
jest.mock('../..', () => ({ propertiesCommonDefaultValuesITO: {} }));
jest.mock('../../../createAsset', () => ({ infinitySymbol: '' }));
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
jest.mock('../../../createAsset/styles', () => ({
  WizardBody: ({ children }: { children: unknown }) => children,
}));
jest.mock('../../../utils', () => ({
  createITO: () => ({
    commonValues: { basicTotalSteps: 0 },
    stepsInformations: { basicStepsLabels: [] },
  }),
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

const mockedPrecisionParse = precisionParse as jest.Mock;
const mockedBuild = buildTransaction as jest.Mock;
const mockedMapError = mapTransactionError as jest.Mock;
const mockedToastError = toast.error as jest.Mock;

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('ITO wizard: a payload precisionParse refuses', () => {
  it('toasts the reason and builds nothing', async () => {
    const refusal = new Error('Pack price 1.123 has too many decimals');
    mockedPrecisionParse.mockRejectedValueOnce(refusal);
    await act(async () => {
      root.render(
        <WizCreateITO
          setAddAdvanced={jest.fn()}
          addAdvancedSteps={false}
          setTxHash={jest.fn()}
          txHash=""
        />,
      );
    });

    // The rejection must not leave the submit handler.
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    await act(async () => {
      host
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
      jest.advanceTimersByTime(0);
    });
    process.off('unhandledRejection', unhandled);

    expect(mockedPrecisionParse).toHaveBeenCalledTimes(1);
    expect(mockedMapError).toHaveBeenCalledWith(refusal);
    expect(mockedToastError).toHaveBeenCalledWith('mapped error');
    expect(mockedBuild).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });
});
