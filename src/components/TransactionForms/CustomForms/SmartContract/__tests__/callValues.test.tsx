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
const BINARY_ERROR = 'Choose the contract binary, a .wasm file';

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
jest.mock('../CallValueSection', () => ({
  CallValueSection: ({ allowedAssets }: { allowedAssets?: string[] }) => {
    const { createElement } = jest.requireActual('react');
    return createElement('i', {
      id: 'call-values',
      'data-assets': JSON.stringify(allowedAssets ?? null),
    });
  },
}));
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
  mockDropdown.asText = true;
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
const chooseBinary = (bytes = [0xaa, 0xbb]) =>
  choose('.wasm', new File([new Uint8Array(bytes)], 'contract.wasm'));

const ABI = {
  constructor: { inputs: [], outputs: [] },
  upgradeConstructor: { inputs: [], outputs: [] },
  endpoints: [
    { name: 'plain', mutability: 'mutable', inputs: [], outputs: [] },
    {
      name: 'payable',
      mutability: 'mutable',
      inputs: [],
      outputs: [],
      payableInTokens: ['TESTCOL-ABCD'],
    },
  ],
  types: {},
};
const chooseAbi = () =>
  choose('.json', new File([JSON.stringify(ABI)], 'contract.json'));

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

// The Properties toggles, in the order Upgradable, Readable, Payable.
const toggle = async (index: number) => {
  const box = host.querySelectorAll('input[type="checkbox"]')[index];
  await act(async () => (box as HTMLInputElement).click());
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
const sentTypes = () => mockHandOver.mock.calls.map(call => call[1].scType);
// The several-transactions switch resets the item and leaves the form mounted.
const wipe = async () => {
  await act(async () => mockWrite('', FORM_KEY));
  await settle();
};
const binaryError = () =>
  fileInput('.wasm').parentElement?.textContent?.includes(BINARY_ERROR) ??
  false;

const DEPLOY = 1;
const INVOKE = 0;
const UPGRADE = 2;

const callValues = () => host.querySelector('#call-values');
const assets = () => callValues()?.getAttribute('data-assets');

describe('the tokens to send, once the ABI has functions', () => {
  it('shows them for an Invoke of a payable function with its allowed assets', async () => {
    await mount(INVOKE);
    await chooseAbi();
    await type('function', 'payable');

    expect(assets()).toBe('["TESTCOL-ABCD"]');
  });

  it('hides them for an Invoke of a function that takes no token', async () => {
    await mount(INVOKE);
    await chooseAbi();
    await type('function', 'payable');
    expect(callValues()).not.toBeNull();

    await type('function', 'plain');

    expect(callValues()).toBeNull();
  });

  it.each([
    ['Deploy', DEPLOY],
    ['Upgrade', UPGRADE],
  ])(
    'keeps them for a %s once its binary and an ABI of functions are chosen',
    async (_label, scType) => {
      await mount(scType);
      await chooseBinary();
      await chooseAbi();

      expect(assets()).toBe('null');
    },
  );
});
