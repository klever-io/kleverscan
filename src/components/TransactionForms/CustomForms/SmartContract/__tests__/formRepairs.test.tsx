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
const chooseBinary = (bytes = [0xaa, 0xbb]) =>
  choose('.wasm', new File([new Uint8Array(bytes)], 'contract.wasm'));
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

import { toast } from 'react-toastify';

const INVOKE = 0;
const DEPLOY = 1;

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
const argument = (index: number) =>
  host.querySelector(`[name="arguments[${index}].value"]`);

const P = { type: 'struct', fields: [{ name: 'n', type: 'u8' }] };
const SET = abiOf([endpoint('set', [{ name: 'p', type: 'P' }])], { P });

// An Invoke of set with its struct filled in: 'set@07' while the ABI is there.
const load = async () => {
  await mount(INVOKE);
  await pick(SET);
  await type('function', 'set');
  await type('arguments[0].value', '{"n":7}');
};

const clickPicker = async () => {
  await act(async () => {
    fileInput('.json').dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
  });
  await settle();
};

// What Clear form does to the values of the form around this one.
const clear = async () => {
  await act(async () => {
    methods.reset();
    methods.reset(
      Object.fromEntries(
        Object.keys(methods.getValues()).map(name => [name, undefined]),
      ),
    );
  });
  await settle();
};

// The real dropdown writes its choice through the form. Typing the value the
// input held before the reset would not reach the form.
const operation = async (scType: number) => {
  await act(async () => {
    methods.setValue('scType', scType);
  });
  await settle();
};

beforeEach(() => {
  mockDropdown.asText = true;
  (toast.error as jest.Mock).mockClear();
});

describe('an enum under an Option and a KdaTokenType in the form', () => {
  const MODE = {
    type: 'enum',
    variants: [
      { name: 'Off', discriminant: 0 },
      { name: 'On', discriminant: 1 },
    ],
  };
  // As a generated ABI declares it. The numbers are those of this fixture.
  const TOKEN_TYPE = {
    type: 'enum',
    variants: [
      { name: 'Fungible', discriminant: 0 },
      { name: 'NonFungible', discriminant: 1 },
    ],
  };
  const ABI = abiOf(
    [
      endpoint('set', [
        { name: 'mode', type: 'Option<Mode>' },
        { name: 'kind', type: 'KdaTokenType' },
      ]),
    ],
    { Mode: MODE, KdaTokenType: TOKEN_TYPE },
  );

  it('sends the chosen variant and the chosen token type', async () => {
    await mount(INVOKE);
    await pick(ABI);
    await type('function', 'set');
    await type('arguments[0].value', '1');
    await type('arguments[1].value', '1');
    await submit();

    expect(handedOver()).toEqual(['set@0101@01']);
  });

  it('sends an untouched optional enum as no value', async () => {
    await mount(INVOKE);
    await pick(ABI);
    await type('function', 'set');
    await type('arguments[1].value', '1');
    await submit();

    expect(handedOver()).toEqual(['set@@01']);
  });

  it('sends nothing for a token type typed without its enum in the ABI', async () => {
    await mount(INVOKE);
    await pick(abiOf(ABI.endpoints, { Mode: MODE }));
    await type('function', 'set');
    await type('arguments[0].value', '1');
    await type('arguments[1].value', 'Fungible');
    await submit();

    expect(handedOver()).toEqual([]);
    expect(live()).not.toContain('46756e6769626c65');
  });
});

describe('the ABI picker', () => {
  it('keeps the loaded ABI when the file dialog is cancelled', async () => {
    await load();
    await clickPicker();
    const input = fileInput('.json');
    Object.defineProperty(input, 'files', { value: [], configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle();

    expect(input.parentElement?.textContent).toContain('Loaded: contract.json');
    await submit();
    expect(handedOver()).toEqual(['set@07']);
  });

  it('keeps the loaded ABI when the chosen file is no ABI, and says so', async () => {
    await load();
    await clickPicker();
    await pick('not json');

    expect(toast.error).toHaveBeenCalledWith('Invalid ABI file');
    await submit();
    expect(handedOver()).toEqual(['set@07']);
  });

  it('loads an ABI without types as one with no custom types', async () => {
    await mount(INVOKE);
    await pick(abiOf([endpoint('set', [{ name: 'n', type: 'u8' }])]));
    expect(toast.error).not.toHaveBeenCalled();
    await type('function', 'set');
    expect(argument(0)).not.toBeNull();
    await type('arguments[0].value', '7');
    await submit();

    expect(handedOver()).toEqual(['set@07']);
  });

  it('drops the rows of the old function when another ABI is loaded', async () => {
    await load();
    await pick(abiOf([endpoint('other', [])], {}));

    expect(argument(0)).toBeNull();
    await type('function', 'other');
    await submit();
    expect(handedOver()).toEqual(['other']);
  });
});

describe('Clear form', () => {
  it('forgets the ABI and its arguments', async () => {
    await load();
    await clear();
    await operation(INVOKE);
    await type('address', 'klv1contract');
    await type('function', 'set');

    expect(argument(0)).toBeNull();
    await submit();
    expect(handedOver()).toEqual(['set']);
  });

  it('puts the properties of a Deploy back', async () => {
    await mount(DEPLOY);
    await chooseBinary();
    await toggle(0);
    expect(live()).toBe('aabb@0500@0406');

    await clear();
    await operation(DEPLOY);
    await chooseBinary();
    expect(live()).toBe('aabb@0500@0506');
  });

  it('keeps the ABI when only the operation changes', async () => {
    await load();
    await type('scType', '2');
    await type('scType', '0');

    expect(argument(0)).not.toBeNull();
    await type('arguments[0].value', '{"n":7}');
    await submit();
    expect(handedOver()).toEqual(['set@07']);
  });
});

describe('the tokens to send', () => {
  const sentValues = () =>
    mockHandOver.mock.calls.map(call => call[1].callValue);
  const rows = (second: string) => ({
    function: 'pay',
    callValue: [
      { label: 'TST-AAAA', amount: 1 },
      { label: second, amount: 2 },
    ],
  });

  it('sends nothing while two rows hold the same token', async () => {
    await mount(INVOKE, rows('TST-AAAA'));
    await submit();

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'This token is already used in another row',
    );
  });

  it('sends every row of different tokens', async () => {
    await mount(INVOKE, rows('TST-BBBB'));
    await submit();

    expect(handedOver()).toEqual(['pay']);
    expect(sentValues()).toEqual([{ 'TST-AAAA': 1, 'TST-BBBB': 2 }]);
  });
});
