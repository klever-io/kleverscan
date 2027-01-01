import theme from '@/styles/theme';
import type { ContractInfo } from '@/types/smart-contract';
import { buildTransaction } from '@/components/Contract/utils';
import { MULTISIGN_PENDING_MESSAGE } from '@/utils/multisign';
import { getPrecision } from '@/utils/precisionFunctions';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'util';
import React from 'react';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';

Object.assign(global, { TextEncoder, TextDecoder });
(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockWallet = {
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

jest.mock('react-dom', () => {
  const actual = jest.requireActual('react-dom');
  const client = jest.requireActual('react-dom/client');
  const React = jest.requireActual('react');
  const roots = new Map<
    Element,
    { render: (ui: React.ReactNode) => void; unmount: () => void }
  >();

  return {
    ...actual,
    render: (ui: React.ReactNode, container: Element) => {
      let root = roots.get(container);
      if (!root) {
        root = client.createRoot(container);
        roots.set(container, root);
      }

      React.act(() => {
        root.render(ui);
      });

      return root;
    },
    unmountComponentAtNode: (container: Element) => {
      const root = roots.get(container);
      if (!root) return false;

      React.act(() => {
        root.unmount();
      });

      roots.delete(container);
      return true;
    },
  };
});

// Resolve translations to their English default value (with {{var}} interpolation)
// so assertions can match the rendered copy.
jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | Record<string, unknown>) => {
      if (typeof options === 'string') return options;
      const defaultValue = (options?.defaultValue as string) ?? key;
      if (options && typeof options === 'object') {
        return defaultValue.replace(/\{\{(\w+)\}\}/g, (_m, name) =>
          options[name] != null ? String(options[name]) : `{{${name}}}`,
        );
      }
      return defaultValue;
    },
  }),
}));

jest.mock('react-syntax-highlighter', () => ({}), { virtual: true });
jest.mock('react-syntax-highlighter/dist/cjs/prism-light', () => ({}), {
  virtual: true,
});
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: jest.fn(() => ({ metadata: '', setMetadata: jest.fn() })),
}));
jest.mock('@/contexts/contract', () => ({
  useContract: jest.fn(() => ({
    payload: null,
    formSend: jest.fn(),
    resetFormsData: jest.fn(),
  })),
}));
jest.mock('react-hook-form', () => ({
  useFormContext: jest.fn(() => ({
    handleSubmit: jest.fn(),
    watch: jest.fn(),
    getValues: jest.fn(),
  })),
  useFieldArray: jest.fn(() => ({
    fields: [],
    append: jest.fn(),
    remove: jest.fn(),
    replace: jest.fn(),
  })),
}));
jest.mock('next/router', () => ({
  useRouter: jest.fn(() => ({ query: {} })),
}));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('@/utils/hooks', () => ({
  useDidUpdateEffect: jest.fn(),
}));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: jest.fn(() => 'mainnet'),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: jest.fn(() => ({
    walletAddress: 'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqp7y7p',
    wallet: mockWallet,
  })),
}));
jest.mock('@/components/Contract/utils', () => ({
  buildTransaction: jest.fn(),
}));
jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(),
}));
jest.mock('../WriteResult', () => ({
  __esModule: true,
  default: ({ hash }: { hash: string }) => <div>{hash}</div>,
}));
const mockLookup = jest.fn();
jest.mock('@/services/requests/transaction', () => ({
  __esModule: true,
  default: (hash: string) => mockLookup(hash),
}));
jest.mock('react-toastify', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));
jest.mock('@klever/connect', () => ({
  Transaction: {
    fromTransaction: jest.fn((tx: unknown) => tx),
  },
}));

import { ContractWriteTab } from '../ContractWrite';
import { parseArgument } from '@/components/TransactionForms/CustomForms/SmartContract';
import {
  BYTES_ERROR,
  BYTES_HINT,
  BYTES_PLACEHOLDER,
} from '@/components/TransactionForms/CustomForms/SmartContract/bytesArgument';

const NESTED_BYTES_ERROR =
  'Every bytes value must be hex, for example 0x68656c6c6f';
const NESTED_BYTES_HINT = 'Bytes values as hex, with or without 0x';
const STRUCT_ERROR = 'Enter the struct as JSON, for example {"name": 1}';

const mockBuildTransaction = buildTransaction as jest.Mock;
const mockGetPrecision = getPrecision as jest.Mock;
let consoleErrorSpy: jest.SpyInstance;

const renderWithTheme = (ui: React.ReactElement) =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const buildContractInfo = (abi: Record<string, unknown>): ContractInfo =>
  ({
    id: 1,
    contractAddress:
      'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqp7y7p',
    createdAt: '2026-03-30T00:00:00.000Z',
    updatedAt: '2026-03-30T00:00:00.000Z',
    contractVersions: [
      {
        abi: JSON.stringify(abi),
      },
    ],
  }) as ContractInfo;

beforeAll(() => {
  consoleErrorSpy = jest
    .spyOn(console, 'error')
    .mockImplementation((...args: unknown[]) => {
      const [message] = args;
      if (
        typeof message === 'string' &&
        message.includes('ReactDOMTestUtils.act')
      ) {
        return;
      }
    });
});

afterAll(() => {
  consoleErrorSpy.mockRestore();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetPrecision.mockResolvedValue(6);
  mockBuildTransaction.mockResolvedValue({
    result: { raw: 'unsigned-transaction' },
    txHash: 'fallback-hash',
  });
  mockWallet.signTransaction.mockResolvedValue({
    signed: 'wallet-transaction',
  });
  mockWallet.broadcastTransactions.mockResolvedValue(['wallet-hash']);
});

describe('ContractWriteTab', () => {
  it('reports success and no failure when the wallet hands the call to Multisign', async () => {
    mockWallet.signTransaction.mockRejectedValue(
      new Error('Failed to sign transaction: MULTISIG_PENDING'),
    );
    const contractInfo = buildContractInfo({
      name: 'TestContract',
      constructor: { inputs: [], outputs: [] },
      endpoints: [
        { name: 'claim', mutability: 'mutable', inputs: [], outputs: [] },
      ],
      types: {},
    });

    renderWithTheme(
      <ContractWriteTab
        contractAddress={contractInfo.contractAddress}
        contractInfo={contractInfo}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /claim/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(screen.queryByText(/MULTISIG_PENDING/)).toBeNull();
  });

  describe('a broadcast that fails', () => {
    const MAY_HAVE_BEEN_SENT =
      'The transaction may have been sent. Check your account before sending it again.';

    const write = () => {
      const contractInfo = buildContractInfo({
        name: 'TestContract',
        constructor: { inputs: [], outputs: [] },
        endpoints: [
          { name: 'claim', mutability: 'mutable', inputs: [], outputs: [] },
        ],
        types: {},
      });
      renderWithTheme(
        <ContractWriteTab
          contractAddress={contractInfo.contractAddress}
          contractInfo={contractInfo}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /claim/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Write' }));
    };

    it('says the call may have been sent when no answer came back and its hash is not found', async () => {
      mockWallet.broadcastTransactions.mockRejectedValue(
        new Error('Failed to broadcast transactions: Failed to fetch'),
      );
      mockLookup.mockResolvedValue({ error: 'not found' });

      write();

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(MAY_HAVE_BEEN_SENT),
      );
      expect(mockLookup).toHaveBeenCalledWith('fallback-hash');
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('reports success when no answer came back and its hash is found', async () => {
      mockWallet.broadcastTransactions.mockRejectedValue(
        new Error('Failed to fetch'),
      );
      mockLookup.mockResolvedValue({
        data: { transaction: { hash: 'fallback-hash' } },
      });

      write();

      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('stays a failure when the node refuses the call', async () => {
      mockWallet.broadcastTransactions.mockRejectedValue(
        new Error('Failed to broadcast transactions: invalid signature'),
      );

      write();

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(toast.error).not.toHaveBeenCalledWith(MAY_HAVE_BEEN_SENT);
      expect(mockLookup).not.toHaveBeenCalled();
    });
  });

  it('builds transaction metadata with ABI-encoded arguments', async () => {
    const contractInfo = buildContractInfo({
      name: 'TestContract',
      constructor: { inputs: [], outputs: [] },
      endpoints: [
        {
          name: 'setConfig',
          mutability: 'mutable',
          inputs: [
            { name: 'amount', type: 'u64' },
            { name: 'asset', type: 'TokenIdentifier' },
          ],
          outputs: [],
        },
      ],
      types: {},
    });

    renderWithTheme(
      <ContractWriteTab
        contractAddress={contractInfo.contractAddress}
        contractInfo={contractInfo}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /setConfig/i }));
    fireEvent.change(screen.getByPlaceholderText('u64'), {
      target: { value: '42' },
    });
    fireEvent.change(screen.getByPlaceholderText('TokenIdentifier'), {
      target: { value: 'KLV' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));

    await waitFor(() => {
      expect(mockBuildTransaction).toHaveBeenCalled();
    });

    const [, metadata] = mockBuildTransaction.mock.calls[0];
    const decodedMetadata = Buffer.from(metadata[0], 'base64').toString(
      'utf-8',
    );

    expect(decodedMetadata).toBe('setConfig@2a@4b4c56');
    expect(toast.success).toHaveBeenCalledWith('Transaction sent successfully');
  });
});

describe('ContractWriteTab bytes arguments', () => {
  const openEndpoint = (
    inputs: { name: string; type: string }[],
    types: Record<string, unknown> = {},
  ) => {
    const contractInfo = buildContractInfo({
      name: 'TestContract',
      constructor: { inputs: [], outputs: [] },
      endpoints: [
        { name: 'setData', mutability: 'mutable', inputs, outputs: [] },
      ],
      types,
    });
    renderWithTheme(
      <ContractWriteTab
        contractAddress={contractInfo.contractAddress}
        contractInfo={contractInfo}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /setData/i }));
  };

  const write = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));

  const sentMetadata = async () => {
    await waitFor(() => {
      expect(mockBuildTransaction).toHaveBeenCalled();
    });
    const [, metadata] = mockBuildTransaction.mock.calls[0];
    return Buffer.from(metadata[0], 'base64').toString('utf-8');
  };

  // Lets a send that should not happen reach the wallet before the check.
  const flush = async () => {
    for (let i = 0; i < 5; i++) {
      await React.act(async () => {
        await Promise.resolve();
      });
    }
  };

  it.each([
    ['bytes', 'hello'],
    ['Option<bytes>', 'hello'],
    ['bytes', '0x123'],
    ['bytes', '0xzz'],
  ])('refuses %s holding %s', async (type, value) => {
    openEndpoint([{ name: 'data', type }]);
    fireEvent.change(screen.getByPlaceholderText(BYTES_PLACEHOLDER), {
      target: { value },
    });

    const input = screen.getByPlaceholderText(BYTES_PLACEHOLDER);
    expect(input.parentElement?.textContent).toContain(BYTES_ERROR);

    write();
    await flush();

    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(input.parentElement?.textContent).toContain(BYTES_ERROR);
    expect(toast.error).toHaveBeenCalledWith(`${BYTES_ERROR} (data)`);
    expect(screen.getByRole('button', { name: 'Write' })).toBeEnabled();
  });

  it.each([
    ['with 0x', '0x68656c6c6f'],
    ['without 0x', '68656c6c6f'],
  ])('sends the real bytes of hex %s', async (_label, value) => {
    openEndpoint([{ name: 'data', type: 'bytes' }]);
    const input = screen.getByPlaceholderText(BYTES_PLACEHOLDER);
    fireEvent.change(input, { target: { value } });
    expect(input.parentElement?.textContent).not.toContain(BYTES_ERROR);

    write();

    expect(await sentMetadata()).toBe('setData@68656c6c6f');
    expect(mockWallet.signTransaction).toHaveBeenCalled();
  });

  it('sends the real bytes of an Option<bytes>', async () => {
    openEndpoint([{ name: 'data', type: 'Option<bytes>' }]);
    fireEvent.change(screen.getByPlaceholderText(BYTES_PLACEHOLDER), {
      target: { value: '0x68656c6c6f' },
    });

    write();

    expect(await sentMetadata()).toBe('setData@010000000568656c6c6f');
  });

  it('still sends plain text in an argument that is not bytes', async () => {
    openEndpoint([{ name: 'note', type: 'ManagedBuffer' }]);
    fireEvent.change(screen.getByPlaceholderText('ManagedBuffer'), {
      target: { value: 'hello' },
    });
    expect(screen.queryByText(BYTES_ERROR)).toBeNull();

    write();

    expect(await sentMetadata()).toBe('setData@68656c6c6f');
  });

  it('refuses the whole send when one of several arguments is bad bytes', async () => {
    openEndpoint([
      { name: 'note', type: 'ManagedBuffer' },
      { name: 'data', type: 'bytes' },
    ]);
    fireEvent.change(screen.getByPlaceholderText('ManagedBuffer'), {
      target: { value: 'hello' },
    });
    fireEvent.change(screen.getByPlaceholderText(BYTES_PLACEHOLDER), {
      target: { value: 'hello' },
    });

    write();
    await flush();

    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
  });

  it('shows the hint on bytes arguments only', () => {
    openEndpoint([
      { name: 'data', type: 'bytes' },
      { name: 'maybe', type: 'Option<bytes>' },
      { name: 'note', type: 'ManagedBuffer' },
      { name: 'amount', type: 'u64' },
    ]);

    const bytesInputs = screen.getAllByPlaceholderText(BYTES_PLACEHOLDER);
    expect(bytesInputs).toHaveLength(2);
    bytesInputs.forEach(input =>
      expect(input.parentElement?.textContent).toContain(BYTES_HINT),
    );
    expect(screen.getAllByText(BYTES_HINT)).toHaveLength(2);
    ['ManagedBuffer', 'u64'].forEach(placeholder =>
      expect(
        screen.getByPlaceholderText(placeholder).parentElement?.textContent,
      ).not.toContain(BYTES_HINT),
    );
  });

  const STRUCT = {
    S: {
      type: 'struct',
      fields: [
        { name: 'b', type: 'bytes' },
        { name: 'n', type: 'u32' },
      ],
    },
  };

  it.each([
    ['List<bytes>', '["hello"]'],
    ['List<bytes>', '["0x686"]'],
    ['List<bytes>', '[5]'],
    ['Option<List<bytes>>', '["hello"]'],
    ['List<S>', '[{"b":"hello","n":1}]'],
  ])('refuses %s holding %s', async (type, value) => {
    openEndpoint([{ name: 'data', type }], STRUCT);
    const input = screen.getByPlaceholderText(type);
    expect(input.parentElement?.textContent).toContain(NESTED_BYTES_HINT);

    fireEvent.change(input, { target: { value } });
    expect(input.parentElement?.textContent).toContain(NESTED_BYTES_ERROR);
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);

    write();
    await flush();

    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(`${NESTED_BYTES_ERROR} (data)`);
    expect(screen.getByRole('button', { name: 'Write' })).toBeEnabled();
  });

  it.each([
    ['List<bytes>', '["0x6869"]', '000000026869'],
    ['List<bytes>', '["6869", "6869"]', '000000026869000000026869'],
    ['Option<List<bytes>>', '["0x6869"]', '0100000001000000026869'],
    ['List<S>', '[{"b":"0x6869","n":1}]', '00000002686900000001'],
  ])('sends the real bytes of %s holding %s', async (type, value, data) => {
    openEndpoint([{ name: 'data', type }], STRUCT);
    const input = screen.getByPlaceholderText(type);
    fireEvent.change(input, { target: { value } });
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_ERROR);
    expect(input.parentElement?.textContent).toContain(NESTED_BYTES_HINT);

    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
    expect(mockWallet.signTransaction).toHaveBeenCalled();
  });

  it('refuses the whole send when one of several lists holds plain text', async () => {
    openEndpoint([
      { name: 'good', type: 'List<bytes>' },
      { name: 'bad', type: 'Option<List<bytes>>' },
    ]);
    fireEvent.change(screen.getByPlaceholderText('List<bytes>'), {
      target: { value: '["6869"]' },
    });
    fireEvent.change(screen.getByPlaceholderText('Option<List<bytes>>'), {
      target: { value: '["hello"]' },
    });

    write();
    await flush();

    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(`${NESTED_BYTES_ERROR} (bad)`);
  });

  it.each([
    ['List<u32>', '[1,2]', '0000000100000002'],
    ['List<ManagedBuffer>', '["hello"]', '0000000568656c6c6f'],
  ])(
    'has no hint and no rule for %s, sent as before',
    async (type, value, data) => {
      openEndpoint([{ name: 'data', type }], STRUCT);
      const input = screen.getByPlaceholderText(type);
      expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);

      fireEvent.change(input, { target: { value } });
      expect(input.parentElement?.textContent).not.toContain(
        NESTED_BYTES_ERROR,
      );
      expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);

      write();

      expect(await sentMetadata()).toBe(`setData@${data}`);
    },
  );

  it('treats bytes under two options as one hex value', async () => {
    openEndpoint([{ name: 'data', type: 'Option<Option<bytes>>' }]);
    const input = screen.getByPlaceholderText(BYTES_PLACEHOLDER);
    expect(input.parentElement?.textContent).toContain(BYTES_HINT);

    fireEvent.change(input, { target: { value: 'hello' } });
    expect(input.parentElement?.textContent).toContain(BYTES_ERROR);
    write();
    await flush();
    expect(mockBuildTransaction).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '0x6869' } });
    write();

    expect(await sentMetadata()).toBe('setData@0101000000026869');
  });

  const TYPES = {
    ...STRUCT,
    P: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u32' },
        { name: 's', type: 'ManagedBuffer' },
      ],
    },
    N: {
      type: 'struct',
      fields: [
        { name: 'x', type: 'u64' },
        { name: 'y', type: 'u64' },
      ],
    },
    E: { type: 'enum', variants: [{ name: 'A', discriminant: 0 }] },
    String: { type: 'struct', fields: [{ name: 'b', type: 'bytes' }] },
  };
  const P_PLACEHOLDER = '{"n": u32, "s": ManagedBuffer}';
  const S_PLACEHOLDER = '{"b": bytes, "n": u32}';
  const N_PLACEHOLDER = '{"x": u64, "y": u64}';

  it('shows an empty struct as the placeholder of a struct without a list of fields', () => {
    openEndpoint([{ name: 'data', type: 'Bare' }], {
      Bare: { type: 'struct' },
    } as never);

    expect(screen.getByPlaceholderText('{}')).toBeInTheDocument();
  });

  it('sends a struct as the Create Transaction form encodes it', async () => {
    const value = '{"n":1,"s":"x"}';
    openEndpoint([{ name: 'data', type: 'P' }], TYPES);
    const input = screen.getByPlaceholderText(P_PLACEHOLDER);
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);
    fireEvent.change(input, { target: { value } });

    write();

    const sent = await sentMetadata();
    expect(sent).toBe('setData@000000010000000178');
    expect(sent).toBe(
      `setData@${parseArgument(value, 'P', { types: TYPES }, 'struct')}`,
    );
  });

  it.each([['not json'], ['{"n":1'], ['5'], ['null'], ['[1]'], ['"x"']])(
    'refuses a struct holding %s',
    async value => {
      openEndpoint([{ name: 'data', type: 'P' }], TYPES);
      fireEvent.change(screen.getByPlaceholderText(P_PLACEHOLDER), {
        target: { value },
      });

      write();
      await flush();

      expect(mockBuildTransaction).not.toHaveBeenCalled();
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(`${STRUCT_ERROR} (data)`);
      expect(screen.getByText(`${STRUCT_ERROR} (data)`)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Write' })).toBeEnabled();
    },
  );

  it.each([
    ['hex', '{"b":"0x6869","n":1}'],
    ['hex without 0x', '{"b":"6869","n":1}'],
    ['byte numbers', '{"b":[104,105],"n":1}'],
  ])('sends the real bytes of a struct holding %s', async (_label, value) => {
    openEndpoint([{ name: 'data', type: 'S' }], TYPES);
    const input = screen.getByPlaceholderText(S_PLACEHOLDER);
    expect(input.parentElement?.textContent).toContain(NESTED_BYTES_HINT);
    fireEvent.change(input, { target: { value } });
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_ERROR);

    write();

    expect(await sentMetadata()).toBe('setData@00000002686900000001');
  });

  it.each([
    ['text', '{"b":"hello","n":1}'],
    ['a number above a byte', '{"b":[256],"n":1}'],
  ])(
    'refuses a struct with a bytes field holding %s',
    async (_label, value) => {
      openEndpoint([{ name: 'data', type: 'S' }], TYPES);
      const input = screen.getByPlaceholderText(S_PLACEHOLDER);
      fireEvent.change(input, { target: { value } });
      expect(input.parentElement?.textContent).toContain(NESTED_BYTES_ERROR);

      write();
      await flush();

      expect(mockBuildTransaction).not.toHaveBeenCalled();
      expect(mockWallet.signTransaction).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(`${NESTED_BYTES_ERROR} (data)`);
    },
  );

  it('names the JSON error for a struct with a bytes field that is not JSON', async () => {
    openEndpoint([{ name: 'data', type: 'S' }], TYPES);
    fireEvent.change(screen.getByPlaceholderText(S_PLACEHOLDER), {
      target: { value: 'not json' },
    });

    write();
    await flush();

    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(`${STRUCT_ERROR} (data)`);
  });

  const refused = async (message: string) => {
    write();
    await flush();

    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
    expect(mockWallet.broadcastTransactions).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Write' })).toBeEnabled();
  };

  it.each([
    ['P', '{"s":"x"}', P_PLACEHOLDER, 'Missing field "n" in P'],
    ['N', '{"x":1,"Y":2}', N_PLACEHOLDER, 'Unknown field "Y" in N'],
    ['P', '{"n":1,"s":"x","z":1}', P_PLACEHOLDER, 'Unknown field "z" in P'],
    ['Option<P>', '{"s":"x"}', P_PLACEHOLDER, 'Missing field "n" in P'],
    ['Option<N>', '{"x":1,"Y":2}', N_PLACEHOLDER, 'Unknown field "Y" in N'],
  ])(
    'refuses %s holding %s and sends nothing',
    async (type, value, placeholder, message) => {
      openEndpoint([{ name: 'data', type }], TYPES);
      fireEvent.change(screen.getByPlaceholderText(placeholder), {
        target: { value },
      });

      await refused(`${message} (data)`);
    },
  );

  it('sends a complete struct as before', async () => {
    openEndpoint(
      [
        { name: 'point', type: 'P' },
        { name: 'pair', type: 'N' },
      ],
      TYPES,
    );
    fireEvent.change(screen.getByPlaceholderText(P_PLACEHOLDER), {
      target: { value: '{"n":1,"s":"x"}' },
    });
    fireEvent.change(screen.getByPlaceholderText(N_PLACEHOLDER), {
      target: { value: '{"x":1,"y":2}' },
    });

    write();

    expect(await sentMetadata()).toBe(
      'setData@000000010000000178@00000000000000010000000000000002',
    );
  });

  // Without the rule each of these went out with a field or an item missing.
  it.each([
    ['P', '{"n":null,"s":"x"}', 'Could not encode field "n" in P'],
    ['P', '{"n":"1,5","s":"x"}', 'Could not encode field "n" in P'],
    ['P', '{"n":"abc","s":"x"}', 'Could not encode field "n" in P'],
    ['Option<P>', '{"n":null,"s":"x"}', 'Could not encode field "n" in P'],
    ['List<P>', '[{"n":1}]', 'Missing field "s" in P'],
    ['List<P>', '[{"n":1,"s":"x"},{"N":2,"s":"y"}]', 'Unknown field "N" in P'],
    [
      'List<P>',
      '[{"n":1,"s":"x"},{"n":"abc","s":"y"}]',
      'Could not encode field "n" in item 2 of List<P>',
    ],
    ['List<P>', '[[1,"x"]]', 'Could not encode item 1 of List<P>'],
    [
      'Option<List<P>>',
      '[{"n":null,"s":"x"}]',
      'Could not encode field "n" in item 1 of Option<List<P>>',
    ],
  ])(
    'refuses %s holding %s that does not encode and sends nothing',
    async (type, value, message) => {
      openEndpoint([{ name: 'data', type }], TYPES);
      fireEvent.change(screen.getByRole('textbox'), { target: { value } });

      await refused(`${message} (data)`);
    },
  );

  it('sends a list of complete structs and a number given as text', async () => {
    openEndpoint(
      [
        { name: 'point', type: 'P' },
        { name: 'list', type: 'List<P>' },
      ],
      TYPES,
    );
    fireEvent.change(screen.getByPlaceholderText(P_PLACEHOLDER), {
      target: { value: '{"n":"1","s":"x"}' },
    });
    fireEvent.change(screen.getByPlaceholderText('List<P>'), {
      target: { value: '[{"n":1,"s":"x"},{"n":2,"s":""}]' },
    });

    write();

    expect(await sentMetadata()).toBe(
      'setData@000000010000000178@0000000100000001780000000200000000',
    );
  });

  it('names the first argument with a bad struct, after the JSON rule', async () => {
    openEndpoint(
      [
        { name: 'point', type: 'P' },
        { name: 'pair', type: 'N' },
      ],
      TYPES,
    );
    const point = screen.getByPlaceholderText(P_PLACEHOLDER);
    const pair = screen.getByPlaceholderText(N_PLACEHOLDER);
    fireEvent.change(point, { target: { value: '{"s":"x"}' } });
    fireEvent.change(pair, { target: { value: 'not json' } });
    await refused(`${STRUCT_ERROR} (pair)`);

    jest.clearAllMocks();
    fireEvent.change(pair, { target: { value: '{"x":1}' } });
    await refused('Missing field "n" in P (point)');

    jest.clearAllMocks();
    fireEvent.change(point, { target: { value: '{"n":1,"s":"x"}' } });
    await refused('Missing field "y" in N (pair)');
  });

  it('names a missing field before the bytes rule and keeps the bytes rule', async () => {
    openEndpoint([{ name: 'data', type: 'S' }], TYPES);
    const input = screen.getByPlaceholderText(S_PLACEHOLDER);
    fireEvent.change(input, { target: { value: '{"n":1}' } });
    await refused('Missing field "b" in S (data)');

    jest.clearAllMocks();
    fireEvent.change(input, { target: { value: '{"b":"hello"}' } });
    await refused('Missing field "n" in S (data)');

    jest.clearAllMocks();
    fireEvent.change(input, { target: { value: '{"b":"hello","n":1}' } });
    await refused(`${NESTED_BYTES_ERROR} (data)`);
  });

  it('sends a present Option<Struct> with its option prefix, as the form does', async () => {
    const value = '{"n":1,"s":"x"}';
    openEndpoint([{ name: 'data', type: 'Option<P>' }], TYPES);
    const input = screen.getByPlaceholderText(P_PLACEHOLDER);
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);
    fireEvent.change(input, { target: { value } });

    write();

    const sent = await sentMetadata();
    expect(sent).toBe('setData@01000000010000000178');
    expect(sent).toBe(
      `setData@${parseArgument(value, 'Option<P>', { types: TYPES }, 'P')}`,
    );
  });

  it('sends the real bytes of a present Option<Struct>', async () => {
    openEndpoint([{ name: 'data', type: 'Option<S>' }], TYPES);
    const input = screen.getByPlaceholderText(S_PLACEHOLDER);
    expect(input.parentElement?.textContent).toContain(NESTED_BYTES_HINT);
    fireEvent.change(input, { target: { value: '{"b":"0x6869","n":1}' } });

    write();

    expect(await sentMetadata()).toBe('setData@0100000002686900000001');
  });

  it('holds the bytes of an Option<Struct> to the bytes rule', async () => {
    openEndpoint([{ name: 'data', type: 'Option<S>' }], TYPES);
    const input = screen.getByPlaceholderText(S_PLACEHOLDER);
    fireEvent.change(input, { target: { value: '{"b":"hello","n":1}' } });
    expect(input.parentElement?.textContent).toContain(NESTED_BYTES_ERROR);

    await refused(`${NESTED_BYTES_ERROR} (data)`);
  });

  it.each([['not json'], ['null'], ['5'], ['[1]']])(
    'refuses an Option<Struct> holding %s',
    async value => {
      openEndpoint([{ name: 'data', type: 'Option<P>' }], TYPES);
      fireEvent.change(screen.getByPlaceholderText(P_PLACEHOLDER), {
        target: { value },
      });

      await refused(`${STRUCT_ERROR} (data)`);
    },
  );

  // The write tab asks for every argument: an empty optional one is not sent.
  it.each([
    ['Option<P>', P_PLACEHOLDER],
    ['Option<bytes>', BYTES_PLACEHOLDER],
    ['Option<u64>', 'Option<u64>'],
  ])(
    'asks for an empty %s as for any empty argument',
    async (type, placeholder) => {
      openEndpoint([{ name: 'data', type }], TYPES);
      expect(screen.getByPlaceholderText(placeholder)).toHaveValue('');

      await refused('Missing required arguments: data');
    },
  );

  // The form reads these by their own type, not as a struct: sent as before.
  it.each([
    ['E', '0', '00'],
    ['hex', '0x6869', '6869'],
    ['String', 'hello', '68656c6c6f'],
    ['u64', '42', '2a'],
    ['bool', 'true', '01'],
  ])('sends %s holding %s as before', async (type, value, data) => {
    openEndpoint([{ name: 'data', type }], TYPES);
    const input = screen.getByPlaceholderText(type);
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);
    fireEvent.change(input, { target: { value } });

    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
  });

  const LIST_ERROR = 'Enter the list as JSON, for example [1, 2]';
  const UNSUPPORTED = 'This argument type cannot be sent from this form yet';
  const BOOL_ERROR = 'Enter true or false';
  const ADDRESS_ERROR = 'Enter a valid Klever address';
  const ZERO_ADDRESS =
    'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
  const MORE = {
    ...STRUCT,
    P: TYPES.P,
    F: {
      type: 'struct',
      fields: [
        { name: 'flag', type: 'bool' },
        { name: 's', type: 'ManagedBuffer' },
      ],
    },
    W: {
      type: 'struct',
      fields: [
        { name: 'f', type: 'F' },
        { name: 'flags', type: 'List<bool>' },
      ],
    },
    Mode: {
      type: 'enum',
      variants: [
        { name: 'Off', discriminant: 0 },
        { name: 'On', discriminant: 1 },
      ],
    },
  };

  const fill = (type: string, value: string) => {
    openEndpoint([{ name: 'data', type }], MORE);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value } });
    return input;
  };

  it.each([
    ['bool', 'true', '01'],
    ['bool', ' TRUE ', '01'],
    ['bool', '1', '01'],
    ['bool', 'false', '00'],
    ['bool', 'False', '00'],
    ['bool', '0', '00'],
    ['Option<bool>', 'true', '0101'],
    ['Option<bool>', 'false', '0100'],
    ['Option<Option<bool>>', 'false', '010100'],
  ])('sends %s holding "%s" as %s', async (type, value, data) => {
    fill(type, value);
    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
  });

  it.each([
    ['bool', 'yes'],
    ['bool', '2'],
    ['bool', 'truee'],
    ['Option<bool>', 'no'],
  ])('refuses %s holding "%s" and sends nothing', async (type, value) => {
    fill(type, value);

    await refused(`${BOOL_ERROR} (data)`);
  });

  it.each([
    [
      'F',
      '{"flag":"false","s":"x"}',
      'Field "flag" in F must be true or false',
    ],
    ['F', '{"flag":2,"s":"x"}', 'Field "flag" in F must be true or false'],
    ['F', '{"flag":true,"s":{"x":1}}', 'Field "s" in F must be text in quotes'],
    ['F', '{"flag":true,"s":5}', 'Field "s" in F must be text in quotes'],
    [
      'Option<F>',
      '{"flag":"true","s":"x"}',
      'Field "flag" in F must be true or false',
    ],
    [
      'W',
      '{"f":{"flag":"false","s":"x"},"flags":[]}',
      'Field "flag" in F must be true or false',
    ],
    [
      'W',
      '{"f":{"flag":false,"s":"x"},"flags":["false"]}',
      'Field "flags" in W must be true or false',
    ],
    ['W', '{"f":"x","flags":[]}', 'Could not encode field "f" in W'],
    [
      'W',
      '{"f":{"flag":false,"s":"x"},"flags":{"0":true}}',
      'Could not encode field "flags" in W',
    ],
    [
      'List<F>',
      '[{"flag":"false","s":"x"}]',
      'Field "flag" in item 1 of List<F> must be true or false',
    ],
    [
      'List<bool>',
      '[true,"false"]',
      'Item 2 of List<bool> must be true or false',
    ],
    [
      'List<ManagedBuffer>',
      '[{"x":1}]',
      'Item 1 of List<ManagedBuffer> must be text in quotes',
    ],
  ])(
    'refuses %s holding %s of the wrong JSON type and sends nothing',
    async (type, value, message) => {
      fill(type, value);

      await refused(`${message} (data)`);
    },
  );

  it.each([
    ['F', '{"flag":false,"s":"x"}', '000000000178'],
    ['F', '{"flag":true,"s":""}', '0100000000'],
    [
      'W',
      '{"f":{"flag":true,"s":"x"},"flags":[true,false]}',
      '010000000178000000020100',
    ],
    ['List<F>', '[{"flag":false,"s":"x"}]', '000000000178'],
    ['List<bool>', '[true,false]', '0100'],
  ])(
    'sends %s holding %s of the right JSON types',
    async (type, value, data) => {
      fill(type, value);
      write();

      expect(await sentMetadata()).toBe(`setData@${data}`);
    },
  );

  // Without the rule each of these went out as an empty argument.
  it.each([
    ['u64', 'abc', 'a whole number from 0 to 18446744073709551615 (u64)'],
    ['u64', '1.5', 'a whole number from 0 to 18446744073709551615 (u64)'],
    ['u64', '-1', 'a whole number from 0 to 18446744073709551615 (u64)'],
    ['u8', '300', 'a whole number from 0 to 255 (u8)'],
    ['BigUint', '-5', 'a whole number, not negative (BigUint)'],
  ])(
    'refuses %s holding %s that is no number of its type and sends nothing',
    async (type, value, wanted) => {
      fill(type, value);

      await refused(`This value must be ${wanted} (data)`);
    },
  );

  it.each([
    ['Mode', 'Maybe'],
    ['Unknown', '{"n":1}'],
    ['Option<Unknown>', '{"n":1}'],
  ])(
    'refuses %s holding %s that does not encode and sends nothing',
    async (type, value) => {
      fill(type, value);

      await refused(`Could not encode this value as ${type} (data)`);
    },
  );

  it.each([
    ['Address', 'klv1xyz'],
    ['Address', 'not an address'],
    ['Option<Address>', 'klv1xyz'],
  ])('refuses %s holding %s and sends nothing', async (type, value) => {
    fill(type, value);

    await refused(`${ADDRESS_ERROR} (data)`);
  });

  it.each([
    ['u64', '5', '05'],
    ['u8', '255', 'ff'],
    ['BigUint', '0', '00'],
    ['bytes', '0x', ''],
    ['Address', ZERO_ADDRESS, '0'.repeat(64)],
    ['Option<Address>', ZERO_ADDRESS, `01${'0'.repeat(64)}`],
    ['Mode', 'On', '01'],
    ['Mode', 'Off', '00'],
    ['Mode', ' On ', '01'],
    ['Mode', '1', '01'],
  ])('sends %s holding %s as %s', async (type, value, data) => {
    fill(type, value);
    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
  });

  // Without the rule each of these went out as an empty argument.
  it.each([
    ['List<u64>', '1,2,3'],
    ['List<u64>', '5'],
    ['List<u64>', '[1,2'],
    ['Option<List<u64>>', '5'],
    ['List<P>', '{"n":1,"s":"x"}'],
    ['List<S>', '{"b":"0x68","n":1}'],
    ['List<bytes>', '0x6869'],
  ])(
    'refuses %s holding %s, which is no JSON list, and sends nothing',
    async (type, value) => {
      const input = fill(type, value);
      expect(input.parentElement?.textContent).not.toContain(
        NESTED_BYTES_ERROR,
      );

      await refused(`${LIST_ERROR} (data)`);
    },
  );

  it('refuses a list item that does not encode and sends nothing', async () => {
    fill('List<u64>', '["a",1]');

    await refused('Could not encode item 1 of List<u64> (data)');
  });

  it.each([
    ['List<u64>', '[1,2]', '00000000000000010000000000000002'],
    ['List<u64>', '[]', ''],
    ['Option<List<u64>>', '[]', '0100000000'],
    ['Option<List<u64>>', '[7]', '01000000010000000000000007'],
  ])('sends %s holding %s as %s', async (type, value, data) => {
    fill(type, value);
    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
  });

  // Each of these passed every rule and went out as a count without items.
  it.each([
    ['List<List<bytes>>', '[["6869"]]'],
    ['List<List<bytes>>', '[["hello"]]'],
    ['List<Vec<u8>>', '["6869"]'],
    ['List<Option<bytes>>', '["6869"]'],
    ['List<List<u64>>', '[[1]]'],
    ['Option<List<List<u64>>>', '[[1]]'],
    ['tuple<u8,u16>', '[1,2]'],
  ])('refuses %s holding %s and sends nothing', async (type, value) => {
    const input = fill(type, value);
    expect(input.parentElement?.textContent).not.toContain(NESTED_BYTES_HINT);

    await refused(`${UNSUPPORTED} (data)`);
  });

  it.each([
    ['i8', '200', 'This value must be a whole number from -128 to 127 (i8)'],
    ['i8', '-200', 'This value must be a whole number from -128 to 127 (i8)'],
    [
      'Option<u8>',
      '300',
      'This value must be a whole number from 0 to 255 (u8)',
    ],
    ['u16', '1.5', 'This value must be a whole number from 0 to 65535 (u16)'],
    [
      'List<u8>',
      '[1,300]',
      'Item 2 of List<u8> must be a whole number from 0 to 255 (u8)',
    ],
  ])(
    'refuses %s holding %s, outside its type, and sends nothing',
    async (type, value, message) => {
      fill(type, value);

      await refused(`${message} (data)`);
    },
  );

  it.each([
    ['i8', '-5', 'fb'],
    ['i8', '127', '7f'],
    ['Option<i64>', '-1', '01ffffffffffffffff'],
    ['Option<Mode>', 'On', '0101'],
    ['List<i8>', '[-128,127]', '807f'],
  ])(
    'sends %s holding %s, inside its type, as %s',
    async (type, value, data) => {
      fill(type, value);
      write();

      expect(await sentMetadata()).toBe(`setData@${data}`);
    },
  );

  // Each of these passed every rule and went out as another value.
  it.each([
    ['variadic<u64>', '[5]'],
    ['variadic<bool>', '[false]'],
    ['variadic<String>', '["a","b"]'],
    ['variadic<bytes>', '["6869"]'],
    ['multi<bytes,u32>', '["6869",1]'],
  ])('refuses %s holding %s and sends nothing', async (type, value) => {
    fill(type, value);

    await refused(`${UNSUPPORTED} (data)`);
  });

  it('sends a call without the values of a variadic left empty', async () => {
    openEndpoint(
      [
        { name: 'count', type: 'u8' },
        { name: 'ids', type: 'variadic<u64>' },
      ],
      MORE,
    );
    fireEvent.change(screen.getByPlaceholderText('u8'), {
      target: { value: '5' },
    });
    write();

    expect(await sentMetadata()).toBe('setData@05');
  });

  it('still asks for an argument that is no variadic', async () => {
    openEndpoint(
      [
        { name: 'count', type: 'u8' },
        { name: 'ids', type: 'variadic<u64>' },
      ],
      MORE,
    );

    await refused('Missing required arguments: count');
  });

  it.each([
    ['i16', '200', 'i16'],
    ['i32', '32768', 'i32'],
    ['i64', '128', 'i64'],
    ['BigInt', '128', 'BigInt'],
    ['Option<BigInt>', '255', 'BigInt'],
  ])(
    'refuses %s holding %s, which would read as a negative number',
    async (type, value, name) => {
      fill(type, value);

      await refused(
        `This value cannot be sent as ${name} from this form yet (data)`,
      );
    },
  );

  it.each([
    ['i16', '100', '64'],
    ['i16', '256', '0100'],
    ['i16', '-200', 'ff38'],
    ['i64', '-1', 'ffffffffffffffff'],
    ['BigInt', '127', '7f'],
    ['Option<i16>', '200', '0100c8'],
    ['u16', '200', 'c8'],
    ['u64', '18446744073709551615', 'ffffffffffffffff'],
    ['BigUint', '1000000000000000001', '0de0b6b3a7640001'],
  ])('sends %s holding %s exactly, as %s', async (type, value, data) => {
    fill(type, value);
    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
  });

  it.each([
    ['List<u64>', '[1000000000000000001]', '1000000000000000001'],
    ['List<F>', '[{"flag":true,"s":"x","n":1e21}]', '1e21'],
    ['F', '{"flag":true,"s":"x","n":12345678901234567}', '12345678901234567'],
  ])(
    'refuses %s holding %s, a number that loses digits',
    async (type, value, token) => {
      fill(type, value);

      await refused(
        `Put ${token} in quotes: a number this long loses digits (data)`,
      );
    },
  );

  it.each([
    ['List<u64>', '["1000000000000000001"]', '0de0b6b3a7640001'],
    [
      'List<ManagedBuffer>',
      '["12345678901234567"]',
      `00000011${Buffer.from('12345678901234567').toString('hex')}`,
    ],
    ['List<bool>', '[0,1]', '0001'],
    ['F', '{"flag":1,"s":"x"}', '010000000178'],
    ['F', '{"flag":0,"s":"x"}', '000000000178'],
    ['List<Mode>', '[1,"Off"]', '0100'],
    ['Option<Mode>', '1', '0101'],
  ])('sends %s holding %s as %s', async (type, value, data) => {
    fill(type, value);
    write();

    expect(await sentMetadata()).toBe(`setData@${data}`);
  });

  it.each([
    ['Mode', '5', 'This value is not a variant of Mode'],
    ['Option<Mode>', '2', 'This value is not a variant of Mode'],
    ['List<Mode>', '[7]', 'Item 1 of List<Mode> is not a variant of Mode'],
  ])(
    'refuses %s holding %s, the number of no variant',
    async (type, value, message) => {
      fill(type, value);

      await refused(`${message} (data)`);
    },
  );
});

describe('ContractWriteTab review repairs', () => {
  type Input = { name: string; type: string };

  const open = (
    inputs: Input[],
    types: Record<string, unknown> = {},
    payableInTokens?: string[],
  ) => {
    const contractInfo = buildContractInfo({
      name: 'TestContract',
      constructor: { inputs: [], outputs: [] },
      endpoints: [
        {
          name: 'setData',
          mutability: 'mutable',
          inputs,
          outputs: [],
          payableInTokens,
        },
      ],
      types,
    });
    renderWithTheme(
      <ContractWriteTab
        contractAddress={contractInfo.contractAddress}
        contractInfo={contractInfo}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /setData/i }));
  };

  const fill = (placeholder: string, value: string) =>
    fireEvent.change(screen.getByPlaceholderText(placeholder), {
      target: { value },
    });

  // The argument boxes in the order of the inputs.
  const enter = (index: number, value: string) =>
    fireEvent.change(screen.getAllByRole('textbox')[index], {
      target: { value },
    });

  const write = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));

  const flush = async () => {
    for (let i = 0; i < 5; i++) {
      await React.act(async () => {
        await Promise.resolve();
      });
    }
  };

  const sent = async () => {
    await waitFor(() => {
      expect(mockBuildTransaction).toHaveBeenCalled();
    });
    const [contracts, metadata] = mockBuildTransaction.mock.calls[0];
    return {
      data: Buffer.from(metadata[0], 'base64').toString('utf-8'),
      callValue: contracts[0].payload.callValue,
    };
  };

  const refused = async (message: string) => {
    write();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    await flush();
    expect(mockBuildTransaction).not.toHaveBeenCalled();
    expect(mockWallet.signTransaction).not.toHaveBeenCalled();
  };

  const TYPES = {
    Token: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u8' },
        { name: 'kind', type: 'KdaTokenType' },
      ],
    },
    Action: {
      type: 'enum',
      variants: [
        { name: 'None', discriminant: 0 },
        {
          name: 'Pay',
          discriminant: 1,
          fields: [{ name: 'amount', type: 'u64' }],
        },
      ],
    },
    Holder: { type: 'struct', fields: [{ name: 'a', type: 'Action' }] },
  };
  const OPTIONAL_ERROR =
    'Leave this empty: a value for an optional argument cannot be sent from this form yet';
  const TOKEN_TYPE_ERROR =
    'A KdaTokenType inside a struct, a list or an Option cannot be sent from this form yet';
  const TOKEN_TYPE_ENUM_ERROR =
    'A KdaTokenType can only be sent with an ABI that describes it as an enum';
  const WITH_FIELDS = (subject: string) =>
    `${subject} is a variant of Action with fields, which cannot be sent from this form yet`;

  describe('arguments', () => {
    it.each([
      ['List<u32>', '[1,2]', 'setData@' + '00000001' + '00000002'],
      ['List<u32>', '[]', 'setData@'],
      ['List<u64>', '[1234567890123456]', 'setData@000462d53c8abac0'],
      ['Option<List<u32>>', '[1]', 'setData@' + '01' + '00000001' + '00000001'],
      ['Action', '0', 'setData@00'],
      ['Holder', '{"a":0}', 'setData@00'],
    ])('sends %s holding %s as %s', async (type, value, data) => {
      open([{ name: 'data', type }], TYPES);
      enter(0, value);
      write();

      expect((await sent()).data).toBe(data);
    });

    it('sends a function without inputs bare, with no @ behind it', async () => {
      open([]);
      write();

      expect((await sent()).data).toBe('setData');
    });

    // As a generated ABI declares it. The numbers are those of this fixture.
    const ENUM_TYPES = {
      ...TYPES,
      KdaTokenType: {
        type: 'enum',
        variants: [
          { name: 'Fungible', discriminant: 0 },
          { name: 'NonFungible', discriminant: 1 },
          { name: 'SemiFungible', discriminant: 2 },
        ],
      },
    };

    it.each([
      ['KdaTokenType', 'NonFungible', 'setData@01'],
      ['KdaTokenType', '2', 'setData@02'],
      ['Option<KdaTokenType>', 'NonFungible', 'setData@' + '01' + '01'],
      ['Option<KdaTokenType>', '2', 'setData@' + '01' + '02'],
      ['Option<KdaTokenType>', '0', 'setData@' + '01' + '00'],
    ])(
      'sends %s holding %s as %s when the ABI has its enum',
      async (type, value, data) => {
        open([{ name: 'data', type }], ENUM_TYPES);
        enter(0, value);
        write();

        expect((await sent()).data).toBe(data);
      },
    );

    it.each([
      ['Token', '{"n":1,"kind":"NonFungible"}'],
      ['List<KdaTokenType>', '["NonFungible"]'],
    ])(
      'still refuses %s holding %s when the ABI has its enum',
      async (type, value) => {
        open([{ name: 'data', type }], ENUM_TYPES);
        enter(0, value);

        await refused(`${TOKEN_TYPE_ERROR} (data)`);
      },
    );

    it.each([
      ['Token', '{"n":1,"kind":"Fungible"}', TOKEN_TYPE_ERROR],
      ['List<KdaTokenType>', '["Fungible"]', TOKEN_TYPE_ERROR],
      ['Option<KdaTokenType>', 'Fungible', TOKEN_TYPE_ERROR],
      ['KdaTokenType', 'Fungible', TOKEN_TYPE_ENUM_ERROR],
      ['KdaTokenType', '1', TOKEN_TYPE_ENUM_ERROR],
      ['Action', '1', WITH_FIELDS('This value')],
      ['Action', 'Pay', WITH_FIELDS('This value')],
      ['Holder', '{"a":1}', WITH_FIELDS('Field "a" in Holder')],
      [
        'List<u64>',
        '[9007199254740993]',
        'Put 9007199254740993 in quotes: a number this long loses digits',
      ],
    ])(
      'refuses %s holding %s, and sends nothing',
      async (type, value, message) => {
        open([{ name: 'data', type }], TYPES);
        enter(0, value);

        await refused(`${message} (data)`);
      },
    );

    const OPTIONAL = [
      { name: 'n', type: 'u8' },
      { name: 'extra', type: 'optional<u32>' },
    ];

    it('leaves a blank optional<T> input out of the call', async () => {
      open(OPTIONAL);
      enter(0, '7');
      write();

      expect((await sent()).data).toBe('setData@07');
    });

    it('refuses an optional<T> input with a value, and sends nothing', async () => {
      open(OPTIONAL);
      enter(0, '7');
      enter(1, '5');

      await refused(`${OPTIONAL_ERROR} (extra)`);
    });
  });

  describe('call value', () => {
    const pay = (amount: string, assetId?: string) => {
      open([], {}, ['KLV']);
      if (assetId) fill('KLV', assetId);
      fill('0', amount);
    };

    it.each<[string, number, number]>([
      ['1e3', 6, 1000000000],
      ['1.5', 6, 1500000],
      ['0.000001', 6, 1],
      ['4.35', 2, 435],
      ['1.10', 1, 11],
      ['2', 0, 2],
      ['9007199254.740991', 6, 9007199254740991],
    ])(
      'sends %s at %s decimals as %s smallest units',
      async (amount, precision, units) => {
        mockGetPrecision.mockResolvedValue(precision);
        pay(amount);
        write();

        expect((await sent()).callValue).toEqual({ KLV: units });
      },
    );

    it('sends the amount under the asset that was typed', async () => {
      mockGetPrecision.mockResolvedValue(2);
      pay('1.5', 'TST-AAAA');
      write();

      expect((await sent()).callValue).toEqual({ 'TST-AAAA': 150 });
      expect(mockGetPrecision).toHaveBeenCalledWith('TST-AAAA');
    });

    it.each(['', '0', '0.0'])(
      'sends no call value for the amount "%s"',
      async amount => {
        open([], {}, ['KLV']);
        if (amount) fill('0', amount);
        write();

        expect((await sent()).callValue).toEqual({});
      },
    );

    it.each<[string, number | undefined, string]>([
      [
        '1.2345678',
        6,
        'Call value 1.2345678 has too many decimals, KLV allows at most 6',
      ],
      [
        '1e-7',
        6,
        'Call value 1e-7 has too many decimals, KLV allows at most 6',
      ],
      ['0.5', 0, 'Call value 0.5 has too many decimals, KLV allows at most 0'],
      ['1', undefined, 'Could not load the precision of KLV'],
      ['-1', 6, 'Minimum value is 0'],
      [
        '9007199254.740993',
        6,
        'Call value 9007199254.740993 is too large to send exactly',
      ],
    ])(
      'refuses %s at %s decimals, and sends nothing',
      async (amount, precision, message) => {
        mockGetPrecision.mockResolvedValue(precision);
        pay(amount);

        await refused(message);
      },
    );

    it('refuses what the amount box shows when it is no number', async () => {
      open([], {}, ['KLV']);
      // A number input hands over an empty text for what it cannot read.
      Object.defineProperty(screen.getByPlaceholderText('0'), 'validity', {
        value: { badInput: true },
        configurable: true,
      });

      await refused('Only numbers allowed');
    });
  });
});
