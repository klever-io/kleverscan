import ModalContract, {
  IModalContract,
} from '@/components/Contract/ModalContract';
import { ICollectionList } from '@/types';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  IQueue,
  MulticontractProvider,
  useMulticontract,
} from '../multicontract';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/components/Contract', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/components/Contract/utils', () => ({
  getType: jest.fn(() => 0),
}));

jest.mock('@/services/requests/pool', () => ({
  getParsedAssetPool: jest.fn(),
}));

// As the real one: the new query is readable at once, then the URL follows.
jest.mock('@/utils', () => ({
  setQueryAndRouter: (
    query: Record<string, unknown>,
    router: { query: unknown; push: () => void },
  ) => {
    router.query = { ...query };
    router.push();
  },
}));

jest.mock('@/contexts/mobile', () => ({
  useMobile: () => ({ isTablet: false }),
}));

jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 0, bandwidthFeeMultiplier: 1 }),
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isFetching: false }),
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('@/components/Form/AdvancedOptions', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/components/Modals/Warning', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/pages/create-transaction', () => ({ warningMessage: '' }));

jest.mock('@/views/create-transaction', () => ({
  QueueItemContainer: () => null,
}));

jest.mock('@/components/Contract/ModalContract/styles', () => {
  const { createElement } = jest.requireActual('react');
  const plain =
    (testId: string) =>
    ({
      children,
      onMouseDown,
    }: {
      children?: unknown;
      onMouseDown?: () => void;
    }) =>
      createElement('div', { 'data-testid': testId, onMouseDown }, children);

  return {
    Container: plain('backdrop'),
    Content: plain('content'),
    TitleContent: plain('title'),
  };
});

const mockSetOpenModal = jest.fn();

jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ setOpenModal: mockSetOpenModal }),
}));

const mockRouter = {
  pathname: '/account/[account]',
  isReady: true,
  query: {} as Record<string, string | string[] | undefined>,
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('next/router', () => ({ useRouter: () => mockRouter }));

const ASSET_X = {
  label: 'X-1234',
  value: 'X-1234',
  assetId: 'X-1234',
} as ICollectionList;

const TRANSFER: IModalContract = {
  title: 'Transfer',
  contractType: 'TransferContract',
};

// What the app-level provider opens for a `?contract=` link.
const DEEP_LINK: IModalContract = {
  title: '',
  contractType: 'TransferContract',
  fromLink: true,
};

const STALE_DETAILS = JSON.stringify({
  collection: 'X-1234',
  amount: 12,
  receiver: 'klv1other',
});

const freezeOf = (defaultValues: unknown): IModalContract => ({
  title: 'Freeze',
  contractType: 'FreezeContract',
  defaultValues,
});

let context: ReturnType<typeof useMulticontract>;
let container: HTMLDivElement;
let root: Root;

const Capture: React.FC = () => {
  context = useMulticontract();
  return null;
};

const render = (modal?: IModalContract) =>
  act(() => {
    root.render(
      <MulticontractProvider>
        <Capture />
        {modal && <ModalContract {...modal} />}
      </MulticontractProvider>,
    );
  });

// The provider is long mounted when a popup opens: its own reset comes first.
const openPopup = (modal: IModalContract) => {
  render();
  render(modal);
};

const closePopup = () => {
  mockSetOpenModal.mockClear();
  act(() => {
    container
      .querySelector('[data-testid="backdrop"]')
      ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  });
  expect(mockSetOpenModal).toHaveBeenCalledWith(false);
  render();
};

const pickAsset = () => {
  act(() => context.setCollection(ASSET_X));
  act(() => context.setCollectionAssetId(7));
  act(() => context.setSelectedRoyaltiesFees(5));
};

const defaultsOf = (item: IQueue): unknown =>
  (item.ref.props as { defaultValues: unknown }).defaultValues;

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.pathname = '/account/[account]';
  mockRouter.query = { account: 'klv1abc' };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('a popup after an earlier popup', () => {
  it('does not start with the asset, NFT id and royalty of the earlier one', () => {
    openPopup(TRANSFER);
    pickAsset();
    expect(context.queue[0]).toMatchObject({
      collection: ASSET_X,
      collectionAssetId: 7,
      royaltiesFeeAmount: 5,
    });
    closePopup();

    openPopup(freezeOf({ collection: 'KLV' }));

    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(context.queue[0].collection).toBeUndefined();
    expect(context.queue[0].collectionAssetId).toBeUndefined();
    expect(context.queue[0].royaltiesFeeAmount).toBeUndefined();
    expect(defaultsOf(context.queue[0])).toEqual({ collection: 'KLV' });
  });

  it('takes the defaults and the type of its own opener, not of the link the earlier one left', () => {
    mockRouter.query = {
      account: 'klv1abc',
      contract: 'TransferContract',
    };
    openPopup(DEEP_LINK);
    // The asset picker writes a pick into the link.
    mockRouter.query = {
      ...mockRouter.query,
      contractDetails: JSON.stringify({ collection: 'X-1234' }),
    };
    closePopup();

    openPopup(freezeOf({ collection: 'KLV' }));

    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toEqual({ collection: 'KLV' });
  });

  it.each([
    ['the Assets tab', 'FreezeContract', { collection: 'TST-AAAA' }],
    ['the Buckets tab', 'WithdrawContract', { withdrawType: 0 }],
    ['an address link', 'TransferContract', { receiver: 'klv1abc' }],
  ])('gets the preset of %s', (_label, contractType, defaultValues) => {
    openPopup(TRANSFER);
    pickAsset();
    closePopup();

    openPopup({ title: '', contractType, defaultValues });

    expect(context.queue[0].contractType).toBe(contractType);
    expect(defaultsOf(context.queue[0])).toEqual(defaultValues);
  });
});

// A reload with a popup open, or browser Back, leaves a link nobody closed.
describe('a popup opened by a click over a link left in the URL', () => {
  it.each([
    ['details', { contractDetails: STALE_DETAILS }],
    [
      'a type and details',
      { contract: 'TransferContract', contractDetails: STALE_DETAILS },
    ],
  ])(
    'takes the type and every default of its opener over %s',
    (_label, link) => {
      mockRouter.query = { account: 'klv1abc', ...link };

      openPopup(freezeOf({ collection: 'KLV' }));

      expect(context.queue[0].contractType).toBe('FreezeContract');
      expect(defaultsOf(context.queue[0])).toStrictEqual({ collection: 'KLV' });
    },
  );

  it('starts empty for an opener that names a type and no defaults', () => {
    mockRouter.query = {
      account: 'klv1abc',
      contract: 'TransferContract',
      contractDetails: STALE_DETAILS,
    };

    // The shape of the home page shortcuts.
    openPopup({
      title: 'Freeze Contract',
      contractType: 'FreezeContract',
      closeQuickAccessModal: jest.fn(),
    });

    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('takes that link out of the URL and leaves the page its own keys', () => {
    mockRouter.query = {
      account: 'klv1abc',
      tab: 'Assets',
      contract: 'TransferContract',
      contractDetails: STALE_DETAILS,
    };
    const pageQuery = { account: 'klv1abc', tab: 'Assets' };

    openPopup(freezeOf({ collection: 'KLV' }));

    expect(mockRouter.query).toEqual(pageQuery);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith(
      { pathname: '/account/[account]', query: pageQuery },
      undefined,
      { shallow: true, scroll: false },
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('leaves alone what its own form writes into the URL afterwards', () => {
    mockRouter.query = { account: 'klv1abc', contractDetails: STALE_DETAILS };
    const modal = freezeOf({ collection: 'KLV' });
    openPopup(modal);
    mockRouter.replace.mockClear();
    const typed = JSON.stringify({ collection: 'KLV', amount: 4 });
    mockRouter.query = { ...mockRouter.query, contractDetails: typed };

    render(modal);

    expect(mockRouter.query).toEqual({
      account: 'klv1abc',
      contractDetails: typed,
    });
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({ collection: 'KLV' });
  });
});

describe('closing a popup', () => {
  it('takes contract and contractDetails out of the URL and leaves the page its own keys', () => {
    mockRouter.query = {
      account: 'klv1abc',
      tab: 'Assets',
      page: '2',
      contract: 'TransferContract',
      contractDetails: JSON.stringify({ amount: 1 }),
    };
    const pageQuery = { account: 'klv1abc', tab: 'Assets', page: '2' };
    openPopup(DEEP_LINK);

    closePopup();

    expect(mockRouter.query).toEqual(pageQuery);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith(
      { pathname: '/account/[account]', query: pageQuery },
      undefined,
      { shallow: true, scroll: false },
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('does not navigate when the popup left nothing in the URL', () => {
    mockRouter.query = { account: 'klv1abc', tab: 'Assets' };
    openPopup(TRANSFER);

    closePopup();

    expect(mockRouter.query).toEqual({ account: 'klv1abc', tab: 'Assets' });
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('a popup from a link', () => {
  it('opens with the type and the values of the link and keeps the link while open', () => {
    const contractDetails = JSON.stringify({ collection: 'KLV', amount: 3 });
    mockRouter.query = {
      account: 'klv1abc',
      contract: 'FreezeContract',
      contractDetails,
    };

    openPopup(DEEP_LINK);

    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toEqual({
      collection: 'KLV',
      amount: 3,
    });
    expect(mockRouter.query).toEqual({
      account: 'klv1abc',
      contract: 'FreezeContract',
      contractDetails,
    });
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('drops the keys its form has no field for', () => {
    mockRouter.query = {
      account: 'klv1abc',
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({
        collection: 'KLV',
        amount: 3,
        receiver: 'klv1x',
        kda: 'X-1234',
        assetId: 'X-1234',
        anything: { at: 'all' },
      }),
    };

    openPopup(DEEP_LINK);

    expect(defaultsOf(context.queue[0])).toEqual({
      collection: 'KLV',
      amount: 3,
    });
  });

  it('passes the same keys when they come from an opener', () => {
    const defaultValues = { amount: 3, assetId: 'X-1234', receiver: 'klv1x' };

    openPopup(freezeOf(defaultValues));

    expect(defaultsOf(context.queue[0])).toEqual(defaultValues);
  });
});

describe('the create-transaction page', () => {
  beforeEach(() => {
    mockRouter.pathname = '/create-transaction';
    mockRouter.query = { contract: 'TransferContract' };
  });

  it('keeps the asset, NFT id and royalty on a reset without arguments', () => {
    render();
    pickAsset();

    act(() => context.resetForms());

    expect(context.queue[0]).toMatchObject({
      collection: ASSET_X,
      collectionAssetId: 7,
      royaltiesFeeAmount: 5,
    });
  });

  it('keeps them on the switch to several contracts', () => {
    render();
    pickAsset();

    act(() => context.setIsMultiContract(true));

    expect(context.queue[0]).toMatchObject({
      collection: ASSET_X,
      collectionAssetId: 7,
      royaltiesFeeAmount: 5,
    });
  });

  it('adds no asset to the defaults on the first load', () => {
    render();

    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('puts the kept asset and NFT id into the defaults of the new form', () => {
    render();
    pickAsset();

    act(() => context.setIsMultiContract(true));

    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'X-1234',
      collectionAssetId: 7,
    });
  });

  it('gives a kept asset without an NFT id the empty id of a fresh pick', () => {
    render();
    act(() => context.setCollection(ASSET_X));

    act(() => context.resetForms());

    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'X-1234',
      collectionAssetId: '',
    });
  });

  it('adds the kept asset to a link that names none', () => {
    render();
    pickAsset();
    mockRouter.query = {
      contract: 'TransferContract',
      contractDetails: JSON.stringify({ amount: 3, collection: '' }),
    };

    act(() => context.resetForms());

    expect(defaultsOf(context.queue[0])).toStrictEqual({
      amount: 3,
      collection: 'X-1234',
      collectionAssetId: 7,
    });
    expect(context.queue[0].collection).toBe(ASSET_X);
  });

  it('lets a link with another asset win and keeps nothing of the picked one', () => {
    render();
    pickAsset();
    mockRouter.query = {
      contract: 'TransferContract',
      contractDetails: JSON.stringify({ collection: 'Y-5678', amount: 3 }),
    };

    act(() => context.resetForms());

    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'Y-5678',
      amount: 3,
    });
    expect(context.queue[0].collection).toBeUndefined();
    expect(context.queue[0].collectionAssetId).toBeUndefined();
    expect(context.queue[0].royaltiesFeeAmount).toBeUndefined();
  });

  it('keeps the picked asset under a link that names it, and the NFT id of the link', () => {
    render();
    pickAsset();
    mockRouter.query = {
      contract: 'TransferContract',
      contractDetails: JSON.stringify({
        collection: 'X-1234',
        collectionAssetId: 3,
      }),
    };

    act(() => context.resetForms());

    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'X-1234',
      collectionAssetId: 3,
    });
    expect(context.queue[0].collection).toBe(ASSET_X);
  });

  it('does not put the kept asset into a form that has no asset field', () => {
    render();
    pickAsset();
    mockRouter.query = { contract: 'CancelMarketOrderContract' };

    act(() => context.resetForms());

    expect(context.queue[0].contractType).toBe('CancelMarketOrderContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('drops the keys of a link that its form has no field for', () => {
    mockRouter.query = {
      contract: 'ConfigITOContract',
      contractDetails: JSON.stringify({
        collection: 'TST-AAAA',
        packInfo: [{ currencyId: 'KLV', packs: [{ amount: 1, price: 2 }] }],
        triggerType: 1,
        receiver: 'klv1x',
      }),
    };

    render();

    expect(defaultsOf(context.queue[0])).toEqual({
      collection: 'TST-AAAA',
      packInfo: [{ currencyId: 'KLV', packs: [{ amount: 1, price: 2 }] }],
    });
  });

  it('reads the type and the values of the link on a reset without arguments', () => {
    mockRouter.query = {
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({
        collection: 'KLV',
        amount: 3,
        receiver: 'klv1x',
      }),
    };
    render();

    act(() => context.resetForms());

    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toEqual({
      collection: 'KLV',
      amount: 3,
    });
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('lets nothing of a link through for a type that has no form', () => {
    mockRouter.query = {
      contract: 'NopeContract',
      contractDetails: JSON.stringify({ amount: 1, collection: 'KLV' }),
    };

    render();

    expect(context.queue[0].contractType).toBe('NopeContract');
    expect(defaultsOf(context.queue[0])).toEqual({});
  });
});
