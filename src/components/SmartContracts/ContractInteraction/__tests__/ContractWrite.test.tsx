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
    ['List<bytes>', '0x6869'],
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
    ['List<bytes>', '["0x6869"]', '00000001000000026869'],
    ['List<bytes>', '["6869", "6869"]', '00000002000000026869000000026869'],
    ['Option<List<bytes>>', '["0x6869"]', '0100000001000000026869'],
    ['List<S>', '[{"b":"0x6869","n":1}]', '0000000100000002686900000001'],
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
    ['List<u32>', '[1,2]', '000000020000000100000002'],
    ['List<ManagedBuffer>', '["hello"]', '000000010000000568656c6c6f'],
    ['List<List<bytes>>', '[["hello"]]', '00000001'],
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
      'setData@000000010000000178@000000020000000100000001780000000200000000',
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
    ['E', '1', '01'],
    ['hex', '0x6869', '6869'],
    ['String', 'hello', '68656c6c6f'],
    ['Unknown', '{"n":1}', ''],
    ['Option<Unknown>', '{"n":1}', ''],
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
});
