import TransactionSummary from '@/components/Contract/TransactionSummary';
import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const submitForms = jest.fn();
const connectExtension = jest.fn().mockResolvedValue(undefined);

const contract = {
  txLoading: false,
  submitForms,
};

const defaultFees = () => ({
  totalFeesMsg: '3 KLV',
  totalKappFeesMsg: '1 KLV',
  totalBandwidthFeesMsg: '2 KLV',
});

const multi = {
  isMultiContract: false,
  kdaFeePoolIsFetching: false,
  queue: [{ elementId: 0 }] as any[],
  processFeesMsgs: defaultFees as () => Record<string, string>,
};

const fees = { paramsList: [] as unknown[] | undefined };

const extension = {
  extensionInstalled: true as boolean | undefined,
  connectExtension,
  walletAddress: '',
  extensionLoading: false,
};

jest.mock('@/contexts/contract', () => ({
  useContract: () => contract,
}));

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => multi,
}));

jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => fees,
}));

jest.mock('@/contexts/extension', () => ({
  useExtension: () => extension,
}));

jest.mock('@/contexts/mobile', () => ({ useMobile: jest.fn() }));

describe('TransactionSummary', () => {
  let container: HTMLDivElement;
  let root: Root;

  const renderSummary = () => {
    act(() => {
      root.render(
        <ThemeProvider theme={theme}>
          <TransactionSummary />
        </ThemeProvider>,
      );
    });
  };

  const skeletons = () =>
    container.querySelectorAll('[data-testid="skeleton"]');

  const submitButton = () => {
    const button = container.querySelector('button');
    if (!button) throw new Error('missing submit button');
    return button;
  };

  const click = async () => {
    await act(async () => {
      submitButton().click();
    });
  };

  beforeEach(() => {
    submitForms.mockClear();
    connectExtension.mockClear();
    contract.txLoading = false;
    multi.isMultiContract = false;
    multi.kdaFeePoolIsFetching = false;
    fees.paramsList = [];
    multi.processFeesMsgs = defaultFees;
    multi.queue = [{ elementId: 0 }];
    extension.extensionInstalled = true;
    extension.walletAddress = '';
    extension.extensionLoading = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  describe('single mode submit', () => {
    it('submits once on click when the wallet is connected', async () => {
      extension.walletAddress = 'klv1connected';
      renderSummary();
      await click();
      expect(submitForms).toHaveBeenCalledTimes(1);
    });

    it('connects first and submits once only after the address arrives', async () => {
      renderSummary();
      await click();
      expect(connectExtension).toHaveBeenCalledTimes(1);
      expect(submitForms).not.toHaveBeenCalled();

      extension.extensionLoading = true;
      renderSummary();
      expect(submitForms).not.toHaveBeenCalled();

      extension.extensionLoading = false;
      extension.walletAddress = 'klv1connected';
      renderSummary();
      expect(submitForms).toHaveBeenCalledTimes(1);

      renderSummary();
      expect(submitForms).toHaveBeenCalledTimes(1);
    });

    it('never submits when the connection is refused, nor when a later connect lands', async () => {
      renderSummary();
      await click();

      extension.extensionLoading = true;
      renderSummary();
      extension.extensionLoading = false;
      renderSummary();
      expect(submitForms).not.toHaveBeenCalled();

      extension.walletAddress = 'klv1later';
      renderSummary();
      expect(submitForms).not.toHaveBeenCalled();
    });
  });

  describe('multi mode submit', () => {
    it('calls submitForms directly, without the connect step', async () => {
      multi.isMultiContract = true;
      multi.queue = [{ elementId: 0 }, { elementId: 1 }];
      renderSummary();
      await click();
      expect(submitForms).toHaveBeenCalledTimes(1);
      expect(connectExtension).not.toHaveBeenCalled();
    });
  });

  describe('button label', () => {
    it('reads Create Transaction in single mode with a wallet', () => {
      extension.walletAddress = 'klv1connected';
      renderSummary();
      expect(submitButton().textContent).toBe('Create Transaction');
    });

    it('reads Broadcast queue (n) in multi mode with a wallet', () => {
      extension.walletAddress = 'klv1connected';
      multi.isMultiContract = true;
      multi.queue = [{ elementId: 0 }, { elementId: 1 }, { elementId: 2 }];
      renderSummary();
      expect(submitButton().textContent).toBe('Broadcast queue (3)');
    });

    it('reads Broadcast queue (n) in multi mode without a wallet address', () => {
      multi.isMultiContract = true;
      multi.queue = [{ elementId: 0 }, { elementId: 1 }];
      renderSummary();
      expect(submitButton().textContent).toBe('Broadcast queue (2)');
    });

    it('reads Connect wallet in single mode without a wallet address', () => {
      renderSummary();
      expect(submitButton().textContent).toBe('Connect wallet');
    });
  });

  describe('disabled state', () => {
    it('is disabled while a transaction is loading and a click does nothing', async () => {
      extension.walletAddress = 'klv1connected';
      contract.txLoading = true;
      renderSummary();
      expect(submitButton().disabled).toBe(true);
      await click();
      expect(submitForms).not.toHaveBeenCalled();
    });

    it('is enabled when nothing is loading', () => {
      extension.walletAddress = 'klv1connected';
      renderSummary();
      expect(submitButton().disabled).toBe(false);
    });
  });

  describe('fee rows', () => {
    it('shows the three fee values', () => {
      renderSummary();
      const text = container.textContent ?? '';
      expect(text).toContain('KApp fee1 KLV');
      expect(text).toContain('Bandwidth fee2 KLV');
      expect(text).toContain('Total3 KLV');
      expect(skeletons()).toHaveLength(0);
    });

    it('shows a skeleton per fee value instead of the values while the fee pool loads', () => {
      multi.kdaFeePoolIsFetching = true;
      renderSummary();
      const text = container.textContent ?? '';
      expect(skeletons()).toHaveLength(3);
      expect(text).not.toContain('Calculating conversion...');
      expect(text).not.toContain('3 KLV');
    });

    it('shows a skeleton per fee value while the network params are missing', () => {
      fees.paramsList = undefined;
      renderSummary();
      expect(skeletons()).toHaveLength(3);
      expect(container.textContent).not.toContain('3 KLV');
    });

    it('never renders NaN, it shows the skeleton instead', () => {
      multi.processFeesMsgs = () => ({
        totalFeesMsg: 'NaN  KLV',
        totalKappFeesMsg: 'NaN  KLV',
        totalBandwidthFeesMsg: '2 KLV',
      });
      renderSummary();
      expect(container.textContent).not.toContain('NaN');
      expect(skeletons()).toHaveLength(2);
    });

    it('adds one royalty row per asset when the queue has royalties', () => {
      multi.queue = [
        {
          elementId: 0,
          royaltiesFeeAmount: 1.5,
          collection: { value: 'TKN', precision: 2, isNFT: false },
        },
        { elementId: 1, royaltiesFeeAmount: 0.5 },
      ];
      renderSummary();
      const text = container.textContent ?? '';
      expect(text.match(/Royalty fees/g)).toHaveLength(2);
      expect(text).toContain('Royalty fees1.50 TKN');
      expect(text).toContain('Royalty fees0.500000 KLV');
    });

    it('shows no royalty row when the queue has none', () => {
      multi.queue = [{ elementId: 0 }, { elementId: 1, royaltiesFeeAmount: 0 }];
      renderSummary();
      expect(container.textContent).not.toContain('Royalty fees');
    });
  });
});
