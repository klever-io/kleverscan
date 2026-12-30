import { ContractProvider, IContractContext, useContract } from '..';
import { buildTransaction } from '@/components/Contract/utils';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// precisionParse is the real one: it turns null into 0 and scales a key that
// is not there into NaN. Every asset has precision 2 here.
jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(async () => 2),
}));
jest.mock('@/components/Contract/utils', () => ({
  ...jest.requireActual('@/components/Contract/utils'),
  buildTransaction: jest.fn(),
  getType: jest.fn(() => 0),
}));

jest.mock('@/components/Contract/MultiContract', () => ({
  sumAllRoyaltiesFees: jest.fn(() => ({})),
}));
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
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: [], refetch: async () => ({ data: [] }) }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    extensionInstalled: true,
    walletAddress: 'klv1wallet',
    setOpenDrawer: jest.fn(),
    wallet: { signTransaction: jest.fn(), broadcastTransactions: jest.fn() },
  }),
}));
jest.mock('@/contexts/contract/modals', () => ({
  useModal: () => ({
    setWarningOpen: jest.fn(),
    setShowPayloadOpen: jest.fn(),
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

let context: IContractContext;
let root: Root;

const Capture: React.FC = () => {
  context = useContract();
  return null;
};

beforeEach(() => {
  mockedBuild.mockReset().mockResolvedValue({ txHash: 'h', result: {} });
  root = createRoot(document.createElement('div'));
  act(() => {
    root.render(
      <ContractProvider>
        <Capture />
      </ContractProvider>,
    );
  });
  act(() => context.setSenderAccount('klv1wallet'));
});

afterEach(() => {
  act(() => root.unmount());
});

// The payload as it is handed to the node for the one form of the queue.
const send = async (values: any, contractType: string) => {
  await act(async () => {
    await context.handleSubmit(values, '', contractType, 0);
  });
  expect(mockedBuild).toHaveBeenCalledTimes(1);
  return mockedBuild.mock.calls[0][0][0].payload;
};

describe('empty values of a submitted form', () => {
  it('leaves out an empty number that is not scaled', async () => {
    const sent = await send(
      { collection: 'TKN', triggerType: 0, amount: 5, value: NaN },
      'AssetTriggerContract',
    );
    expect(sent).toStrictEqual({ assetId: 'TKN', triggerType: 0, amount: 500 });
  });

  it('leaves out an empty number that scaling would turn into 0', async () => {
    const sent = await send(
      { commission: 5, maxDelegationAmount: NaN },
      'CreateValidatorContract',
    );
    expect(sent).toStrictEqual({ commission: 500 });
  });

  it('leaves out the NaN that scaling makes of a key that is not there', async () => {
    const sent = await send({ commission: 5 }, 'CreateValidatorContract');
    expect(sent).toStrictEqual({ commission: 500 });
  });

  it('sends a typed 0 as 0', async () => {
    const sent = await send(
      { commission: 0, maxDelegationAmount: 0 },
      'CreateValidatorContract',
    );
    expect(sent).toStrictEqual({ commission: 0, maxDelegationAmount: 0 });
  });

  it('keeps a staking object that lost its only number', async () => {
    const sent = await send(
      {
        collection: 'TKN',
        triggerType: 13,
        staking: { minEpochsToClaim: NaN },
      },
      'AssetTriggerContract',
    );
    expect(sent).toStrictEqual({
      assetId: 'TKN',
      triggerType: 13,
      staking: {},
    });
  });

  it('sends a payload without empty values as it always did', async () => {
    const sent = await send(
      {
        collection: 'TKN',
        triggerType: 14,
        receiver: '',
        amount: 1.5,
        royalties: {
          address: 'klv1royalty',
          transferFixed: 0,
          marketFixed: 1,
          marketPercentage: 2.5,
          itoFixed: 0,
          itoPercentage: 10,
          transferPercentage: [{ amount: 1, percentage: 5 }],
          splitRoyalties: { klv1split: { percentITOFixed: 50 } },
        },
        staking: { apr: 3.25, minEpochsToClaim: 0 },
        properties: { canMint: false },
        uris: {},
        tags: [],
      },
      'AssetTriggerContract',
    );
    expect(sent).toStrictEqual({
      assetId: 'TKN',
      triggerType: 14,
      receiver: '',
      amount: 150,
      royalties: {
        address: 'klv1royalty',
        transferFixed: 0,
        marketFixed: 1000000,
        marketPercentage: 250,
        itoFixed: 0,
        itoPercentage: 1000,
        transferPercentage: [{ amount: 100, percentage: 500 }],
        splitRoyalties: { klv1split: { percentITOFixed: 5000 } },
      },
      staking: { apr: 325, minEpochsToClaim: 0 },
      properties: { canMint: false },
      uris: {},
      tags: [],
    });
  });
});
