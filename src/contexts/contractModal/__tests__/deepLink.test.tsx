import {
  IQueue,
  MulticontractProvider,
  useMulticontract,
} from '@/contexts/contract/multicontract';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ContractModalProvider, useContractModal } from '..';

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

const mockRouter = {
  pathname: '/account/[account]',
  isReady: true,
  query: {} as Record<string, string | string[] | undefined>,
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('next/router', () => ({ useRouter: () => mockRouter }));

const STALE_DETAILS = JSON.stringify({
  collection: 'X-1234',
  amount: 12,
  receiver: 'klv1other',
});

let context: ReturnType<typeof useMulticontract>;
let container: HTMLDivElement;
let root: Root;

const Capture: React.FC = () => {
  context = useMulticontract();
  return null;
};

// The Freeze button on the KLV row of an account.
const Opener: React.FC = () => {
  const { getInteractionsButtons } = useContractModal();
  const [FreezeButton] = React.useMemo(
    () =>
      getInteractionsButtons([
        {
          title: 'Freeze',
          contractType: 'FreezeContract',
          defaultValues: { collection: 'KLV' },
        },
      ]),
    [getInteractionsButtons],
  );
  return <FreezeButton />;
};

const loadPage = () =>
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

const defaultsOf = (item: IQueue): unknown =>
  (item.ref.props as { defaultValues: unknown }).defaultValues;

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.query = { account: 'klv1abc' };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('the popup of a link on first load', () => {
  it('opens with the type and the values of the link and keeps the link', () => {
    const link = {
      account: 'klv1abc',
      contract: 'FreezeContract',
      contractDetails: JSON.stringify({
        collection: 'X-1234',
        amount: 3,
        receiver: 'klv1x',
      }),
    };
    mockRouter.query = { ...link };

    loadPage();

    expect(popup()).not.toBeNull();
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toEqual({
      collection: 'X-1234',
      amount: 3,
    });
    expect(mockRouter.query).toEqual(link);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('a button of the page', () => {
  it('opens its own popup over details a reload left in the URL', () => {
    mockRouter.query = { account: 'klv1abc', contractDetails: STALE_DETAILS };
    loadPage();
    expect(popup()).toBeNull();

    clickOpener();

    expect(popup()).not.toBeNull();
    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({ collection: 'KLV' });
    expect(mockRouter.query).toEqual({ account: 'klv1abc' });
  });

  it('is not taken for the link after the popup of a link was closed', () => {
    mockRouter.query = {
      account: 'klv1abc',
      contract: 'TransferContract',
      contractDetails: STALE_DETAILS,
    };
    loadPage();
    closePopup();
    expect(popup()).toBeNull();
    // Browser Back brings the link back without opening anything.
    mockRouter.query = {
      account: 'klv1abc',
      contract: 'TransferContract',
      contractDetails: STALE_DETAILS,
    };

    clickOpener();

    expect(context.queue[0].contractType).toBe('FreezeContract');
    expect(defaultsOf(context.queue[0])).toStrictEqual({ collection: 'KLV' });
    expect(mockRouter.query).toEqual({ account: 'klv1abc' });
  });
});
