import { buildTransaction } from '@/components/Contract/utils';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { UseFormReturn } from 'react-hook-form';
import { toast } from 'react-toastify';
import { ITO_ASSET_KIND_UNKNOWN, WizCreateITO } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The real parsers: what the wizard hands to buildTransaction is compared
// with the packs as they were typed.
const mockQueue: { elementId: number; collection?: unknown }[] = [
  { elementId: 0 },
];
const mockForm: { current?: UseFormReturn<Record<string, unknown>> } = {};
const mockSign = jest.fn();
const mockBroadcast = jest.fn();

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
  getType: () => 15,
  precisionParse: jest.fn(),
}));
jest.mock('@/components/TransactionForms/CustomForms/ConfigITO', () => ({}));
jest.mock('@/components/TransactionForms/FormInput', () => ({
  cleanEmptyValues: jest.fn(),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ queue: mockQueue, parsedIndex: 0 }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    walletAddress: 'klv1wallet',
    wallet: {
      signTransaction: (...args: unknown[]) => mockSign(...args),
      broadcastTransactions: (...args: unknown[]) => mockBroadcast(...args),
    },
  }),
}));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('@/utils/parseValues', () => ({ parseAddress: () => '' }));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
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
// The first step is the one on screen: it stands in for every step's inputs.
jest.mock('../../../createAsset/CreateAssetWelcomeStep', () => {
  const { useFormContext } = jest.requireActual('react-hook-form');
  function MockStep() {
    mockForm.current = useFormContext();
    return null;
  }
  return { CreateAssetWelcomeStep: MockStep };
});
jest.mock('../../../createAsset/DesktopStepsComponent', () => ({
  DesktopStepsComponent: () => null,
}));
jest.mock('../../../createAsset/StepsBasics', () => ({
  StepsBasics: () => null,
}));
jest.mock('../../../createAsset/styles', () => ({
  WizardBody: ({ children }: React.PropsWithChildren) => children,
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

const mockedBuild = buildTransaction as jest.Mock;
const mockedToastError = toast.error as jest.Mock;

const NFT = { value: 'NFT-AB12', assetId: 'NFT-AB12', isNFT: true };
const TOKEN = { value: 'TST-AAAA', assetId: 'TST-AAAA', isNFT: false };
const TWO_PACKS = [
  { amount: 1, price: 5 },
  { amount: 10, price: 40 },
];

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockedBuild.mockReset().mockResolvedValue({ result: {}, txHash: 'h' });
  mockedToastError.mockReset();
  mockSign.mockReset().mockResolvedValue({});
  mockBroadcast.mockReset().mockResolvedValue(['hash']);
  mockQueue[0] = { elementId: 0 };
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

// `picked` is what the asset step left on the queue item, `typed` the asset
// the wizard's form holds.
const sendPacks = async (
  picked: unknown,
  typed: string,
  packs?: { amount: number; price: number }[],
) => {
  mockQueue[0] = { elementId: 0, collection: picked };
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
  await act(async () => {
    mockForm.current!.setValue('collection', typed);
    mockForm.current!.setValue('packInfo', [{ currencyId: 'klv', packs }]);
  });
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    jest.advanceTimersByTime(0);
  });
};

const builtPacks = () => {
  expect(mockedBuild).toHaveBeenCalledTimes(1);
  const [{ payload }] = mockedBuild.mock.calls[0][0];
  expect(payload.kda).toBeDefined();
  return payload.packInfo.KLV.packs;
};

describe('ITO wizard: the packs it sends', () => {
  it('sends the packs of an NFT collection as they were typed', async () => {
    await sendPacks(NFT, 'NFT-AB12', TWO_PACKS);

    expect(builtPacks()).toEqual(TWO_PACKS);
    expect(mockedToastError).not.toHaveBeenCalled();
  });

  it('still reads the last pack of a token as an open range', async () => {
    await sendPacks(TOKEN, 'TST-AAAA', TWO_PACKS);

    expect(builtPacks()).toEqual([
      { amount: 1, price: 5 },
      { amount: 2, price: 40 },
    ]);
  });

  it.each([
    ['no asset was picked', undefined],
    [
      'another asset was picked',
      { value: 'NFT-CD34', assetId: 'NFT-CD34', isNFT: true },
    ],
  ])(
    'refuses several packs when %s for the asset it holds',
    async (_label, picked) => {
      await sendPacks(picked, 'NFT-AB12', TWO_PACKS);

      expect(mockedToastError).toHaveBeenCalledWith(ITO_ASSET_KIND_UNKNOWN);
      expect(mockedBuild).not.toHaveBeenCalled();
    },
  );

  it('does not take a block without packs for several packs', async () => {
    await sendPacks(undefined, 'NFT-AB12', undefined);

    // It fails further on, on its own missing list.
    expect(mockedToastError).toHaveBeenCalledTimes(1);
    expect(mockedToastError).not.toHaveBeenCalledWith(ITO_ASSET_KIND_UNKNOWN);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends a single pack as typed without knowing the kind of the asset', async () => {
    await sendPacks(undefined, 'NFT-AB12', [{ amount: 10, price: 40 }]);

    expect(builtPacks()).toEqual([{ amount: 10, price: 40 }]);
    expect(mockedToastError).not.toHaveBeenCalled();
  });
});

describe('ITO wizard: closed while its transaction is built', () => {
  // The wizard waits for the build when sendPacks returns.
  const sendWithHeldBuild = async () => {
    let finishBuild: (value: unknown) => void = () => undefined;
    mockedBuild.mockImplementationOnce(
      () => new Promise(resolve => (finishBuild = resolve)),
    );
    await sendPacks(NFT, 'NFT-AB12', TWO_PACKS);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockSign).not.toHaveBeenCalled();
    return () =>
      act(async () => {
        finishBuild({ result: {}, txHash: 'h' });
        jest.advanceTimersByTime(0);
      });
  };

  it('asks the wallet for nothing once the wizard is gone', async () => {
    const finishBuild = await sendWithHeldBuild();
    act(() => root.unmount());

    await finishBuild();

    expect(mockSign).not.toHaveBeenCalled();
    expect(mockBroadcast).not.toHaveBeenCalled();
  });

  it('signs and broadcasts once while the wizard is still open', async () => {
    const finishBuild = await sendWithHeldBuild();

    await finishBuild();

    expect(mockSign).toHaveBeenCalledTimes(1);
    expect(mockBroadcast).toHaveBeenCalledTimes(1);
  });
});
