import theme from '@/styles/theme';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import Contract from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockHandleSubmit = jest.fn();
const mockBroadcasting = { current: false };
let mockQueue: { elementId: number; contractType: string }[] = [];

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
    contractOptions: [{ label: 'Transfer', value: 'TransferContract' }],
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
    setCollection: jest.fn(),
    setSelectedContractAndQuery: jest.fn(),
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

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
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

const alerts = () =>
  Array.from(host.querySelectorAll('[role="alert"]'))
    .map(item => item.textContent)
    .sort();

beforeEach(() => {
  mockHandleSubmit.mockReset();
  mockBroadcasting.current = false;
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
