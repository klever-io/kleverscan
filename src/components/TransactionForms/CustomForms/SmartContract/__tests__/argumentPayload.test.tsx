import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { TextDecoder, TextEncoder } from 'util';
import SmartContract from '../index';

Object.assign(global, { TextEncoder, TextDecoder });

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const FORM_KEY = 7;

// The queue item of the form, written in place as the provider does, with a
// render after every write. A write without an id goes to the selected item.
const mockStore = {
  item: { elementId: 7, metadata: '' },
  ids: [] as unknown[],
  version: 0,
  listeners: new Set<() => void>(),
};
const mockWrite = (value: string, elementId?: number) => {
  mockStore.ids.push(elementId);
  mockStore.item.metadata = value;
  mockStore.version++;
  mockStore.listeners.forEach(listener => listener());
};
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => {
    const { useSyncExternalStore } = jest.requireActual('react');
    useSyncExternalStore(
      (listener: () => void) => {
        mockStore.listeners.add(listener);
        return () => mockStore.listeners.delete(listener);
      },
      () => mockStore.version,
    );
    return {
      isMultiContract: true,
      queue: [mockStore.item],
      metadata: mockStore.item.metadata,
      setMetadata: mockWrite,
    };
  },
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/contexts/contract', () => ({ useContract: jest.fn() }));
jest.mock('@/utils/hooks', () => ({
  useDidUpdateEffect: (effect: () => void, deps: unknown[]) => {
    const { useEffect, useRef } = jest.requireActual('react');
    const mounted = useRef(false);
    useEffect(() => {
      if (mounted.current) return effect();
      mounted.current = true;
    }, deps);
  },
}));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: jest.fn(() => 'mainnet'),
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));
jest.mock('../CallValueSection', () => ({ CallValueSection: () => null }));
// As text the stand-in hands its value over the way the DOM does.
const mockDropdown = { asText: false };
// The real input, but a plain one where the real one renders a dropdown.
jest.mock('../../../FormInput', () => {
  const { createElement } = jest.requireActual('react');
  const { useFormContext } = jest.requireActual('react-hook-form');
  const actual = jest.requireActual('../../../FormInput');
  const StandIn = ({ name }: { name: string }) => {
    const { register } = useFormContext();
    return createElement('input', {
      ...register(name, { valueAsNumber: !mockDropdown.asText }),
    });
  };
  return {
    ...actual,
    __esModule: true,
    default: (props: { type?: string; name?: string }) =>
      props.type === 'dropdown' && props.name
        ? createElement(StandIn, props)
        : createElement(actual.default, props),
  };
});

// What the form around this one sends: the data of the item at that moment.
const mockHandOver = jest.fn();

let methods: UseFormReturn<Record<string, unknown>>;

const Harness = ({ defaults }: { defaults: Record<string, unknown> }) => {
  methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <SmartContract
          formKey={FORM_KEY}
          handleFormSubmit={async data => {
            mockHandOver(mockStore.item.metadata, data);
          }}
        />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
    });
  }
};

const mount = async (scType: unknown, more: Record<string, unknown> = {}) => {
  await act(async () => {
    root.render(
      <Harness defaults={{ scType, address: 'klv1contract', ...more }} />,
    );
  });
  await settle();
};

beforeAll(() => {
  // jsdom has no Blob.text, which the ABI input reads the file with.
  if (!File.prototype.text) {
    File.prototype.text = function text(this: File) {
      return new Promise<string>(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsText(this);
      });
    };
  }
});

beforeEach(() => {
  mockDropdown.asText = false;
  mockHandOver.mockClear();
  mockStore.item.metadata = '';
  mockStore.ids = [];
  mockStore.listeners.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const fileInput = (accept: string) =>
  host.querySelector(
    `input[type="file"][accept="${accept}"]`,
  ) as HTMLInputElement;

// A file chosen through the input itself: the change event and the reader.
const choose = async (accept: string, file: File) => {
  const input = fileInput(accept);
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
};
const type = async (name: string, value: string) => {
  const input = host.querySelector(`[name="${name}"]`) as HTMLInputElement;
  await act(async () => {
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

const live = () => mockStore.item.metadata;
const handedOver = () => mockHandOver.mock.calls.map(call => call[0]);
import { toast } from 'react-toastify';

const INVOKE = 0;

const endpoint = (name: string, inputs: { name: string; type: string }[]) => ({
  name,
  mutability: 'mutable',
  inputs,
  outputs: [],
});
const abiOf = (endpoints: unknown[], types?: Record<string, unknown>) => ({
  constructor: { inputs: [], outputs: [] },
  endpoints,
  ...(types ? { types } : {}),
});
const pick = (abi: unknown) =>
  choose(
    '.json',
    new File(
      [typeof abi === 'string' ? abi : JSON.stringify(abi)],
      'contract.json',
    ),
  );
beforeEach(() => {
  mockDropdown.asText = true;
  (toast.error as jest.Mock).mockClear();
});

const ZERO_ADDRESS =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
const U64_MAX = '18446744073709551615';
const BIG = '1000000000000000001';
const UNSUPPORTED = 'This argument type cannot be sent from this form yet';

describe('a variadic argument in the form', () => {
  const ABI = abiOf([
    endpoint('send', [
      { name: 'count', type: 'u8' },
      { name: 'ids', type: 'variadic<u64>' },
    ]),
    endpoint('all', [{ name: 'ids', type: 'variadic<bool>' }]),
  ]);
  const open = async (name: string) => {
    await mount(INVOKE);
    await pick(ABI);
    await type('function', name);
  };

  it('adds no argument, not an empty one, while it is left untouched', async () => {
    await open('send');
    await type('arguments[0].value', '5');
    expect(live()).toBe('send@05');
    await submit();

    expect(handedOver()).toEqual(['send@05']);
  });

  it('sends the bare function when its only argument is an untouched variadic', async () => {
    await open('all');
    await submit();

    expect(handedOver()).toEqual(['all']);
  });

  it.each([
    ['send', 'arguments[1].value', '[1,2]'],
    ['all', 'arguments[0].value', '[false]'],
  ])('sends nothing of %s while %s holds %s', async (name, input, value) => {
    await open(name);
    if (name === 'send') await type('arguments[0].value', '5');
    await type(input, value);
    await submit();

    expect(handedOver()).toEqual([]);
    expect(host.textContent).toContain(UNSUPPORTED);
    expect(live()).toBe(name === 'send' ? 'send@05' : 'all');
  });
});

describe('a wide integer in the form', () => {
  const ABI = abiOf([
    endpoint('pay', [
      { name: 'amount', type: 'u64' },
      { name: 'total', type: 'BigUint' },
      { name: 'fee', type: 'u32' },
    ]),
  ]);

  it('sends every digit that is typed', async () => {
    await mount(INVOKE);
    await pick(ABI);
    await type('function', 'pay');
    await type('arguments[0].value', U64_MAX);
    await type('arguments[1].value', BIG);
    await type('arguments[2].value', '70000');
    await submit();

    expect(handedOver()).toEqual([
      'pay@ffffffffffffffff@0de0b6b3a7640001@011170',
    ]);
  });

  it('sends a shared link by the raw type of each row, a number and a text alike', async () => {
    await mount(INVOKE, {
      function: 'pay',
      arguments: [
        { type: 'number', raw_type: 'u64', value: 5 },
        { type: 'number', raw_type: 'BigUint', value: BIG },
        { type: 'checkbox', raw_type: 'Address', value: ZERO_ADDRESS },
      ],
    });
    const address = host.querySelector(
      '[name="arguments[2].value"]',
    ) as HTMLInputElement;
    expect(address.getAttribute('type')).toBe('string');
    expect(address.value).toBe(ZERO_ADDRESS);
    await submit();

    expect(handedOver()).toEqual([`pay@05@0de0b6b3a7640001@${'0'.repeat(64)}`]);
  });
});
