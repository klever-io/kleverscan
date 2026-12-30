import {
  IQueue,
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import { ICollectionList } from '@/types';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ContractModalProvider, useContractModal } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// Stands in for the form: it renders the send button as the real one does.
jest.mock('@/components/Contract', () => {
  const { createElement } = jest.requireActual('react');
  return {
    __esModule: true,
    default: function MockComponent() {
      const { useMulticontract } = require('@/contexts/contract/multicontract');
      const SubmitButton = require('@/components/Form/SubmitButton').default;
      const { isModal } = useMulticontract();
      return createElement(SubmitButton, { hidden: !isModal });
    },
  };
});

jest.mock('@/components/Form/SubmitButton/useSubmitTransaction', () => ({
  useSubmitTransaction: () => ({ handleSubmit: jest.fn(), txLoading: false }),
}));

jest.mock('@/components/Contract/FeeValue', () => ({
  __esModule: true,
  default: () => null,
  useFeesPending: () => false,
}));

jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/styles/common', () => ({ FlexSpan: 'span' }));

jest.mock('@/components/Form/styles', () => {
  const { createElement } = jest.requireActual('react');
  const plain =
    (testId: string) =>
    ({ children }: { children?: unknown }) =>
      createElement('div', { 'data-testid': testId }, children);

  return {
    SubmitContainer: plain('send'),
    ButtonContainer: plain('send-button'),
    FeeContainer: plain('fee'),
    HiddenSubmitButton: plain('hidden-send'),
  };
});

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

let mockWarningOpen = false;
const mockSetWarningOpen = jest.fn();
const mockResetFormsData = jest.fn();
const mockResetSendOptions = jest.fn();
jest.mock('@/contexts/contract/modals', () => ({
  useModal: () => ({
    warningOpen: mockWarningOpen,
    setWarningOpen: mockSetWarningOpen,
  }),
}));
jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    resetFormsData: mockResetFormsData,
    resetSendOptions: mockResetSendOptions,
  }),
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

jest.mock('@/views/create-transaction', () => {
  const { createElement } = jest.requireActual('react');
  return {
    QueueItemContainer: ({
      children,
      visible,
    }: {
      children?: unknown;
      visible?: boolean;
    }) => createElement('div', { 'data-visible': String(visible) }, children),
  };
});

jest.mock('@/assets/status', () => ({ getStatusIcon: jest.fn() }));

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

jest.mock('@/contexts/contractModal/styles', () => {
  const { createElement } = jest.requireActual('react');
  const button = ({
    children,
    onClick,
  }: {
    children?: unknown;
    onClick?: () => void;
  }) => createElement('button', { 'data-testid': 'opener', onClick }, children);

  return { ActionItem: button, ButtonModal: button };
});

type Query = Record<string, string | string[] | undefined>;

const mockRouter = {
  pathname: '/account/[account]',
  isReady: true,
  query: {} as Query,
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('next/router', () => ({ useRouter: () => mockRouter }));

const PAGE = '/create-transaction';
const ACCOUNT_PAGE = '/account/[account]';
const ACCOUNT_QUERY = { account: 'klv1abc' };
const RECEIVER =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';

const ASSET = {
  label: 'TST-AAAA',
  value: 'TST-AAAA',
  assetId: 'TST-AAAA',
} as ICollectionList;

let context: ReturnType<typeof useMulticontract>;
let container: HTMLDivElement;
let root: Root;

const Capture: React.FC = () => {
  context = useMulticontract();
  return null;
};

// The Unfreeze button on a bucket row of an account.
const Opener: React.FC = () => {
  const { getInteractionsButtons } = useContractModal();
  const [UnfreezeButton] = React.useMemo(
    () =>
      getInteractionsButtons([
        {
          title: 'Unfreeze',
          contractType: 'UnfreezeContract',
          defaultValues: { collection: 'KLV', bucketID: 'b1' },
        },
      ]),
    [getInteractionsButtons],
  );
  return <UnfreezeButton />;
};

const render = () =>
  act(() => {
    root.render(
      <MulticontractProvider>
        <ContractModalProvider>
          <Capture />
          <Opener />
        </ContractModalProvider>
      </MulticontractProvider>,
    );
  });

const load = (pathname: string, query: Query = {}) => {
  mockRouter.pathname = pathname;
  mockRouter.query = { ...query };
  render();
};

// A link inside the site, or Back: the providers stay mounted.
const navigate = load;

// What a keystroke in a field does on the same page.
const rewriteQuery = (query: Query) => {
  mockRouter.query = { ...query };
  render();
};

const popup = () => document.body.querySelector('[data-testid="backdrop"]');

const clickOpener = () =>
  act(() => {
    container
      .querySelector('[data-testid="opener"]')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

const closePopup = () =>
  act(() => {
    popup()?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  });

const pickAsset = () => {
  act(() => context.setCollection(ASSET));
  act(() => context.setSelectedRoyaltiesFees(5));
};

const defaultsOf = (item: IQueue): unknown =>
  (item.ref.props as { defaultValues: unknown }).defaultValues;

const UNFREEZE_DEFAULTS = { collection: 'KLV', bucketID: 'b1' };

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.isReady = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('entering the create-transaction page', () => {
  it('starts a load with a link from the type and the allowed keys of the link', () => {
    load(PAGE, {
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({
        collection: 'KLV',
        amount: 3,
        receiver: RECEIVER,
      }),
    });

    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'KLV',
      amount: 3,
    });
    expect(context.isMultiContract).toBe(false);
  });

  it('starts a load without a link as an empty Transfer', () => {
    load(PAGE);

    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('TransferContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('replaces the form a popup left by the type of a link inside the site', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    clickOpener();
    pickAsset();
    closePopup();
    expect(context.queue[0].contractType).toBe('UnfreezeContract');

    navigate(PAGE, { contract: 'ConfigITOContract' });

    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('ConfigITOContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
    expect(context.queue[0].collection).toBeUndefined();
    expect(context.queue[0].royaltiesFeeAmount).toBeUndefined();
    expect(context.selectedContractType).toBe('ConfigITOContract');
  });

  it('starts an empty Transfer when it is entered without a link', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    clickOpener();
    closePopup();

    navigate(PAGE);

    expect(context.queue[0].contractType).toBe('TransferContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('keeps only the keys of its form from a link inside the site', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);

    navigate(PAGE, {
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({
        collection: 'KLV',
        amount: 3,
        receiver: RECEIVER,
        anything: { at: 'all' },
      }),
    });

    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'KLV',
      amount: 3,
    });
  });

  // The same form instance would read the values on screen back in.
  it('mounts a new form, also when the type stays the same', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    const stale = context.queue[0].ref;
    expect(context.queue[0].contractType).toBe('TransferContract');

    navigate(PAGE);

    expect(context.queue[0].contractType).toBe('TransferContract');
    expect(context.queue[0].ref.key).not.toBe(stale.key);
  });

  it('keeps the mounted form when the switch to several contracts resets it', () => {
    load(PAGE);
    const form = context.queue[0].ref;

    act(() => context.setIsMultiContract(true));

    expect(context.queue[0].ref).not.toBe(form);
    expect(context.queue[0].ref.key).toBe(form.key);
  });

  it('waits for the router before it reads the link', () => {
    mockRouter.isReady = false;
    load(PAGE, { contract: 'FreezeContract' });
    expect(context.queue).toHaveLength(0);

    mockRouter.isReady = true;
    render();

    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('FreezeContract');
  });

  it.each([
    ['closes a warning left open and drops what it would send', true],
    ['drops what it collected and touches no warning that is not open', false],
  ])('%s when its popup closes', (_label, open) => {
    mockWarningOpen = open;
    mockSetWarningOpen.mockClear();
    mockResetFormsData.mockClear();
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    clickOpener();
    expect(popup()).not.toBeNull();

    navigate(PAGE, {});

    expect(popup()).toBeNull();
    expect(mockResetFormsData).toHaveBeenCalledTimes(1);
    expect(mockSetWarningOpen.mock.calls).toEqual(open ? [[false]] : []);
    mockWarningOpen = false;
  });

  it('closes a popup that is still open and starts the form of its link', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    clickOpener();
    expect(popup()).not.toBeNull();
    expect(context.isModal).toBe(true);

    navigate(PAGE, { ...ACCOUNT_QUERY, contract: 'FreezeContract' });

    expect(popup()).toBeNull();
    expect(context.isModal).toBe(false);
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('restores the draft in the URL when Back returns to it', () => {
    load(PAGE);
    const draft = {
      contract: 'TransferContract',
      contractDetails: JSON.stringify({ amount: 4, receiver: RECEIVER }),
    };
    rewriteQuery(draft);
    navigate('/blocks');

    navigate(PAGE, draft);

    expect(context.queue[0].contractType).toBe('TransferContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({
      amount: 4,
      receiver: RECEIVER,
    });
  });

  it('does not reset the form when typing rewrites the query', () => {
    load(PAGE, { contract: 'TransferContract' });
    pickAsset();
    const form = context.queue[0].ref;

    rewriteQuery({
      contract: 'TransferContract',
      contractDetails: JSON.stringify({ amount: 4, receiver: RECEIVER }),
    });

    expect(context.queue[0].ref).toBe(form);
    expect(context.queue[0].collection).toBe(ASSET);
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('does not reset the form when its own picker switches the type', () => {
    load(PAGE, { contract: 'TransferContract' });
    const form = context.queue[0].ref;

    act(() => context.setSelectedContractAndQuery('FreezeContract'));
    render();

    expect(context.queue[0].ref).toBe(form);
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(mockRouter.query).toEqual({ contract: 'FreezeContract' });
  });

  it('leaves the form of a popup alone while it opens and closes elsewhere', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    clickOpener();
    const form = context.queue[0].ref;
    expect(defaultsOf(context.queue[0])).toStrictEqual(UNFREEZE_DEFAULTS);

    render();
    closePopup();

    expect(context.queue[0].ref).toBe(form);
    expect(context.queue[0].contractType).toBe('UnfreezeContract');
  });
});

describe('several contracts in one transaction', () => {
  const startQueue = () => {
    act(() => context.setIsMultiContract(true));
    act(() => context.addToQueue());
  };

  it('still starts on the page from the type on screen and empties the link', () => {
    load(PAGE, { contract: 'FreezeContract' });
    pickAsset();

    startQueue();

    expect(context.isMultiContract).toBe(true);
    expect(context.queue).toHaveLength(2);
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(context.queue[0].collection).toBe(ASSET);
    expect(context.selectedId).toBe(context.queue[1].elementId);
    expect(mockRouter.query).toEqual({});
  });

  it('still goes back to one form when switched off on the page', () => {
    load(PAGE, { contract: 'FreezeContract' });
    startQueue();

    act(() => context.setIsMultiContract(false));

    expect(context.isMultiContract).toBe(false);
    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('TransferContract');
  });

  it('ends when the page is left', () => {
    load(PAGE);
    startQueue();

    navigate(ACCOUNT_PAGE, ACCOUNT_QUERY);

    expect(context.isMultiContract).toBe(false);
  });

  it('opens a popup on another page as one form of its own type with a send button', () => {
    load(PAGE);
    startQueue();
    navigate(ACCOUNT_PAGE, ACCOUNT_QUERY);

    clickOpener();

    expect(context.isMultiContract).toBe(false);
    expect(context.isModal).toBe(true);
    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('UnfreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual(UNFREEZE_DEFAULTS);
    expect(context.selectedId).toBe(context.queue[0].elementId);
    expect(popup()?.querySelector('[data-visible="true"]')).not.toBeNull();
    expect(popup()?.querySelector('[data-testid="send"]')).not.toBeNull();
    expect(popup()?.querySelector('[data-testid="hidden-send"]')).toBeNull();
  });

  // Whatever left the switch on: the popup does not depend on the page.
  it('is ended by a popup itself, which keeps its own type and values', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    startQueue();
    expect(context.isMultiContract).toBe(true);
    expect(context.queue[0].contractType).toBe('TransferContract');

    clickOpener();
    render();

    expect(context.isMultiContract).toBe(false);
    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('UnfreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual(UNFREEZE_DEFAULTS);
    expect(popup()?.querySelector('[data-testid="send"]')).not.toBeNull();
    expect(popup()?.querySelector('[data-testid="hidden-send"]')).toBeNull();
  });

  it('is off with one fresh form when the page is entered again', () => {
    load(PAGE, { contract: 'FreezeContract' });
    pickAsset();
    startQueue();
    navigate('/blocks');

    navigate(PAGE);

    expect(context.isMultiContract).toBe(false);
    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('TransferContract');
    expect(context.queue[0].collection).toBeUndefined();
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });
});

describe('a popup of a link on the home page', () => {
  it('opens with the type and the values of the link and keeps the link', () => {
    const link = {
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({
        collection: 'KLV',
        amount: 3,
        receiver: RECEIVER,
      }),
    };

    load('/', link);

    expect(popup()).not.toBeNull();
    expect(context.queue).toHaveLength(1);
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({
      collection: 'KLV',
      amount: 3,
    });
    expect(mockRouter.query).toEqual(link);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('gives a link that names an unknown type none of its values', () => {
    load('/', {
      contract: 'NopeContract',
      contractDetails: JSON.stringify({ amount: 1, receiver: RECEIVER }),
    });

    expect(popup()).not.toBeNull();
    expect(context.queue).toHaveLength(1);
    expect(defaultsOf(context.queue[0])).toStrictEqual({});
  });

  it('still writes the type of a clicked opener into the URL', () => {
    load('/');
    expect(popup()).toBeNull();

    clickOpener();

    expect(context.queue[0].contractType).toBe('UnfreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual(UNFREEZE_DEFAULTS);
    expect(mockRouter.query).toEqual({ contract: 'UnfreezeContract' });
  });

  it('stays open while its form rewrites the query', () => {
    load('/', { contract: 'FreezeContract' });

    rewriteQuery({
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({ amount: 4 }),
    });

    expect(popup()).not.toBeNull();
    expect(context.queue[0].contractType).toBe('FreezeContract');
  });
});

describe('what an earlier form set in Advanced options', () => {
  it('is reset when a popup starts, and not again while it stays open', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    expect(mockResetSendOptions).not.toHaveBeenCalled();

    clickOpener();
    expect(popup()).not.toBeNull();
    expect(mockResetSendOptions).toHaveBeenCalledTimes(1);

    // A keystroke in the popup renders it again: what was typed stays.
    rewriteQuery({ ...ACCOUNT_QUERY, contract: 'UnfreezeContract' });
    expect(popup()).not.toBeNull();
    expect(mockResetSendOptions).toHaveBeenCalledTimes(1);
  });

  it('is reset again for the popup after it', () => {
    load(ACCOUNT_PAGE, ACCOUNT_QUERY);
    clickOpener();
    closePopup();
    expect(popup()).toBeNull();

    clickOpener();

    expect(mockResetSendOptions).toHaveBeenCalledTimes(2);
  });
});
