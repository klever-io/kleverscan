import theme from '@/styles/theme';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Buy from '../Buy';
import Sell from '../Sell';
import Withdraw from '../Withdraw';

const mockSubmit = jest.fn();
const mockSetRoyalties = jest.fn();
const mockGetAsset = jest.fn();
let mockNetwork = 'Testnet';

jest.mock('@/contexts/contract', () => ({ useContract: () => ({}) }));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: [],
    selectedId: 0,
    setSelectedRoyaltiesFees: mockSetRoyalties,
  }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
}));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: () => mockNetwork,
}));
jest.mock('@/services/requests/asset', () => ({
  getAsset: (id: string) => mockGetAsset(id),
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Values = Record<string, unknown>;
type Form = React.ComponentType<{
  formKey: number;
  handleFormSubmit: (data: Values) => Promise<void>;
}>;

let live: UseFormReturn<Values>;

const Harness = ({ form: Form, link }: { form: Form; link: Values }) => {
  const methods = useForm<Values>({ mode: 'all', defaultValues: link });
  live = methods;
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Form formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockReset();
  mockSetRoyalties.mockReset();
  mockGetAsset.mockReset();
  mockNetwork = 'Testnet';
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
    });
  }
};

const isShown = (name: string) =>
  host.querySelector(`input[name="${name}"]`) !== null;

// Opens the form as a shared link does and sends it as it stands.
const send = async (form: Form, link: Values): Promise<Values> => {
  await act(async () => {
    root.render(<Harness form={form} link={link} />);
  });
  await settle();
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  return mockSubmit.mock.calls[0][0];
};

const END = new Date(Date.now() + 86400000).toISOString().slice(0, 16);

describe('Sell: the reserve price', () => {
  const link = (marketType: boolean) => ({
    collection: 'NFT-AAAA',
    marketType,
    marketplaceId: 'abc',
    currencyId: 'KLV',
    price: 100,
    reservePrice: 1,
    endTime: END,
  });

  it('is not sent with an instant sell, which has no input for it', async () => {
    const sent = await send(Sell as Form, link(false));

    expect(isShown('reservePrice')).toBe(false);
    expect(sent).not.toHaveProperty('reservePrice');
    expect(sent).toMatchObject({ marketType: 0, price: 100 });
    expect(live.getValues('reservePrice')).toBe(1);
  });

  it('is sent with an auction', async () => {
    const sent = await send(Sell as Form, link(true));

    expect(isShown('reservePrice')).toBe(true);
    expect(sent).toMatchObject({ marketType: 1, price: 100, reservePrice: 1 });
  });
});

describe('Withdraw: the pool amount and currency', () => {
  const link = (withdrawType: number) => ({
    withdrawType,
    collection: 'KFI',
    amount: 5,
    currencyId: 'KLV',
  });

  it('are not sent with a staking withdraw, which has no input for them', async () => {
    const sent = await send(Withdraw as Form, link(0));

    expect(isShown('amount')).toBe(false);
    expect(isShown('currencyId')).toBe(false);
    expect(sent).toEqual({ withdrawType: 0, collection: 'KFI' });
    expect(live.getValues()).toMatchObject({ amount: 5, currencyId: 'KLV' });
  });

  it('are sent with a pool withdraw', async () => {
    const sent = await send(Withdraw as Form, link(1));

    expect(isShown('amount')).toBe(true);
    expect(isShown('currencyId')).toBe(true);
    expect(sent).toEqual(link(1));
  });
});

describe('Buy: the currency amount', () => {
  const link = (buyType: boolean) => ({
    buyType,
    id: 'order1',
    currencyId: 'KLV',
    amount: 10,
    currencyAmount: 999,
  });

  it('is not sent with a market buy, which has no input for it', async () => {
    const sent = await send(Buy as Form, link(true));

    expect(isShown('currencyAmount')).toBe(false);
    expect(sent).not.toHaveProperty('currencyAmount');
    expect(sent).toMatchObject({ buyType: 1, id: 'ORDER1', amount: 10 });
    expect(live.getValues('currencyAmount')).toBe(999);
  });

  it('is sent with an ITO buy', async () => {
    const sent = await send(Buy as Form, link(false));

    expect(isShown('currencyAmount')).toBe(true);
    expect(sent).toMatchObject({ buyType: 0, currencyAmount: 999 });
  });

  it('is not sent with an ITO buy on a network that has no input for it', async () => {
    mockNetwork = 'Mainnet';
    const sent = await send(Buy as Form, link(false));

    expect(isShown('currencyAmount')).toBe(false);
    expect(sent).not.toHaveProperty('currencyAmount');
  });
});

describe('Buy: the ITO royalty', () => {
  const link = { buyType: false, id: 'ITO-AAAA', currencyId: 'KLV', amount: 1 };

  it('writes the fixed fee of the asset', async () => {
    mockNetwork = 'Mainnet';
    mockGetAsset.mockResolvedValue({
      data: { asset: { royalties: { itoFixed: 2000000 } } },
    });
    await send(Buy as Form, link);

    expect(mockSetRoyalties).toHaveBeenLastCalledWith(2);
    expect(host.textContent).toContain('Royalties: 2 KLV');
  });

  it('writes 0 for an asset without a fixed fee', async () => {
    mockNetwork = 'Mainnet';
    mockGetAsset.mockResolvedValue({ data: { asset: { royalties: {} } } });
    await send(Buy as Form, link);

    expect(mockSetRoyalties).toHaveBeenLastCalledWith(0);
    expect(host.textContent).not.toContain('Royalties');
  });
});
