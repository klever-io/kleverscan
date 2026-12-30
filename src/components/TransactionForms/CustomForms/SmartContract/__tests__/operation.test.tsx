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

const REQUIRED = 'This field is required';

const mockItem = { metadata: '' };
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: true,
    setMetadata: (value: string) => {
      mockItem.metadata = value;
    },
  }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('next/dynamic', () => (loader: any) => {
  const R = jest.requireActual('react');
  let Loaded: any = null;
  let pending: any = null;
  return (props: any) => {
    const [, force] = R.useState(0);
    R.useEffect(() => {
      if (Loaded) return;
      pending =
        pending ||
        loader().then((m: any) => {
          Loaded = m.default || m;
        });
      let live = true;
      pending.then(() => live && force((n: number) => n + 1));
      return () => {
        live = false;
      };
    }, []);
    return Loaded ? R.createElement(Loaded, props) : null;
  };
});
// The real Operation dropdown: a button per option and what it shows.
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: (props: any) => {
    const { createElement } = jest.requireActual('react');
    return createElement(
      'span',
      { 'data-shown': JSON.stringify(props.value?.label ?? null) },
      (props.options || []).map((option: { value: unknown }) =>
        createElement('button', {
          key: String(option.value),
          type: 'button',
          'data-option': String(option.value),
          onClick: () => props.onChange(option),
        }),
      ),
    );
  },
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/contexts/contract', () => ({ useContract: jest.fn() }));
jest.mock('@/utils/networkFunctions', () => ({
  getNetwork: jest.fn(() => 'mainnet'),
}));
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));
jest.mock('../CallValueSection', () => ({ CallValueSection: () => null }));

const mockHandOver = jest.fn();
let methods: UseFormReturn<Record<string, unknown>>;

const Harness = ({ defaults }: { defaults: Record<string, unknown> }) => {
  methods = useForm({ mode: 'all', defaultValues: defaults });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <SmartContract
          formKey={7}
          handleFormSubmit={async data => {
            mockHandOver(mockItem.metadata, data);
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
const run = async (action: () => void) => {
  await act(async () => action());
  await settle();
};
const mount = (defaults: Record<string, unknown> = {}) =>
  run(() => root.render(<Harness defaults={defaults} />));

beforeEach(() => {
  mockHandOver.mockClear();
  mockItem.metadata = '';
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const shown = () =>
  JSON.parse(
    host.querySelector('[data-shown]')!.getAttribute('data-shown') as string,
  );
const pick = (value: number) =>
  run(() =>
    (host.querySelector(`[data-option="${value}"]`) as HTMLElement).click(),
  );
const binaryInput = () =>
  host.querySelector('input[type="file"][accept=".wasm"]') as HTMLInputElement;
const chooseBinary = async (bytes: number[]) => {
  const input = binaryInput();
  const file = new File([new Uint8Array(bytes)], 'contract.wasm');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await run(() => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
};
const submit = () =>
  run(() => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
// "Clear form" on the page: back to the defaults, then those dropped as well.
const clearForm = () =>
  run(() => {
    methods.reset();
    methods.reset(
      Object.fromEntries(
        Object.keys(methods.getValues()).map(name => [name, undefined]),
      ),
    );
  });

describe('the Operation dropdown of the smart contract form', () => {
  it('asks for the operation again after Clear form and then sends a Deploy', async () => {
    await mount();
    await pick(1);
    await chooseBinary([0xaa, 0xbb]);
    expect(mockItem.metadata).toBe('aabb@0500@0506');

    await clearForm();
    expect(shown()).toBeNull();
    expect(binaryInput()).toBeNull();
    await submit();
    expect(mockHandOver).not.toHaveBeenCalled();
    expect(host.textContent).toContain(REQUIRED);

    await pick(1);
    expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    await chooseBinary([0xcc]);
    await submit();

    expect(mockHandOver).toHaveBeenCalledTimes(1);
    expect(mockHandOver.mock.calls[0]).toStrictEqual([
      'cc@0500@0506',
      { scType: 1, callValue: {} },
    ]);
  });

  // An Upgrade goes out as scType 0: its data names the upgrade.
  it.each([
    ['Deploy', '1', {}, 'cc@0500@0506', { scType: 1 }],
    [
      'Upgrade',
      '2',
      { address: 'klv1contract' },
      'upgradeContract@cc@0506',
      { scType: 0, address: 'klv1contract' },
    ],
  ])(
    'shows and sends a %s whose link holds the operation as text',
    async (label, scType, more, data, sent) => {
      await mount({ scType, ...more });
      expect(shown()).toBe(label);
      await chooseBinary([0xcc]);
      await submit();

      expect(mockHandOver.mock.calls).toStrictEqual([
        [data, { ...sent, callValue: {} }],
      ]);
    },
  );

  it.each([
    ['an empty text', { scType: '' }],
    ['nothing', {}],
    ['a text no operation has', { scType: 'abc' }],
    ['a number no operation has', { scType: 3 }],
  ])('refuses to send with %s as the operation', async (_label, defaults) => {
    await mount({ address: 'klv1contract', function: 'f', ...defaults });
    expect(shown()).toBeNull();
    await submit();

    expect(mockHandOver).not.toHaveBeenCalled();
    expect(host.textContent).toContain(REQUIRED);
  });
});
