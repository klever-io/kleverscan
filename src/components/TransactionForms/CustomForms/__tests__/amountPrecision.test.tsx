import theme from '@/styles/theme';
import { getPrecision } from '@/utils/precisionFunctions';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { IContractProps } from '..';
import AssetTrigger from '../AssetTrigger';
import Buy from '../Buy';
import ConfigITO from '../ConfigITO';
import Deposit from '../Deposit';
import ITOTrigger from '../ITOTrigger';
import Sell from '../Sell';
import Withdraw from '../Withdraw';

const mockQueue: { elementId: number; collection?: unknown }[] = [
  { elementId: 0 },
];
const mockSubmit = jest.fn();

jest.mock('@/contexts/contract', () => ({ useContract: () => ({}) }));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: mockQueue,
    metadata: '',
    setMetadata: jest.fn(),
    selectedId: 0,
    setSelectedRoyaltiesFees: jest.fn(),
  }),
}));
jest.mock('@/contexts/contract/networkParams', () => ({
  useNetworkParams: () => ({ paramsList: [] }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    walletAddress:
      'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z',
  }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
// A required dropdown only takes a value that is one of its options.
jest.mock('@/utils/contracts', () => {
  const options = (...values: number[]) =>
    values.map(value => ({ label: String(value), value }));
  return {
    assetTriggerTypes: options(0, 1, 2, 15),
    ITOTriggerTypes: options(7, 8),
    withdrawTypes: options(0, 1),
    depositTypes: options(0, 1),
  };
});
jest.mock('@/utils/hooks', () => {
  const actual = jest.requireActual('@/utils/hooks');
  return {
    ...actual,
    useFetchPartial: () => [[], jest.fn(), false, jest.fn()],
  };
});
jest.mock('@/utils/kvm', () => ({ isKVMAvailable: () => true }));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
}));
jest.mock('@/services/requests/asset', () => ({
  getAsset: async () => ({
    data: { asset: { assetType: 'Fungible', royalties: {} } },
  }),
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useIsFetching: () => 0,
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockGetPrecision = getPrecision as unknown as jest.Mock;

const INTEGER = 'Only integer numbers allowed';
const SIX = 'Maximum 6 decimals allowed';
const ADDRESS =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';

// What the precision lookup knows. TST-AAAA is an id it has no answer for.
const precisions: Record<string, number> = {
  KLV: 6,
  'NFT-AB12': 0,
  'OCT-AAAA': 8,
};

const NFT = { value: 'NFT-AB12', label: 'NFT-AB12', isNFT: true, precision: 0 };
const SFT = {
  value: 'SFT-AAAA',
  label: 'SFT-AAAA',
  isNFT: false,
  precision: 0,
};
const TWO = {
  value: 'TWO-AAAA',
  label: 'TWO-AAAA',
  isFungible: true,
  precision: 2,
};
const KLV = { value: 'KLV', label: 'KLV', isFungible: true, precision: 6 };

type Values = Record<string, unknown>;
type Form = React.FC<React.PropsWithChildren<IContractProps>>;

let methods: UseFormReturn<Values>;

const Harness = ({
  form: Shown,
  defaults,
}: {
  form: Form;
  defaults: Values;
}) => {
  methods = useForm<Values>({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Shown formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  // The forms wait on a debounce: the clock is stepped, not slept on.
  jest.useFakeTimers();
  mockSubmit.mockClear();
  mockGetPrecision.mockReset();
  mockGetPrecision.mockImplementation(async (id: string) => precisions[id]);
  mockQueue[0] = { elementId: 0 };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

// Longer than the pause a typed asset id is looked up after.
const lookedUp = async (ms = 600) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await settle();
};

const mount = async (form: Form, defaults: Values, collection?: unknown) => {
  mockQueue[0] = { elementId: 0, collection };
  await act(async () => {
    root.render(<Harness form={form} defaults={defaults} />);
  });
  await settle();
};

// Some forms empty themselves on mount, so their values come after it.
const fill = async (values: [string, unknown][]) => {
  for (const [name, value] of values) {
    await act(async () => methods.setValue(name, value));
  }
  await settle();
};

const type = async (name: string, value: string) => {
  await act(async () => {
    const input = host.querySelector(
      `input[name="${name}"]`,
    ) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};

const errors = () =>
  Array.from(host.querySelectorAll('[data-field-error]')).map(
    node => node.textContent,
  );

const sent = () => {
  expect(errors()).toEqual([]);
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  return mockSubmit.mock.calls[0][0];
};

const refused = (messages: string[]) => {
  expect(mockSubmit).not.toHaveBeenCalled();
  expect(errors()).toEqual(messages);
};

describe('Withdraw: the amount follows the typed currency', () => {
  const pool = (amount: number, currencyId: string) => ({
    withdrawType: 1,
    amount,
    currencyId,
  });

  it('refuses a seventh decimal of a six decimal currency', async () => {
    await mount(Withdraw, pool(1.1234567, 'KLV'));
    await lookedUp();
    await submit();
    refused([SIX]);
  });

  it('refuses a fraction of a currency without decimals', async () => {
    await mount(Withdraw, pool(1.5, 'NFT-AB12'));
    await lookedUp();
    await submit();
    refused([INTEGER]);
  });

  it('sends an amount within the precision as typed', async () => {
    await mount(Withdraw, pool(1.123456, 'KLV'));
    await lookedUp();
    await submit();
    expect(sent()).toMatchObject({ amount: 1.123456, currencyId: 'KLV' });
  });

  it('sends eight decimals of an eight decimal currency', async () => {
    await mount(Withdraw, pool(0.12345678, 'OCT-AAAA'));
    await lookedUp();
    await submit();
    expect(sent()).toMatchObject({ amount: 0.12345678 });
  });

  it('leaves a currency it has no precision for to the check at sending', async () => {
    await mount(Withdraw, pool(1.1234567, 'TST-AAAA'));
    await lookedUp();
    expect(mockGetPrecision).toHaveBeenCalledWith('TST-AAAA');
    await submit();
    expect(sent()).toMatchObject({ amount: 1.1234567 });
  });

  it('does not judge a new currency by the precision of the last one', async () => {
    await mount(Withdraw, pool(1.5, 'NFT-AB12'));
    await lookedUp();
    await submit();
    refused([INTEGER]);

    // Submitted before the lookup of KLV has started.
    await type('currencyId', 'KLV');
    await submit();
    expect(sent()).toMatchObject({ amount: 1.5, currencyId: 'KLV' });
  });
});

describe('Sell: the prices follow the typed currency', () => {
  const auction = (price: number, reservePrice: number) => ({
    marketType: true,
    marketplaceId: 'a1b2c3',
    currencyId: 'klv',
    price,
    reservePrice,
    endTime: '2030-01-01T00:00',
  });

  it('refuses a price and a reserve price beyond the precision', async () => {
    await mount(Sell, auction(1.1234567, 0.0000001));
    await lookedUp();
    await submit();
    refused([SIX, SIX]);
  });

  it('sends prices within the precision as typed', async () => {
    await mount(Sell, auction(1.123456, 0.000001));
    await lookedUp();
    // The currency is sent in upper case, so that is the one looked up.
    expect(mockGetPrecision).toHaveBeenCalledWith('KLV');
    await submit();
    expect(sent()).toMatchObject({ price: 1.123456, reservePrice: 0.000001 });
  });
});

describe('Buy: the amounts follow the typed ids', () => {
  const ito = (amount: number, currencyAmount: number) => ({
    buyType: false,
    id: 'NFT-AB12',
    currencyId: 'KLV',
    amount,
    currencyAmount,
  });
  const market = (amount: number) => ({
    buyType: true,
    id: 'a1b2c3d4',
    currencyId: 'KLV',
    amount,
  });

  it('refuses a fraction of an NFT and a seventh currency decimal', async () => {
    await mount(Buy, ito(1.5, 1.1234567));
    await lookedUp();
    await submit();
    refused([INTEGER, SIX]);
  });

  it('sends an ITO buy within both precisions as typed', async () => {
    await mount(Buy, ito(2, 1.123456));
    await lookedUp();
    await submit();
    expect(sent()).toMatchObject({ amount: 2, currencyAmount: 1.123456 });
  });

  it('refuses a market price beyond the precision of the currency', async () => {
    await mount(Buy, market(1.1234567));
    await lookedUp();
    await submit();
    refused([SIX]);
  });

  it('sends a market price within the precision, and looks up no order id', async () => {
    await mount(Buy, market(1.123456));
    await lookedUp();
    await submit();
    expect(sent()).toMatchObject({ amount: 1.123456, buyType: 1 });
    expect(mockGetPrecision).not.toHaveBeenCalledWith('A1B2C3D4');
  });
});

describe('Deposit: the amount follows the typed currency', () => {
  const open = async (amount: number) => {
    await mount(Deposit, { depositType: 1, amount });
    await type('currencyId', 'klv');
    // This input hands its value to the form when it loses focus.
    await act(async () => {
      host
        .querySelector('input[name="currencyId"]')!
        .dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    // The form checks the currency a second after the typing stops.
    await lookedUp(1200);
  };

  it('refuses a seventh decimal of a six decimal currency', async () => {
    await open(1.1234567);
    await submit();
    refused([SIX]);
  });

  it('sends an amount within the precision as typed', async () => {
    await open(1.123456);
    expect(mockGetPrecision).toHaveBeenCalledWith('KLV');
    await submit();
    expect(sent()).toMatchObject({ amount: 1.123456 });
  });

  it('sends the currency on show when it is changed and sent without leaving the field', async () => {
    await open(1.5);
    await type('currencyId', 'tst-aaaa');
    await lookedUp(1200);

    await submit();

    expect(sent()).toMatchObject({ currencyId: 'TST-AAAA' });
  });
});

describe('Asset Trigger: the amounts follow the picked asset', () => {
  it('refuses to burn a fraction of an NFT', async () => {
    await mount(AssetTrigger, { triggerType: 1 }, NFT);
    await fill([['amount', 1.5]]);
    await submit();
    refused([INTEGER]);
  });

  it('burns an amount within the precision as typed', async () => {
    await mount(AssetTrigger, { triggerType: 1 }, KLV);
    await fill([['amount', 1.123456]]);
    await submit();
    expect(sent()).toMatchObject({ triggerType: 1, amount: 1.123456 });
  });

  it('refuses to wipe a seventh decimal', async () => {
    await mount(AssetTrigger, { triggerType: 2 }, KLV);
    await fill([['amount', 1.1234567]]);
    await submit();
    refused([SIX]);
  });

  it('wipes whole NFTs', async () => {
    await mount(AssetTrigger, { triggerType: 2 }, NFT);
    await fill([['amount', 2]]);
    await submit();
    expect(sent()).toMatchObject({ triggerType: 2, amount: 2 });
  });

  it('refuses a max amount for a new id with a fraction', async () => {
    await mount(AssetTrigger, { triggerType: 0 }, SFT);
    await fill([
      ['amount', 1],
      ['value', 1.5],
    ]);
    await submit();
    refused([INTEGER]);
  });

  it('sends a whole max amount for a new id', async () => {
    await mount(AssetTrigger, { triggerType: 0 }, SFT);
    await fill([
      ['amount', 1],
      ['value', 5],
    ]);
    await submit();
    expect(sent()).toMatchObject({ amount: 1, value: 5 });
  });

  it('refuses a pool rate with more decimals than the asset has', async () => {
    await mount(AssetTrigger, { triggerType: 15 }, TWO);
    await fill([['kdaPool.quotient', 1.005]]);
    await submit();
    refused(['Maximum 2 decimals allowed']);
  });

  it('sends a pool rate within the precision as typed', async () => {
    await mount(AssetTrigger, { triggerType: 15 }, TWO);
    await fill([['kdaPool.quotient', 1.15]]);
    await submit();
    expect(sent().kdaPool).toMatchObject({ fRatioKDA: 1.15, fRatioKLV: 1 });
  });
});

describe('ITO whitelist: the limit follows the picked asset', () => {
  const row = (limit: number) => [{ address: ADDRESS, limit }];

  it.each([[7], [8]])(
    'ITO trigger %s refuses a fraction of an NFT',
    async triggerType => {
      await mount(ITOTrigger, { triggerType }, NFT);
      await fill([['whitelistInfo', row(1.5)]]);
      await submit();
      refused([INTEGER]);
    },
  );

  it('ITO trigger sends a limit within the precision as typed', async () => {
    await mount(ITOTrigger, { triggerType: 7 }, KLV);
    await fill([['whitelistInfo', row(1.123456)]]);
    await submit();
    expect(sent().whitelistInfo).toEqual({ [ADDRESS]: { limit: 1.123456 } });
  });

  it('ITO trigger refuses a seventh decimal', async () => {
    await mount(ITOTrigger, { triggerType: 7 }, KLV);
    await fill([['whitelistInfo', row(1.1234567)]]);
    await submit();
    refused([SIX]);
  });

  it('Config ITO refuses a fraction of an NFT', async () => {
    await mount(ConfigITO, { whitelistInfo: row(1.5) }, NFT);
    await submit();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(errors()).toContain(INTEGER);
  });

  it('Config ITO takes a whole limit of an NFT', async () => {
    await mount(ConfigITO, { whitelistInfo: row(2) }, NFT);
    await submit();
    expect(errors()).not.toContain(INTEGER);
  });
});
