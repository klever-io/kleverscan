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

const mockStore = {
  item: { elementId: 7, metadata: '' },
  version: 0,
  listeners: new Set<() => void>(),
};
const mockWrite = (value: string) => {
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

interface DrawnProps {
  name: string;
  type?: string;
  options?: { label: string; value: unknown }[];
  selectPlaceholder?: string;
  disableCustom?: boolean;
  helperText?: unknown;
  propsValidate?: () => unknown;
}
// What every dropdown was last drawn with, by the name of its field.
const mockDrawn: Record<string, DrawnProps> = {};
// The real input, but a plain text one with the field's own rule where the
// real one renders a dropdown.
jest.mock('../../../FormInput', () => {
  const { createElement } = jest.requireActual('react');
  const { useFormContext } = jest.requireActual('react-hook-form');
  const actual = jest.requireActual('../../../FormInput');
  function MockDropdown(props: DrawnProps) {
    const { register } = useFormContext();
    mockDrawn[props.name] = props;
    return createElement('input', {
      ...register(props.name, {
        validate: () => props.propsValidate?.() ?? true,
      }),
    });
  }
  return {
    ...actual,
    __esModule: true,
    default: (props: DrawnProps) =>
      props.type === 'dropdown' && props.name
        ? createElement(MockDropdown, props)
        : createElement(actual.default, props),
  };
});

const mockHandOver = jest.fn();

let methods: UseFormReturn<Record<string, unknown>>;

const Harness = ({ defaults }: { defaults: Record<string, unknown> }) => {
  methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <SmartContract
          formKey={FORM_KEY}
          handleFormSubmit={async () => {
            mockHandOver(mockStore.item.metadata);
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

const mount = async (scType: number) => {
  await act(async () => {
    root.render(<Harness defaults={{ scType, address: 'klv1contract' }} />);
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
  mockHandOver.mockClear();
  Object.keys(mockDrawn).forEach(name => delete mockDrawn[name]);
  mockStore.item.metadata = '';
  mockStore.listeners.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const choose = async (accept: string, file: File) => {
  const input = host.querySelector(
    `input[type="file"][accept="${accept}"]`,
  ) as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
};
const chooseBinary = () =>
  choose('.wasm', new File([new Uint8Array([0xaa, 0xbb])], 'contract.wasm'));
const pick = (abi: unknown) =>
  choose('.json', new File([JSON.stringify(abi)], 'contract.json'));

const field = (name: string) =>
  host.querySelector(`[name="${name}"]`) as HTMLInputElement;
const type = async (name: string, value: string) => {
  const input = field(name);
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
const argument = (index: number) => `arguments[${index}].value`;
const fill = async (values: string[]) => {
  for (const [index, value] of values.entries()) {
    if (value !== '') await type(argument(index), value);
  }
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};

const handedOver = () => mockHandOver.mock.calls.map(call => call[0]);
const refusal = (index: number) =>
  methods.getFieldState(argument(index)).error?.message;

const INVOKE = 0;
const DEPLOY = 1;
const UPGRADE = 2;

type Input = { name: string; type: string };
const endpoint = (name: string, inputs: Input[]) => ({
  name,
  mutability: 'mutable',
  inputs,
  outputs: [],
});
const abiOf = (
  endpoints: unknown[],
  types: Record<string, unknown> = {},
  constructorInputs: Input[] = [],
) => ({
  constructor: { inputs: constructorInputs, outputs: [] },
  upgradeConstructor: { inputs: constructorInputs, outputs: [] },
  endpoints,
  types,
});

// An Invoke of the one function of the ABI, with its arguments typed in.
const invoke = async (
  inputs: Input[],
  values: string[],
  types: Record<string, unknown> = {},
) => {
  await mount(INVOKE);
  await pick(abiOf([endpoint('call', inputs)], types));
  await type('function', 'call');
  await fill(values);
  await submit();
};

const MEMO = [{ name: 'memo', type: 'Option<ManagedBuffer>' }];
const SOME_FIVE = '01' + '0000000000000005';

describe('the number of arguments decides the call data', () => {
  it('sends one blank optional argument as one argument without a value', async () => {
    await invoke(MEMO, ['']);

    expect(handedOver()).toEqual(['call@']);
  });

  it.each([
    [['', '5'], `call@@${SOME_FIVE}`],
    [['5', ''], `call@${SOME_FIVE}@`],
    [['', ''], 'call@@'],
    [['5', '5'], `call@${SOME_FIVE}@${SOME_FIVE}`],
  ])('sends two optional arguments holding %j as %s', async (values, data) => {
    await invoke(
      [
        { name: 'a', type: 'Option<u64>' },
        { name: 'b', type: 'Option<u64>' },
      ],
      values,
    );

    expect(handedOver()).toEqual([data]);
  });

  it('sends a function without arguments bare, with no @ behind it', async () => {
    await invoke([], []);

    expect(handedOver()).toEqual(['call']);
  });

  it('adds no argument for an untouched variadic row', async () => {
    await invoke([{ name: 'many', type: 'variadic<u32>' }], ['']);
    expect(handedOver()).toEqual(['call']);
  });

  it('adds none for an untouched variadic row behind a filled argument', async () => {
    await invoke(
      [
        { name: 'n', type: 'u8' },
        { name: 'many', type: 'variadic<u32>' },
      ],
      ['7', ''],
    );
    expect(handedOver()).toEqual(['call@07']);
  });

  it.each([
    [DEPLOY, 'aabb@0500@0506@'],
    [UPGRADE, 'upgradeContract@aabb@0506@'],
  ])(
    'sends one blank optional constructor argument of operation %s as %s',
    async (operation, data) => {
      await mount(operation);
      await chooseBinary();
      await pick(abiOf([], {}, MEMO));
      await submit();

      expect(handedOver()).toEqual([data]);
    },
  );

  it.each([
    [DEPLOY, 'aabb@0500@0506'],
    [UPGRADE, 'upgradeContract@aabb@0506'],
  ])(
    'sends operation %s without constructor arguments as %s',
    async (operation, data) => {
      await mount(operation);
      await chooseBinary();
      await pick(abiOf([]));
      await submit();

      expect(handedOver()).toEqual([data]);
    },
  );
});

describe('a list at top level in the form', () => {
  it('goes out as its items alone', async () => {
    await invoke([{ name: 'l', type: 'List<u32>' }], ['[1,2]']);

    expect(handedOver()).toEqual(['call@' + '00000001' + '00000002']);
  });

  it('goes out as an argument without a value when it is empty', async () => {
    await invoke([{ name: 'l', type: 'List<u32>' }], ['[]']);

    expect(handedOver()).toEqual(['call@']);
  });

  it('keeps its count under an Option', async () => {
    await invoke([{ name: 'l', type: 'Option<List<u32>>' }], ['[1,2]']);

    expect(handedOver()).toEqual([
      'call@' + '01' + '00000002' + '00000001' + '00000002',
    ]);
  });
});

describe('a bool under an Option', () => {
  const FLAG = [{ name: 'flag', type: 'Option<bool>' }];

  it('is drawn as a choice of no value, true and false', async () => {
    await invoke(FLAG, ['']);

    const drawn = mockDrawn[argument(0)];
    expect(drawn?.options).toEqual([
      { label: 'No value', value: '' },
      { label: 'True', value: 'true' },
      { label: 'False', value: 'false' },
    ]);
    expect(drawn?.selectPlaceholder).toBe('No value');
    expect(drawn?.disableCustom).toBe(true);
  });

  it.each([
    ['', 'call@'],
    ['true', 'call@0101'],
    ['false', 'call@0100'],
  ])('sends the choice "%s" as %s', async (choice, data) => {
    await invoke(FLAG, [choice]);

    expect(handedOver()).toEqual([data]);
  });

  it('sends no value again once the choice is taken back', async () => {
    await mount(INVOKE);
    await pick(abiOf([endpoint('call', FLAG)]));
    await type('function', 'call');
    await type(argument(0), 'true');
    await type(argument(0), '');
    await submit();

    expect(handedOver()).toEqual(['call@']);
  });

  it('leaves a plain bool the toggle it was, sent as false untouched', async () => {
    await invoke([{ name: 'flag', type: 'bool' }], ['']);

    expect(field(argument(0)).type).toBe('checkbox');
    expect(handedOver()).toEqual(['call@00']);
  });
});

describe('an optional<T> argument in the form', () => {
  const OPTIONAL_ERROR =
    'Leave this empty: a value for an optional argument cannot be sent from this form yet';
  const INPUTS = [
    { name: 'n', type: 'u8' },
    { name: 'extra', type: 'optional<u32>' },
  ];

  it('is left out of the call when it is blank', async () => {
    await invoke(INPUTS, ['7', '']);

    expect(handedOver()).toEqual(['call@07']);
  });

  it('is refused with a value, and nothing is sent', async () => {
    await invoke(INPUTS, ['7', '5']);

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(refusal(1)).toBe(OPTIONAL_ERROR);
  });

  it('is left out as a bool that was not chosen, and refused once it is', async () => {
    const flag = [{ name: 'flag', type: 'optional<bool>' }];
    await invoke(flag, ['']);
    expect(handedOver()).toEqual(['call']);

    await type(argument(0), 'true');
    await submit();
    expect(handedOver()).toEqual(['call']);
    expect(refusal(0)).toBe(OPTIONAL_ERROR);
  });

  it('is left out of a Deploy when it is blank', async () => {
    await mount(DEPLOY);
    await chooseBinary();
    await pick(abiOf([], {}, [{ name: 'extra', type: 'optional<u32>' }]));
    await submit();

    expect(handedOver()).toEqual(['aabb@0500@0506']);
  });
});

describe('types the form cannot send yet', () => {
  const TYPES = {
    Token: {
      type: 'struct',
      fields: [
        { name: 'n', type: 'u8' },
        { name: 'kind', type: 'KdaTokenType' },
      ],
    },
    Plain: { type: 'struct', fields: [{ name: 'n', type: 'u8' }] },
    Action: {
      type: 'enum',
      variants: [
        { name: 'None', discriminant: 0 },
        {
          name: 'Pay',
          discriminant: 1,
          fields: [{ name: 'amount', type: 'u64' }],
        },
      ],
    },
  };

  it('refuses a struct holding a KdaTokenType, and sends nothing', async () => {
    await invoke(
      [{ name: 't', type: 'Token' }],
      ['{"n":1,"kind":"Fungible"}'],
      TYPES,
    );

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(refusal(0)).toBe(
      'A KdaTokenType inside a struct, a list or an Option cannot be sent from this form yet',
    );
  });

  it('still sends a struct without one', async () => {
    await invoke([{ name: 'p', type: 'Plain' }], ['{"n":7}'], TYPES);

    expect(handedOver()).toEqual(['call@07']);
  });

  it('refuses an enum variant with fields, and sends nothing', async () => {
    await invoke([{ name: 'a', type: 'Action' }], ['1'], TYPES);

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(refusal(0)).toBe(
      'This value is a variant of Action with fields, which cannot be sent from this form yet',
    );
  });

  it('still sends a variant without fields', async () => {
    await invoke([{ name: 'a', type: 'Action' }], ['0'], TYPES);

    expect(handedOver()).toEqual(['call@00']);
  });
});

describe('a KdaTokenType in the form', () => {
  // As a generated ABI declares it. The numbers are those of this fixture.
  const KdaTokenType = {
    type: 'enum',
    variants: [
      { name: 'Fungible', discriminant: 0 },
      { name: 'NonFungible', discriminant: 1 },
      { name: 'SemiFungible', discriminant: 2 },
    ],
  };
  const Token = {
    type: 'struct',
    fields: [
      { name: 'n', type: 'u8' },
      { name: 'kind', type: 'KdaTokenType' },
    ],
  };
  const ENUM_ERROR =
    'A KdaTokenType can only be sent with an ABI that describes it as an enum';
  const TOKEN_TYPE_ERROR =
    'A KdaTokenType inside a struct, a list or an Option cannot be sent from this form yet';

  it.each([
    ['KdaTokenType', 'call@01'],
    ['Option<KdaTokenType>', 'call@0101'],
  ])(
    'sends the chosen variant of %s as %s when the ABI has its enum',
    async (type, data) => {
      await invoke([{ name: 'kind', type }], ['1'], { KdaTokenType });

      expect(mockDrawn[argument(0)]?.options).toEqual([
        { label: 'Fungible', value: 0 },
        { label: 'NonFungible', value: 1 },
        { label: 'SemiFungible', value: 2 },
      ]);
      expect(refusal(0)).toBeUndefined();
      expect(handedOver()).toEqual([data]);
    },
  );

  it('sends an untouched Option of one as no value', async () => {
    await invoke([{ name: 'kind', type: 'Option<KdaTokenType>' }], [''], {
      KdaTokenType,
    });

    expect(handedOver()).toEqual(['call@']);
  });

  it.each([
    ['KdaTokenType', ENUM_ERROR],
    ['Option<KdaTokenType>', TOKEN_TYPE_ERROR],
  ])(
    'refuses %s typed without its enum in the ABI, and sends nothing',
    async (type, message) => {
      await invoke([{ name: 'kind', type }], ['Fungible']);

      expect(mockHandOver).not.toHaveBeenCalled();
      expect(refusal(0)).toBe(message);
    },
  );

  it('still refuses one inside a struct when the ABI has its enum', async () => {
    await invoke(
      [{ name: 't', type: 'Token' }],
      ['{"n":1,"kind":"NonFungible"}'],
      { Token, KdaTokenType },
    );

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(refusal(0)).toBe(TOKEN_TYPE_ERROR);
  });
});
