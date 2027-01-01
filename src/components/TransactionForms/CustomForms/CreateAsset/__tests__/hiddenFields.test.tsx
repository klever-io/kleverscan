import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { CreateAsset, parseCreateAsset } from '..';
import { dropHiddenFields } from '../hiddenFields';

const mockSubmit = jest.fn();
let mockNetwork = 'Testnet';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/imageValidate', () => ({
  validateImgUrl: jest.fn().mockResolvedValue([true, '']),
}));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: () => mockNetwork,
}));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
// The form components reach this ESM package, which Jest cannot transform.
jest.mock('react-syntax-highlighter', () => ({}));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Values = Record<string, any>;

const FUNGIBLE = 0;
const NFT = 1;
const SFT = 2;

// A shared link that carries a value for every input of every asset type.
const link = (type: number, staking: Values = {}): Values => ({
  type,
  name: 'Test',
  ticker: 'TST',
  ownerAddress: 'klv1owner',
  precision: 6,
  initialSupply: 10,
  maxSupply: 100,
  royalties: {
    address: 'klv1royalties',
    marketPercentage: 2,
    marketFixed: 3,
    transferPercentage: [{ amount: 7, percentage: 8 }],
    splitRoyalties: [
      {
        address: 'klv1split',
        percentTransferPercentage: 1,
        percentTransferFixed: 2,
        percentMarketPercentage: 3,
        percentMarketFixed: 4,
        percentITOFixed: 5,
      },
    ],
  },
  // The rows of the transfer percentage section.
  transferPercentage: [{}],
  staking: { interestType: false, apr: 9, minEpochsToClaim: 1, ...staking },
  roles: [{ address: 'klv1role', hasRoleMint: true, hasRoleTransfer: true }],
});

// Each conditional input, with the place of its value in what is sent.
const CONDITIONAL: Record<string, string[]> = {
  precision: ['precision'],
  initialSupply: ['initialSupply'],
  'staking.interestType': ['staking', 'interestType'],
  'staking.apr': ['staking', 'apr'],
  'staking.minEpochsToClaim': ['staking', 'minEpochsToClaim'],
  'royalties.marketPercentage': ['royalties', 'marketPercentage'],
  'royalties.marketFixed': ['royalties', 'marketFixed'],
  'royalties.transferPercentage[0].amount': [
    'royalties',
    'transferPercentage',
    '0',
    'amount',
  ],
  'royalties.transferPercentage[0].percentage': [
    'royalties',
    'transferPercentage',
    '0',
    'percentage',
  ],
  ...Object.fromEntries(
    [
      'percentTransferPercentage',
      'percentTransferFixed',
      'percentMarketPercentage',
      'percentMarketFixed',
    ].map(key => [
      `royalties.splitRoyalties[0].${key}`,
      ['royalties', 'splitRoyalties', 'klv1split', key],
    ]),
  ),
  'roles[0].hasRoleTransfer': ['roles', '0', 'hasRoleTransfer'],
};

const STAKING = [
  'staking.interestType',
  'staking.apr',
  'staking.minEpochsToClaim',
];
const TRANSFER_PERCENTAGE = [
  'royalties.transferPercentage[0].amount',
  'royalties.transferPercentage[0].percentage',
  'royalties.splitRoyalties[0].percentTransferPercentage',
];
const MARKET = [
  'royalties.marketPercentage',
  'royalties.marketFixed',
  'royalties.splitRoyalties[0].percentTransferFixed',
  'royalties.splitRoyalties[0].percentMarketPercentage',
  'royalties.splitRoyalties[0].percentMarketFixed',
];
const ROLE_TRANSFER = 'roles[0].hasRoleTransfer';

let live: UseFormReturn<Values>;

const Harness = ({ defaults }: { defaults: Values }) => {
  const methods = useForm<Values>({ mode: 'all', defaultValues: defaults });
  live = methods;
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <CreateAsset formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockReset();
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

const isSent = (sent: Values, path: string[]) =>
  path.reduce<any>((value, key) => value?.[key], sent) !== undefined;

// Opens the form as a shared link does, sends it as it stands and reads
// which conditional inputs were on screen and which values went out.
const send = async (defaults: Values) => {
  await act(async () => {
    root.render(<Harness defaults={defaults} />);
  });
  await settle();
  const names = Object.keys(CONDITIONAL);
  const shown = names.filter(isShown);
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  const payload: Values = mockSubmit.mock.calls[0][0];
  const sent = names.filter(name => isSent(payload, CONDITIONAL[name]));
  return { shown, sent, payload };
};

describe('Create Asset: the inputs of another asset type', () => {
  it.each([
    [
      'a fungible asset',
      link(FUNGIBLE),
      ['precision', 'initialSupply', ...STAKING, ...TRANSFER_PERCENTAGE],
    ],
    ['an NFT', link(NFT), [...MARKET]],
    ['an SFT', link(SFT), ['precision', ...MARKET]],
    [
      'a fungible asset with FPR staking',
      link(FUNGIBLE, { interestType: true }),
      [
        'precision',
        'initialSupply',
        'staking.interestType',
        'staking.minEpochsToClaim',
        ...TRANSFER_PERCENTAGE,
      ],
    ],
  ])(
    'sends for %s the values it shows an input for',
    async (_label, defaults, expected) => {
      const { shown, sent } = await send(defaults);

      expect(shown).toEqual(
        expect.arrayContaining([...expected, ROLE_TRANSFER]),
      );
      expect(shown).toHaveLength(expected.length + 1);
      expect(sent.sort()).toEqual(shown.sort());
    },
  );

  it('sends an NFT without the precision, supply and staking of a link', async () => {
    const { payload } = await send(link(NFT));

    expect(payload).not.toHaveProperty('precision');
    expect(payload).not.toHaveProperty('initialSupply');
    expect(payload).not.toHaveProperty('staking');
    expect(payload.royalties).not.toHaveProperty('transferPercentage');
    expect(payload).toMatchObject({
      type: NFT,
      ticker: 'TST',
      maxSupply: 100,
      royalties: {
        marketPercentage: 2,
        marketFixed: 3,
        splitRoyalties: {
          klv1split: {
            percentTransferFixed: 2,
            percentMarketPercentage: 3,
            percentMarketFixed: 4,
            percentITOFixed: 5,
          },
        },
      },
    });
  });

  it('sends a fungible asset with its precision, supply and staking', async () => {
    const { payload } = await send(link(FUNGIBLE));

    expect(payload.royalties).not.toHaveProperty('marketPercentage');
    expect(payload.royalties).not.toHaveProperty('marketFixed');
    expect(payload).toMatchObject({
      type: FUNGIBLE,
      precision: 6,
      initialSupply: 10,
      staking: { interestType: 0, apr: 9, minEpochsToClaim: 1 },
      royalties: {
        transferPercentage: [{ amount: 7, percentage: 8 }],
        splitRoyalties: {
          klv1split: { percentTransferPercentage: 1, percentITOFixed: 5 },
        },
      },
    });
  });

  it('keeps the rest of FPR staking and drops only its APR', async () => {
    const { payload } = await send(link(FUNGIBLE, { interestType: true }));

    expect(payload.staking).not.toHaveProperty('apr');
    expect(payload.staking).toMatchObject({
      interestType: 1,
      minEpochsToClaim: 1,
    });
  });

  it('sends the transfer role only on a network that shows its switch', async () => {
    mockNetwork = 'Mainnet';
    const { shown, sent, payload } = await send(link(NFT));

    expect(shown).not.toContain(ROLE_TRANSFER);
    expect(sent).not.toContain(ROLE_TRANSFER);
    expect(payload.roles[0]).not.toHaveProperty('hasRoleTransfer');
    expect(payload.roles[0]).toMatchObject({
      address: 'klv1role',
      hasRoleMint: true,
    });
  });

  it('leaves the values of the form itself as they were', async () => {
    const defaults = link(NFT);
    await send(defaults);

    expect(live.getValues()).toMatchObject({
      precision: 6,
      initialSupply: 10,
      staking: { apr: 9 },
      royalties: { transferPercentage: [{ amount: 7, percentage: 8 }] },
    });
  });

  // The wizards send through parseCreateAsset and show their own inputs.
  it('drops nothing in parseCreateAsset, which the wizards share', () => {
    [FUNGIBLE, NFT, SFT].forEach(type => {
      const data = link(type, { interestType: true });
      const names = Object.keys(CONDITIONAL);
      const parsed = parseCreateAsset(data);

      expect(names.filter(name => isSent(parsed, CONDITIONAL[name]))).toEqual(
        names,
      );
    });
  });
});

describe('dropHiddenFields on royalties without a list of splits', () => {
  it.each([
    ['an object', { klv1split: { percentTransferPercentage: 1 } }],
    ['text', 'klv1split'],
    ['nothing', undefined],
  ])(
    'drops the hidden royalties and leaves splits as %s alone',
    (_label, splits) => {
      const data: Values = {
        type: 1,
        royalties: {
          transferPercentage: 5,
          marketPercentage: 3,
          splitRoyalties: splits,
        },
      };

      expect(() => dropHiddenFields(data)).not.toThrow();
      expect(data.royalties).toStrictEqual({
        marketPercentage: 3,
        splitRoyalties: splits,
      });
    },
  );
});
