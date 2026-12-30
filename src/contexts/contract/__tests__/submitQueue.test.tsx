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
const mockSetShowPayloadOpen = jest.fn();
let mockQueue: { elementId: number }[] = [];
let mockWalletMissing = false;
const mockSign = jest.fn();
const mockBroadcast = jest.fn();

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
    wallet: mockWalletMissing
      ? null
      : {
          signTransaction: (...args: unknown[]) => mockSign(...args),
          broadcastTransactions: (...args: unknown[]) => mockBroadcast(...args),
        },
  }),
}));
jest.mock('@/contexts/contract/modals', () => ({
  useModal: () => ({
    setWarningOpen: mockSetWarningOpen,
    setShowPayloadOpen: mockSetShowPayloadOpen,
    warningOpen: true,
    showPayloadOpen: false,
  }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: mockQueue,
    totalFees: 0,
    selectedContractType: 'TransferContract',
  }),
}));
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 0, bandwidthFeeMultiplier: 0 }),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockedBuild = buildTransaction as jest.Mock;
const mockedPrecisionParse = precisionParse as jest.Mock;
const mockedGet = api.get as jest.Mock;
const mockedToastError = toast.error as jest.Mock;

interface IQueuedForm {
  values: Record<string, unknown>;
  // false stands for react-hook-form validation that never calls onSubmit
  delivers: boolean;
  // elementId of the queue item; the index when left out
  id?: number;
}

let context: IContractContext;
let root: Root;
let container: HTMLDivElement;
let forms: IQueuedForm[] = [];
// context.broadcasting at the moment each form received its submit event
let broadcastFlags: boolean[] = [];

const Page: React.FC<{ count: number }> = ({ count }) => {
  context = useContract();
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <form
          key={index}
          onSubmit={event => {
            event.preventDefault();
            broadcastFlags.push(context.broadcasting.current);
            if (forms[index].delivers) {
              context.handleSubmit(
                forms[index].values,
                '',
                'TransferContract',
                forms[index].id ?? index,
              );
            }
          }}
        />
      ))}
      <WarningModal message="" />
    </>
  );
};

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
};

const mount = async (queued: IQueuedForm[], klvBalance = 1000000) => {
  forms = queued;
  mockQueue = queued.map((item, index) => ({ elementId: item.id ?? index }));
  mockedGet.mockImplementation(async ({ route }: { route: string }) =>
    route === 'address/klv1wallet'
      ? { data: { account: { balance: klvBalance, assets: {} } }, error: '' }
      : { data: { assets: [] }, error: '' },
  );
  act(() => {
    root.render(
      <ContractProvider>
        <Page count={queued.length} />
      </ContractProvider>,
    );
  });
  await settle();
};

// The "Broadcast queue" button: requestSubmit on every form in the document.
const broadcast = async () => {
  await act(async () => {
    await context.submitForms();
  });
  await settle();
};

// Enter in a field: the browser submits that one form, not the queue.
const enter = async (index: number) => {
  await act(async () => {
    container.querySelectorAll('form')[index].requestSubmit();
  });
  await settle();
};

const clickButton = async (label: string) => {
  const button = Array.from(container.querySelectorAll('button')).find(
    item => item.textContent === label,
  ) as HTMLButtonElement;
  await act(async () => {
    button.click();
  });
  await settle();
};

const f1 = { amount: 1, receiver: 'klv1first' };
const f2 = { amount: 2, receiver: 'klv1second' };
const f3 = { amount: 3, receiver: 'klv1third' };
const built = (values: Record<string, unknown>) => ({
  type: 0,
  payload: values,
});

beforeEach(() => {
  jest.useFakeTimers();
  mockSetWarningOpen.mockReset();
  mockSetShowPayloadOpen.mockReset();
  mockWalletMissing = false;
  mockSign.mockReset().mockResolvedValue({});
  mockBroadcast.mockReset().mockResolvedValue(['hash']);
  mockedToastError.mockClear();
  broadcastFlags = [];
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  mockedPrecisionParse.mockReset();
  mockedGet.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('a queue submitted through submitForms', () => {
  it('builds [f1, f2] on the retry after only form 1 was delivered', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: false },
    ]);

    await broadcast();
    expect(mockedBuild).not.toHaveBeenCalled();

    forms[1].delivers = true;
    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
  });

  it('builds [f1, f2] on the retry after form 2 failed to parse', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);
    mockedPrecisionParse
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no precision'));

    await broadcast();
    expect(mockedBuild).not.toHaveBeenCalled();

    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
  });

  it('builds the shorter queue after an item was removed between attempts', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
      { values: f3, delivers: false },
    ]);

    await broadcast();
    expect(mockedBuild).not.toHaveBeenCalled();

    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);
    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
  });

  it('builds [f1, f2] on a single attempt with two forms', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);

    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
  });

  it('builds [f1] for a queue of one', async () => {
    await mount([{ values: f1, delivers: true }]);

    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1)]);
  });

  it('builds the same payloads once after "Continue anyway"', async () => {
    const big1 = { amount: 600, receiver: 'klv1first' };
    const big2 = { amount: 600, receiver: 'klv1second' };
    await mount(
      [
        { values: big1, delivers: true },
        { values: big2, delivers: true },
      ],
      1000,
    );

    await broadcast();
    expect(mockSetWarningOpen).toHaveBeenCalledWith(true);
    expect(mockedBuild).not.toHaveBeenCalled();

    await clickButton('Continue anyway');

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(big1), built(big2)]);
  });
});

describe('one send after another', () => {
  it('does not send the earlier payload of a form that fails on the retry', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: false },
    ]);
    await broadcast();

    forms[0].delivers = false;
    forms[1].delivers = true;
    await broadcast();

    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('starts over after a send: one form submitted again builds nothing', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);
    await broadcast();
    expect(mockedBuild).toHaveBeenCalledTimes(1);

    await enter(1);

    expect(mockedBuild).toHaveBeenCalledTimes(1);
  });

  it('sends again once the earlier send has finished', async () => {
    await mount([{ values: f1, delivers: true }]);

    await broadcast();
    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(2);
    expect(mockedBuild.mock.calls[1][0]).toEqual([built(f1)]);
  });

  it('sends once the wallet is back after an attempt without one', async () => {
    mockWalletMissing = true;
    await mount([{ values: f1, delivers: true }]);
    await broadcast();
    expect(mockedBuild).not.toHaveBeenCalled();

    mockWalletMissing = false;
    await mount([{ values: f1, delivers: true }]);
    await broadcast();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1)]);
  });

  it('flags the forms it submits as a broadcast, and only those', async () => {
    await mount([
      { values: f1, delivers: false },
      { values: f2, delivers: false },
    ]);

    await broadcast();
    expect(broadcastFlags).toEqual([true, true]);

    await enter(0);
    expect(broadcastFlags).toEqual([true, true, false]);
  });
});

describe('a form submitted on its own', () => {
  it('builds nothing when form 1 of two is submitted twice', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);

    await enter(0);
    await enter(0);

    expect(mockedBuild).not.toHaveBeenCalled();
  });

  it('builds [f1, f2] in queue order when form 2 is parsed first', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);
    let finishFirst: () => void = () => undefined;
    mockedPrecisionParse.mockImplementationOnce(
      () => new Promise<void>(resolve => (finishFirst = resolve)),
    );

    await broadcast();
    expect(mockedBuild).not.toHaveBeenCalled();
    await act(async () => finishFirst());
    await settle();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
  });

  it('replaces the payload of a form submitted again with a corrected value', async () => {
    const corrected = { amount: 10, receiver: 'klv1first' };
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);

    await enter(0);
    forms[0].values = corrected;
    await enter(0);
    await enter(1);

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(corrected), built(f2)]);
  });

  it('does not send an item that was removed from the queue', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
      { values: f3, delivers: true },
    ]);
    await enter(0);
    await enter(2);
    expect(mockedBuild).not.toHaveBeenCalled();

    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);
    await enter(1);

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
  });

  it('builds [f1] once when the only form is submitted again during the send', async () => {
    await mount([{ values: f1, delivers: true }]);
    let finishBuild: (value: unknown) => void = () => undefined;
    mockedBuild.mockImplementationOnce(
      () => new Promise(resolve => (finishBuild = resolve)),
    );

    await enter(0);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    await enter(0);
    await act(async () => finishBuild({ txHash: 'h', result: {} }));
    await settle();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1)]);
  });

  it('sends a contract submitted without a queue item on its own', async () => {
    await mount([{ values: f1, delivers: false }]);

    await act(async () => {
      await context.handleSubmit(f2, '', 'CreateAssetContract');
    });
    await settle();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f2)]);
  });
});

describe('the payload dialog of a queue', () => {
  it('opens with [f1, f2] only once every form has delivered', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: false },
    ]);
    context.showPayload.current = true;

    await broadcast();
    expect(mockSetShowPayloadOpen).not.toHaveBeenCalled();

    forms[1].delivers = true;
    await broadcast();

    expect(mockSetShowPayloadOpen).toHaveBeenCalledTimes(1);
    expect(context.payload).toEqual([
      { type: 0, payload: f1, metadata: '' },
      { type: 0, payload: f2, metadata: '' },
    ]);
    expect(mockedBuild).not.toHaveBeenCalled();
  });
});

describe('the send lock', () => {
  it.each([
    [
      'the wallet rejects the signature',
      () => mockSign.mockRejectedValueOnce(new Error('rejected by the user')),
    ],
    [
      'the build throws',
      () => mockedBuild.mockRejectedValueOnce(new Error('build failed')),
    ],
  ])('is released when %s: the next send goes out once', async (_, fail) => {
    await mount([{ values: f1, delivers: true }]);
    fail();

    await enter(0);
    expect(mockedToastError).toHaveBeenCalledWith('mapped error');
    expect(mockBroadcast).not.toHaveBeenCalled();
    expect(context.txLoading).toBe(false);

    await enter(0);

    expect(mockBroadcast).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls.at(-1)[0]).toEqual([built(f1)]);
    expect(context.txLoading).toBe(false);
  });

  it('sends a queue once when it is broadcast twice before the forms deliver', async () => {
    await mount([
      { values: f1, delivers: true },
      { values: f2, delivers: true },
    ]);

    await act(async () => {
      context.submitForms();
      context.submitForms();
    });
    await settle();

    expect(broadcastFlags).toEqual([true, true, true, true]);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f1), built(f2)]);
    expect(mockBroadcast).toHaveBeenCalledTimes(1);
  });

  it('sends a contract without a queue item once when it is submitted again during the send', async () => {
    await mount([{ values: f1, delivers: false }]);
    let finishBuild: (value: unknown) => void = () => undefined;
    mockedBuild.mockImplementationOnce(
      () => new Promise(resolve => (finishBuild = resolve)),
    );
    const submitAlone = async (values: Record<string, unknown>) => {
      await act(async () => {
        await context.handleSubmit(values, '', 'CreateAssetContract');
      });
      await settle();
    };

    await submitAlone(f2);
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    await submitAlone(f3);
    await act(async () => finishBuild({ txHash: 'h', result: {} }));
    await settle();

    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedBuild.mock.calls[0][0]).toEqual([built(f2)]);
    expect(mockBroadcast).toHaveBeenCalledTimes(1);
  });

  it('sends a contract without a queue item again once the earlier send has finished', async () => {
    await mount([{ values: f1, delivers: false }]);
    const submitAlone = async (values: Record<string, unknown>) => {
      await act(async () => {
        await context.handleSubmit(values, '', 'CreateAssetContract');
      });
      await settle();
    };

    await submitAlone(f2);
    await submitAlone(f3);

    expect(mockedBuild.mock.calls.map(call => call[0])).toEqual([
      [built(f2)],
      [built(f3)],
    ]);
    expect(mockBroadcast).toHaveBeenCalledTimes(2);
  });
});
