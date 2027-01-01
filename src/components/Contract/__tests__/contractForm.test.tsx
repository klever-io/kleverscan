import { sumAllRoyaltiesFees } from '@/components/Contract/MultiContract';
import theme from '@/styles/theme';
import { fireEvent, screen } from '@testing-library/dom';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import Contract from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockHandleSubmit = jest.fn();
const mockBroadcasting = { current: false };
let mockQueue: {
  elementId: number;
  contractType: string;
  collection?: unknown;
  royaltiesFeeAmount?: number;
  metadata?: string;
}[] = [];
let mockTypeChanges: string[] = [];
let mockRoyaltyWrites: number[] = [];

jest.mock(
  'next/dynamic',
  () => () => jest.requireActual('react-select').default,
);
jest.mock('next/link', () => ({ __esModule: true, default: () => null }));
jest.mock('clipboard-polyfill', () => ({ writeText: jest.fn() }));
jest.mock('react-toastify', () => ({ toast: { info: jest.fn() } }));
jest.mock('@/components/Contract/FeeValue', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Copy', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Form/Metadata', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Form/SubmitButton', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Loader', () => ({ InlineLoader: () => null }));
jest.mock('@/components/Loader/styles', () => ({ Loader: () => null }));
jest.mock('@/components/Modals/ConfirmPayload', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Contract/utils', () => ({ contractsDescription: {} }));
jest.mock('@/utils/hooks', () => {
  const mockReact = jest.requireActual('react');
  return {
    useForceUpdate: () => {
      const [, setCount] = mockReact.useState(0);
      return () => setCount((count: number) => count + 1);
    },
  };
});
jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    txLoading: false,
    txHash: null,
    setTxHash: jest.fn(),
    handleSubmit: mockHandleSubmit,
    isMultisig: { current: false },
    broadcasting: mockBroadcasting,
    contractOptions: [
      { label: 'Transfer', value: 'TransferContract' },
      { label: 'Freeze', value: 'FreezeContract' },
    ],
    payload: null,
  }),
}));
jest.mock('@/contexts/contract/fees', () => ({
  useFees: () => ({ getKappFee: () => 1 }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    queue: mockQueue,
    isMultiContract: mockQueue.length > 1,
    isModal: false,
    clearQuery: jest.fn(),
    // Like the real setters: they write into the selected queue item.
    setCollection: (collection?: unknown) => {
      mockQueue[0].collection = collection;
    },
    setSelectedRoyaltiesFees: (amount: number) => {
      mockRoyaltyWrites.push(amount);
      mockQueue[0].royaltiesFeeAmount = amount;
    },
    setSelectedContractAndQuery: (contractType: string) => {
      mockTypeChanges.push(contractType);
    },
    setMetadata: (metadata: string, elementId = 0) => {
      const item = mockQueue.find(entry => entry.elementId === elementId);
      if (item) item.metadata = metadata;
    },
  }),
}));
// A real form on the page's react-hook-form context, with two required fields.
jest.mock('@/components/TransactionForms/CustomForms', () => {
  const mockReact = jest.requireActual('react');
  const { useFormContext } = jest.requireActual('react-hook-form');
  const required = 'This field is required';
  return {
    RenderContract: ({ contractProps }: any) => {
      const { register, handleSubmit, formState } = useFormContext();
      return mockReact.createElement(
        'form',
        { onSubmit: handleSubmit(contractProps.handleFormSubmit) },
        mockReact.createElement('input', {
          ...register('amount', { valueAsNumber: true, required }),
        }),
        mockReact.createElement('input', {
          ...register('receiver', { required }),
        }),
        Object.keys(formState.errors).map(name =>
          mockReact.createElement('span', { key: name, role: 'alert' }, name),
        ),
      );
    },
  };
});

let root: Root;
let host: HTMLDivElement;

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

const mount = async (queueLength: number, defaultValues: any = null) => {
  mockQueue = Array.from({ length: queueLength }, (_, elementId) => ({
    elementId,
    contractType: 'TransferContract',
  }));
  act(() => {
    root.render(
      <ThemeProvider theme={theme}>
        <Contract elementId={0} defaultValues={defaultValues} />
      </ThemeProvider>,
    );
  });
  await settle();
};

const field = (name: string) =>
  host.querySelector(`input[name="${name}"]`) as HTMLInputElement;

const type = async (name: string, value: string) => {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  await act(async () => {
    setValue?.call(field(name), value);
    field(name).dispatchEvent(new Event('input', { bubbles: true }));
  });
};

// Submits the one form, as Enter in a field does. Returns the submit event.
const submitForm = async () => {
  let submitEvent: Event | undefined;
  const capture = (event: Event) => (submitEvent = event);
  window.addEventListener('submit', capture, true);
  await act(async () => {
    (host.querySelector('form') as HTMLFormElement).requestSubmit();
  });
  await settle();
  window.removeEventListener('submit', capture, true);
  return submitEvent as Event;
};

const clickClear = async () => {
  const button = Array.from(host.querySelectorAll('button')).find(
    item => item.textContent === 'Clear form',
  ) as HTMLButtonElement;
  await act(async () => {
    button.click();
  });
  await settle();
};

// Picks another type in the "Transaction type" selector.
const switchType = async (label: string) => {
  const input = host.querySelector('.react-select__input') as HTMLInputElement;
  await act(async () => {
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowDown', keyCode: 40 });
  });
  const option = Array.from(
    host.querySelectorAll('.react-select__option'),
  ).find(item => item.textContent === label) as HTMLElement;
  await act(async () => {
    fireEvent.click(option);
  });
  await settle();
};

const TKN = { value: 'TKN', label: 'TKN', precision: 2, isNFT: false };
const LINK = {
  amount: 10.5,
  receiver: 'klv1link',
  collection: 'TKN',
  collectionAssetId: '3',
};

// A shared link with an asset that carries a royalty, as the picker left it.
const mountLinkWithRoyalty = async () => {
  await mount(1, LINK);
  mockQueue[0].collection = TKN;
  mockQueue[0].royaltiesFeeAmount = 1.5;
};

const submitted = () => mockHandleSubmit.mock.calls[0][0];

const alerts = () =>
  Array.from(host.querySelectorAll('[role="alert"]'))
    .map(item => item.textContent)
    .sort();

beforeEach(() => {
  mockHandleSubmit.mockReset();
  mockBroadcasting.current = false;
  mockTypeChanges = [];
  mockRoyaltyWrites = [];
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});

describe('the transaction type selector', () => {
  it('is not disabled', async () => {
    await mount(1);

    expect(host.querySelector('.react-select__control')).not.toBeNull();
    expect(
      host.querySelector('.react-select__control--is-disabled'),
    ).toBeNull();
    expect(
      (host.querySelector('.react-select__input') as HTMLInputElement).disabled,
    ).toBe(false);
  });
});

describe('submitting the form of a queue item', () => {
  it('hands a single form to handleSubmit with its queue item id', async () => {
    await mount(1);
    await type('amount', '10.5');
    await type('receiver', 'klv1receiver');

    await submitForm();

    expect(mockHandleSubmit).toHaveBeenCalledTimes(1);
    expect(mockHandleSubmit).toHaveBeenCalledWith(
      { amount: 10.5, receiver: 'klv1receiver' },
      '',
      'TransferContract',
      0,
    );
  });

  it('blocks a form of a queue that is submitted on its own', async () => {
    await mount(2);
    await type('amount', '10.5');
    await type('receiver', 'klv1receiver');

    const event = await submitForm();

    expect(mockHandleSubmit).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('lets a form of a queue through while the queue is broadcast', async () => {
    await mount(2);
    await type('amount', '10.5');
    await type('receiver', 'klv1receiver');
    mockBroadcasting.current = true;

    await submitForm();

    expect(mockHandleSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('Clear form', () => {
  it('empties typed values: the next submit fails on the required fields', async () => {
    await mount(1);
    await type('amount', '10.5');
    await type('receiver', 'klv1receiver');

    await clickClear();
    expect(field('amount').value).toBe('');
    expect(field('receiver').value).toBe('');
    await submitForm();

    expect(mockHandleSubmit).not.toHaveBeenCalled();
    expect(alerts()).toEqual(['amount', 'receiver']);
  });

  it('does not bring back the values of a shared link', async () => {
    await mount(1, { amount: 10.5, receiver: 'klv1link' });
    expect(field('amount').value).toBe('10.5');

    await clickClear();
    expect(field('amount').value).toBe('');
    expect(field('receiver').value).toBe('');
    await submitForm();

    expect(mockHandleSubmit).not.toHaveBeenCalled();
    expect(alerts()).toEqual(['amount', 'receiver']);
  });
});

describe('the asset and its royalty in the queue item', () => {
  it('Clear form empties the asset in the form and in the queue item', async () => {
    await mountLinkWithRoyalty();

    await clickClear();
    await type('amount', '1');
    await type('receiver', 'klv1new');
    await submitForm();

    expect(mockQueue[0].collection).toBeUndefined();
    expect(submitted()).toEqual({ amount: 1, receiver: 'klv1new' });
    expect(submitted().collection).toBeUndefined();
    expect(submitted().collectionAssetId).toBeUndefined();
  });

  it('Clear form zeroes the royalty of the asset it removes', async () => {
    await mountLinkWithRoyalty();
    expect(sumAllRoyaltiesFees(mockQueue as any)).toEqual({
      TKN: { totalFee: '1.50', precision: 2 },
    });

    await clickClear();

    expect(sumAllRoyaltiesFees(mockQueue as any)).toEqual({});
  });

  it('a type switch empties the asset and zeroes its royalty', async () => {
    await mountLinkWithRoyalty();

    await switchType('Freeze');
    await type('amount', '1');
    await type('receiver', 'klv1new');
    await submitForm();

    expect(mockTypeChanges).toEqual(['FreezeContract']);
    expect(mockQueue[0].collection).toBeUndefined();
    expect(sumAllRoyaltiesFees(mockQueue as any)).toEqual({});
    expect(submitted()).toEqual({ amount: 1, receiver: 'klv1new' });
    expect(submitted().collection).toBeUndefined();
    expect(submitted().collectionAssetId).toBeUndefined();
  });

  it('typing and submitting leave the asset and its royalty alone', async () => {
    await mountLinkWithRoyalty();

    await type('amount', '2');
    await submitForm();

    expect(mockRoyaltyWrites).toEqual([]);
    expect(mockQueue[0].collection).toBe(TKN);
    expect(sumAllRoyaltiesFees(mockQueue as any)).toEqual({
      TKN: { totalFee: '1.50', precision: 2 },
    });
    expect(submitted()).toEqual({ ...LINK, amount: 2 });
  });
});

describe('the transaction data in the queue item', () => {
  const sentData = () => mockHandleSubmit.mock.calls[0][1];
  const fill = async () => {
    await type('amount', '1');
    await type('receiver', 'klv1new');
  };

  it('Clear form empties it: the next send carries none', async () => {
    await mount(1);
    mockQueue[0].metadata = 'funcA@05';

    await clickClear();
    expect(mockQueue[0].metadata).toBe('');
    await fill();
    await submitForm();

    expect(sentData()).toBe('');
  });

  it('a type switch empties it: the next send carries none', async () => {
    await mount(1);
    mockQueue[0].metadata = 'funcA@05';

    await switchType('Freeze');
    expect(mockQueue[0].metadata).toBe('');
    await fill();
    await submitForm();

    expect(sentData()).toBe('');
  });

  it('empties the data of its own item, not of the one beside it', async () => {
    await mount(2);
    mockQueue[0].metadata = 'funcA@05';
    mockQueue[1].metadata = 'kept';

    await clickClear();

    expect(mockQueue.map(item => item.metadata)).toEqual(['', 'kept']);
  });

  it('sends what is written after a type switch', async () => {
    await mount(1);
    mockQueue[0].metadata = 'funcA@05';

    await switchType('Freeze');
    mockQueue[0].metadata = 'typed after';
    await fill();
    await submitForm();

    expect(sentData()).toBe('typed after');
  });

  it('typing and submitting leave it alone', async () => {
    await mount(1);
    mockQueue[0].metadata = 'kept';

    await fill();
    await submitForm();

    expect(sentData()).toBe('kept');
  });
});

describe('switching the transaction type', () => {
  it('does not bring back the values of a shared link', async () => {
    await mount(1, { amount: 10.5, receiver: 'klv1link' });
    await type('amount', '7');

    await switchType('Freeze');
    expect(field('amount').value).toBe('');
    expect(field('receiver').value).toBe('');
    await submitForm();

    expect(mockHandleSubmit).not.toHaveBeenCalled();
    expect(alerts()).toEqual(['amount', 'receiver']);
  });

  it('empties typed values: the next submit fails on the required fields', async () => {
    await mount(1);
    await type('amount', '10.5');
    await type('receiver', 'klv1receiver');

    await switchType('Freeze');
    expect(field('amount').value).toBe('');
    expect(field('receiver').value).toBe('');
    await submitForm();

    expect(mockHandleSubmit).not.toHaveBeenCalled();
    expect(alerts()).toEqual(['amount', 'receiver']);
  });

  it('sends the values of a shared link while the type is left alone', async () => {
    await mount(1, { amount: 10.5, receiver: 'klv1link' });

    await submitForm();

    expect(mockTypeChanges).toEqual([]);
    expect(submitted()).toEqual({ amount: 10.5, receiver: 'klv1link' });
  });
});

describe('Contract: the transaction type dropdown', () => {
  it('has a name a screen reader can say', async () => {
    await mount(1);

    expect(
      screen.getByRole('combobox', { name: 'Transaction type' }),
    ).not.toBeNull();
  });
});
