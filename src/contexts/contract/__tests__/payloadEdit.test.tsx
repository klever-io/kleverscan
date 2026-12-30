import { ContractProvider, IContractContext, useContract } from '..';
import { buildTransaction, precisionParse } from '@/components/Contract/utils';
import WarningModal from '@/components/Modals/Warning';
import api from '@/services/api';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockSetWarningOpen = jest.fn();

jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
  getType: jest.fn(() => 0),
  precisionParse: jest.fn(),
}));
jest.mock('@/components/Contract/MultiContract', () => ({
  sumAllRoyaltiesFees: jest.fn(() => ({})),
}));
jest.mock('@/assets/calendar', () => ({ WarningIcon: () => null }));
// The real styles need the theme; the dialog's buttons and handlers stay real.
jest.mock('@/components/Modals/styles', () => {
  const mockReact = jest.requireActual('react');
  const plain = (tag: string) =>
    mockReact.forwardRef(({ children, onClick, onMouseDown }: any, ref: any) =>
      mockReact.createElement(tag, { ref, onClick, onMouseDown }, children),
    );
  return {
    Container: plain('div'),
    Content: plain('div'),
    MessageContent: plain('div'),
    ButtonsRow: plain('div'),
    ButtonContainer: plain('button'),
  };
});
jest.mock('@/utils/contracts', () => ({ contractOptions: [] }));
jest.mock('@/utils/transactionError', () => ({
  mapTransactionError: jest.fn(() => 'mapped error'),
}));
jest.mock('@/utils/gtag', () => ({ gtagEvent: jest.fn() }));
jest.mock('@/utils/multisign/submit', () => ({ submitMultisignTx: jest.fn() }));
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn() },
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ pathname: '/create-transaction' }),
}));
// refetch runs the query function, as react-query does.
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryFn }: { queryFn: () => Promise<unknown> }) => ({
    data: [],
    refetch: async () => ({ data: await queryFn() }),
  }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    extensionInstalled: true,
    walletAddress: 'klv1wallet',
    setOpenDrawer: jest.fn(),
    wallet: {
      signTransaction: jest.fn(async () => ({})),
      broadcastTransactions: jest.fn(async () => ['hash']),
    },
  }),
}));
jest.mock('@/contexts/contract/modals', () => ({
  useModal: () => ({
    setWarningOpen: mockSetWarningOpen,
    setShowPayloadOpen: jest.fn(),
    warningOpen: true,
    showPayloadOpen: false,
  }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: [{ elementId: 0 }],
    totalFees: 0,
    selectedContractType: 'TransferContract',
  }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedBuild = buildTransaction as jest.Mock;
const mockedPrecisionParse = precisionParse as jest.Mock;
const mockedGet = api.get as jest.Mock;
const mockedToastError = toast.error as jest.Mock;

let context: IContractContext;
let root: Root;
let container: HTMLDivElement;

const Page: React.FC = () => {
  context = useContract();
  return <WarningModal message="" />;
};

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};

const BALANCE = 1000;

// Submits with "show payload" on and returns what the payload dialog shows.
const openPayloadDialog = async (amount: number) => {
  context.showPayload.current = true;
  await act(async () => {
    await context.handleSubmit(
      { amount, receiver: 'klv1other' },
      'note',
      'TransferContract',
      0,
    );
  });
  return JSON.stringify(context.payload, null, '\t');
};

// The dialog's Send button: formSend(JSON.parse(payloadText)).
const sendFromDialog = async (payloadText: string) => {
  await act(async () => {
    await context.formSend(JSON.parse(payloadText));
  });
  await settle();
};

const withAmount = (payloadText: string, amount: string) =>
  payloadText.replace(/"amount": [^,\n]+/, `"amount": ${amount}`);

const clickButton = async (label: string) => {
  const button = Array.from(container.querySelectorAll('button')).find(
    item => item.textContent === label,
  ) as HTMLButtonElement;
  await act(async () => {
    button.click();
  });
  await settle();
};

const warned = () => mockSetWarningOpen.mock.calls.length > 0;
const builtAmounts = () =>
  mockedBuild.mock.calls.map(call =>
    call[0].map((item: any) => item.payload.amount),
  );

beforeEach(async () => {
  jest.useFakeTimers();
  mockSetWarningOpen.mockReset();
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedPrecisionParse.mockReset();
  mockedToastError.mockClear();
  mockedGet
    .mockReset()
    .mockImplementation(async ({ route }: { route: string }) =>
      route === 'address/klv1wallet'
        ? { data: { account: { balance: BALANCE, assets: {} } }, error: '' }
        : { data: { assets: [] }, error: '' },
    );
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <ContractProvider>
        <Page />
      </ContractProvider>,
    );
  });
  await settle();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('a payload edited in the payload dialog', () => {
  it('shows the collected payload in the shape formSend takes', async () => {
    const text = await openPayloadDialog(500);
    expect(JSON.parse(text)).toEqual([
      {
        type: 0,
        payload: { amount: 500, receiver: 'klv1other' },
        metadata: 'note',
      },
    ]);
  });

  it('sends the edited amount after "Continue anyway"', async () => {
    const text = await openPayloadDialog(2000);
    await sendFromDialog(withAmount(text, '3000'));
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();

    await clickButton('Continue anyway');

    expect(builtAmounts()).toEqual([[3000]]);
    expect(mockedBuild.mock.calls[0][1]).toEqual([
      Buffer.from('note', 'utf-8').toString('base64'),
    ]);
  });

  it('sends the original amount after "Continue anyway" without an edit', async () => {
    const text = await openPayloadDialog(2000);
    await sendFromDialog(text);
    expect(warned()).toBe(true);

    await clickButton('Continue anyway');

    expect(builtAmounts()).toEqual([[2000]]);
  });

  it('does not warn when the amount was edited down to within the balance', async () => {
    const text = await openPayloadDialog(2000);
    await sendFromDialog(withAmount(text, '500'));
    expect(warned()).toBe(false);
    expect(builtAmounts()).toEqual([[500]]);
  });

  it('warns when the amount was edited up to above the balance', async () => {
    const text = await openPayloadDialog(500);
    await sendFromDialog(withAmount(text, '5000'));
    expect(warned()).toBe(true);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('sends an unedited amount within the balance without a warning', async () => {
    const text = await openPayloadDialog(500);
    await sendFromDialog(text);
    expect(warned()).toBe(false);
    expect(builtAmounts()).toEqual([[500]]);
  });

  it.each([
    ['0', false],
    ['-5', false],
    ['null', false],
    ['"5000"', false],
    ['"abc"', false],
    ['1e999', false],
    ['9007199254740994', true],
  ])('edited amount %s: warning %p, no throw', async (amount, warns) => {
    const text = await openPayloadDialog(2000);
    await sendFromDialog(withAmount(text, amount));
    expect(warned()).toBe(warns);
    expect(mockedBuild).toHaveBeenCalledTimes(warns ? 0 : 1);
  });

  it('rejects an edit that is not a list and builds nothing', async () => {
    await openPayloadDialog(500);
    let error: unknown;
    await act(async () => {
      await context.formSend({} as any).catch(e => (error = e));
    });
    expect(error).toBeInstanceOf(TypeError);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('still sends a valid payload after an edit that was rejected', async () => {
    const text = await openPayloadDialog(500);
    await act(async () => {
      await context.formSend({} as any).catch(() => undefined);
    });

    await sendFromDialog(text);

    expect(builtAmounts()).toEqual([[500]]);
  });
});

describe('an edited entry that lost its metadata', () => {
  const withoutMetadata = (payloadText: string) =>
    JSON.stringify(
      JSON.parse(payloadText).map((entry: Record<string, unknown>) => ({
        type: entry.type,
        payload: entry.payload,
      })),
    );

  it('reports the error, lifts the loading overlay and builds nothing', async () => {
    const text = await openPayloadDialog(500);

    await sendFromDialog(withoutMetadata(text));

    expect(mockedToastError).toHaveBeenCalledWith('mapped error');
    expect(context.txLoading).toBe(false);
    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('still sends a valid payload afterwards, once', async () => {
    const text = await openPayloadDialog(500);
    await sendFromDialog(withoutMetadata(text));

    await sendFromDialog(text);

    expect(builtAmounts()).toEqual([[500]]);
    expect(context.txLoading).toBe(false);
  });

  it('sends the metadata an entry does carry, base64 encoded', async () => {
    const text = await openPayloadDialog(500);

    await sendFromDialog(text.replace('"note"', '"hi"'));

    expect(mockedToastError).not.toHaveBeenCalled();
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][1]).toEqual(['aGk=']);
  });
});
