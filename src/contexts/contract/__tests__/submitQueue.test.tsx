import { ContractProvider, IContractContext, useContract } from '..';
import { buildTransaction, precisionParse } from '@/components/Contract/utils';
import WarningModal from '@/components/Modals/Warning';
import api from '@/services/api';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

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
    queue: [],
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

interface IQueuedForm {
  values: Record<string, unknown>;
  // false stands for react-hook-form validation that never calls onSubmit
  delivers: boolean;
}

let context: IContractContext;
let root: Root;
let container: HTMLDivElement;
let forms: IQueuedForm[] = [];

const Page: React.FC<{ count: number }> = ({ count }) => {
  context = useContract();
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <form
          key={index}
          onSubmit={event => {
            event.preventDefault();
            if (forms[index].delivers) {
              context.handleSubmit(
                forms[index].values,
                '',
                'TransferContract',
                forms.length,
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
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  }
};

const mount = async (queued: IQueuedForm[], klvBalance = 1000000) => {
  forms = queued;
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
  mockSetWarningOpen.mockReset();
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
