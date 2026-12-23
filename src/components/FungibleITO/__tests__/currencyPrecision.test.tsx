import FungibleITO from '@/components/FungibleITO';
import theme from '@/styles/theme';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { toast } from 'react-toastify';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockWallet = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
  broadcastTransactions: jest.fn(),
};

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    wallet: mockWallet,
    walletAddress: 'klv1wallet',
    extensionInstalled: true,
    checkKleverWebObject: () => true,
  }),
}));
jest.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/legacy/image', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: (tx: unknown) => tx },
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@/components/Logo/AssetLogo', () => ({
  __esModule: true,
  default: () => null,
}));

const PRICE_ERROR = 'Error calculating pack price, please reload page.';

const itoWith = (pack: unknown) =>
  ({
    assetId: 'TKN-1234',
    ticker: 'TKN',
    precision: 6,
    assetType: 'Fungible',
    assetLogo: '',
    packData: [pack],
  }) as never;

const packWith = (precision: unknown) =>
  ({
    key: 'WHL-9ZZZ',
    precision,
    packs: [{ amount: 10, price: 2 }],
  }) as never;

let root: Root;
let container: HTMLDivElement;

const buyFive = async (precision: unknown) => {
  await act(async () =>
    root.render(
      <ThemeProvider theme={theme}>
        <FungibleITO
          ITO={itoWith(packWith(precision))}
          packInfo={packWith(precision)}
          packInfoIndex={0}
        />
      </ThemeProvider>,
    ),
  );
  const input = container.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, '5');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const button = Array.from(container.querySelectorAll('span')).find(
    ({ textContent }) => textContent?.trim() === 'ITO.Buy Token',
  )!;
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

const sentPayload = () => mockWallet.buildTransaction.mock.calls[0][0][0];

beforeEach(() => {
  jest.clearAllMocks();
  mockWallet.buildTransaction.mockResolvedValue({});
  mockWallet.signTransaction.mockResolvedValue({});
  mockWallet.broadcastTransactions.mockResolvedValue(['hash']);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('FungibleITO purchase and the precision of the pay currency', () => {
  it('buys with a currency that has 0 decimals', async () => {
    await buyFive(0);

    expect(mockWallet.buildTransaction).toHaveBeenCalledTimes(1);
    expect(sentPayload()).toMatchObject({
      currencyId: 'WHL-9ZZZ',
      amount: 5000000,
      currencyAmount: 10,
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('scales the cost by the decimals of the currency', async () => {
    await buyFive(3);

    expect(sentPayload()).toMatchObject({ currencyAmount: 10000 });
  });

  it.each([undefined, null, -1, 2.5, NaN, '6'])(
    'refuses when the precision is %p',
    async precision => {
      await buyFive(precision);

      expect(toast.error).toHaveBeenCalledWith(PRICE_ERROR);
      expect(mockWallet.buildTransaction).not.toHaveBeenCalled();
    },
  );
});
