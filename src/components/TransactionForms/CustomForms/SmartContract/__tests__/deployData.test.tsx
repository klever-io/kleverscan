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

const ABI = {
  constructor: { inputs: [{ name: 'n', type: 'u32' }], outputs: [] },
  upgradeConstructor: { inputs: [{ name: 'n', type: 'u32' }], outputs: [] },
  endpoints: [],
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

describe('the data of a Deploy and an Upgrade, from the file input', () => {
  // The bytes a payload harness outside the repo pins: they may not change.
  it.each([
    ['Deploy', DEPLOY, 'aabb@0500@0506'],
    ['Upgrade', UPGRADE, 'upgradeContract@aabb@0506'],
  ])('hands over a plain %s as before', async (_label, scType, data) => {
    await mount(scType);
    await chooseBinary();
    await submit();

    expect(handedOver()).toEqual([data]);
    expect(binaryError()).toBe(false);
  });

  it.each([
    ['Deploy', DEPLOY, 'aabb@0500@0506@05'],
    ['Upgrade', UPGRADE, 'upgradeContract@aabb@0506@05'],
  ])(
    'appends the constructor arguments of a %s as before',
    async (_label, scType, data) => {
      await mount(scType);
      await chooseBinary();
      await chooseAbi();
      await type('arguments[0].value', '5');
      expect(live()).toBe(data);
      await submit();

      expect(handedOver()).toEqual([data]);
    },
  );

  it.each([
    ['Deploy', DEPLOY, 'aabb@0500@0406', 'aabb@0500@0506'],
    [
      'Upgrade',
      UPGRADE,
      'upgradeContract@aabb@0406',
      'upgradeContract@aabb@0506',
    ],
  ])(
    'replaces the properties of a %s on a toggle and appends nothing',
    async (_label, scType, toggled, plain) => {
      await mount(scType);
      await chooseBinary();
      await toggle(0);
      expect(live()).toBe(toggled);
      await submit();
      expect(handedOver()).toEqual([toggled]);

      await toggle(0);
      expect(live()).toBe(plain);
      await submit();
      expect(handedOver()).toEqual([toggled, plain]);
    },
  );

  it.each([
    ['Deploy', DEPLOY, 'aabb@0500@0402@05'],
    ['Upgrade', UPGRADE, 'upgradeContract@aabb@0402@05'],
  ])(
    'keeps the arguments of a %s through two toggles',
    async (_label, scType, data) => {
      await mount(scType);
      await chooseBinary();
      await chooseAbi();
      await type('arguments[0].value', '5');
      // Upgradable off and PayableBySC off: 0506 becomes 0402.
      await toggle(0);
      await toggle(3);
      expect(live()).toBe(data);
      await submit();

      expect(handedOver()).toEqual([data]);
    },
  );

  it.each([
    ['Deploy', DEPLOY, 'aabb@0500@0406@05'],
    ['Upgrade', UPGRADE, 'upgradeContract@aabb@0406@05'],
  ])(
    'builds the whole data of a %s again when its item was emptied',
    async (_label, scType, data) => {
      await mount(scType);
      await chooseBinary();
      await chooseAbi();
      await type('arguments[0].value', '5');
      await toggle(0);
      await wipe();
      expect(live()).toBe('');
      expect(fileInput('.wasm')).not.toBeNull();
      expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(4);

      await submit();

      expect(handedOver()).toEqual([data]);
      expect(live()).toBe(data);
    },
  );

  it.each([
    ['Deploy', DEPLOY, 'aabb@0500@0506'],
    ['Upgrade', UPGRADE, 'upgradeContract@aabb@0506'],
  ])(
    'refuses a %s without a binary and says so on the file input',
    async (_label, scType, data) => {
      await mount(scType);
      expect(binaryError()).toBe(false);
      await submit();

      expect(mockHandOver).not.toHaveBeenCalled();
      expect(binaryError()).toBe(true);

      await chooseBinary();
      expect(binaryError()).toBe(false);
      await submit();
      expect(handedOver()).toEqual([data]);
    },
  );

  it.each([
    ['Deploy', DEPLOY],
    ['Upgrade', UPGRADE],
  ])(
    'writes on every change of a %s what a submit hands over, to its own item',
    async (_label, scType) => {
      const sameAsSubmit = async () => {
        const written = live();
        mockHandOver.mockClear();
        await submit();
        expect(handedOver()).toEqual([written]);
      };
      await mount(scType);
      await chooseBinary();
      await sameAsSubmit();
      await toggle(1);
      await sameAsSubmit();
      await chooseAbi();
      await type('arguments[0].value', '5');
      await sameAsSubmit();
      await toggle(2);
      await sameAsSubmit();
      await chooseBinary([0x01]);
      await sameAsSubmit();

      expect(live()).toContain('01@');
      expect(mockStore.ids.length).toBeGreaterThan(5);
      expect(mockStore.ids.every(id => id === FORM_KEY)).toBe(true);
    },
  );

  it('builds an Upgrade from the binary a Deploy loaded when the operation changes', async () => {
    await mount(DEPLOY);
    await chooseBinary();
    await toggle(0);
    await type('scType', String(UPGRADE));
    expect(live()).toBe('upgradeContract@aabb@0406');
    await submit();

    expect(handedOver()).toEqual(['upgradeContract@aabb@0406']);
  });

  it.each([
    ['Deploy', DEPLOY],
    ['Upgrade', UPGRADE],
  ])(
    'writes no data for a %s when the chosen binary file is empty',
    async (_label, scType) => {
      await mount(scType);
      await chooseBinary();
      expect(live()).not.toBe('');

      await chooseBinary([]);
      expect(live()).toBe('');
      await submit();

      expect(mockHandOver).not.toHaveBeenCalled();
      expect(binaryError()).toBe(true);
    },
  );

  it('forgets the binary when the file input goes away with an Invoke', async () => {
    await mount(DEPLOY);
    await chooseBinary();
    await type('scType', String(INVOKE));
    expect(live()).toBe('');
    await type('scType', String(DEPLOY));
    expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    await submit();

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(binaryError()).toBe(true);
  });

  it('hands over the function data of an Invoke as before, also after its item was emptied', async () => {
    const argument = { value: 5, type: 'number', raw_type: 'u32' };
    await mount(INVOKE, {
      function: 'funcA',
      arguments: [{ ...argument, required: true }],
    });
    await submit();
    expect(handedOver()).toEqual(['funcA@05']);

    await wipe();
    await submit();
    expect(handedOver()).toEqual(['funcA@05', 'funcA@05']);
    expect(mockStore.ids.every(id => id === FORM_KEY)).toBe(true);
  });
});

describe('the operation, whatever the dropdown hands over', () => {
  // An Upgrade goes out as scType 0: its data names the upgrade.
  it.each([
    ['Deploy', '1', 'aabb@0500@0506', 1],
    ['Upgrade', '2', 'upgradeContract@aabb@0506', 0],
  ])(
    'builds a %s from the operation as text and sends a number',
    async (_label, scType, data, sent) => {
      mockDropdown.asText = true;
      await mount(scType);
      await chooseBinary();
      expect(live()).toBe(data);
      expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(4);
      await submit();

      expect(handedOver()).toEqual([data]);
      expect(sentTypes()).toStrictEqual([sent]);
    },
  );

  it('refuses a Deploy as text without a binary', async () => {
    mockDropdown.asText = true;
    await mount('1');
    await submit();

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(binaryError()).toBe(true);
  });

  it('builds a Deploy from the choice an emptied form reads back as text', async () => {
    mockDropdown.asText = true;
    await mount(DEPLOY);
    await chooseBinary();
    // The stand-in keeps its "1", as the dropdown kept its choice.
    await act(async () =>
      methods.reset({ scType: undefined, address: undefined }),
    );
    await mount(DEPLOY);
    expect(methods.getValues('scType')).toBe('1');
    await chooseBinary([0xcc]);
    await submit();

    expect(handedOver()).toEqual(['cc@0500@0506']);
    expect(sentTypes()).toStrictEqual([1]);
  });

  it('forgets the binary when the operation as text becomes an Invoke', async () => {
    mockDropdown.asText = true;
    await mount('1');
    await chooseBinary();
    await type('scType', '0');
    expect(live()).toBe('');
    await type('scType', '1');
    expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    await submit();

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(binaryError()).toBe(true);
  });

  it.each([[''], ['abc'], ['3'], [' 1'], ['1.0'], ['true']])(
    'hands nothing over for the text %p',
    async scType => {
      mockDropdown.asText = true;
      await mount(scType);
      expect(fileInput('.wasm')).toBeNull();
      await submit();

      expect(mockHandOver).not.toHaveBeenCalled();
      expect(live()).toBe('');
    },
  );

  it.each([[3], [-1], [1.5], [NaN], [null]])(
    'hands nothing over for the value %p',
    async scType => {
      await mount(scType);
      expect(fileInput('.wasm')).toBeNull();
      await submit();

      expect(mockHandOver).not.toHaveBeenCalled();
    },
  );
});
