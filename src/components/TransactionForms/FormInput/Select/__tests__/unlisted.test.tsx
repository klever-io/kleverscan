import theme from '@/styles/theme';
import { act, useEffect } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import FormInput from '../..';

type Option = { label: string; value: unknown };

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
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
// A button per option, and the value the dropdown is told to show.
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: (props: any) => {
    const { createElement } = jest.requireActual('react');
    return createElement(
      'span',
      { 'data-select': '', 'data-shown': JSON.stringify(props.value) },
      (props.options || []).map((option: Option) =>
        createElement('button', {
          key: String(option.label),
          type: 'button',
          'data-option': String(option.label),
          onClick: () => props.onChange(option),
        }),
      ),
    );
  },
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const NOT_IN_LIST = 'This value is not in the list';
const REQUIRED = 'This field is required';

const LISTED =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
const UNLISTED =
  'klv1zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzpgm89z';
const VALIDATORS: Option[] = [{ label: 'Validator one', value: LISTED }];
const WITH_UNLISTED: Option[] = [
  ...VALIDATORS,
  { label: 'Validator two', value: UNLISTED },
];
const KINDS: Option[] = [
  { label: 'Deploy', value: 1 },
  { label: 'Invoke', value: 0 },
  { label: 'Upgrade', value: 2 },
];
const NONE: Option[] = [];

let methods: UseFormReturn<Record<string, unknown>>;
const onSubmit = jest.fn();

interface IForm {
  defaultValues?: Record<string, unknown>;
  resetOnMount?: boolean;
  options?: Option[];
  creatable?: boolean;
  required?: boolean;
  loading?: boolean;
  defaultValue?: string;
  propsValidate?: () => unknown;
  selectFilter?: (option: Option) => Option;
  onInputChange?: (text: string) => void;
  handleScrollBottom?: () => void;
}

const Form = ({
  defaultValues,
  resetOnMount = false,
  options = KINDS,
  ...field
}: IForm) => {
  methods = useForm({ mode: 'all', defaultValues });
  // The Contract form resets to the details of a link as it mounts.
  useEffect(() => {
    if (resetOnMount) methods.reset(defaultValues);
  }, [defaultValues]);
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(data => onSubmit(data))}>
          <FormInput
            name="kind"
            title="Kind"
            type="dropdown"
            options={options as { label: string; value: any }[]}
            {...field}
          />
        </form>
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
const show = (props: IForm = {}) => run(() => root.render(<Form {...props} />));
const hidden = () =>
  host.querySelector('input[name="kind"]') as HTMLInputElement;
// The option the dropdown shows: null is a dropdown told to show nothing.
const shown = () =>
  JSON.parse(
    hidden()
      .parentElement!.querySelector('[data-select]')!
      .getAttribute('data-shown') as string,
  );
const held = () => methods.getValues('kind');
const pick = (label: string) =>
  run(() =>
    (
      hidden().parentElement!.querySelector(
        `[data-option="${label}"]`,
      ) as HTMLElement
    ).click(),
  );
const submit = () =>
  run(() => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
const sent = () => onSubmit.mock.calls.map(([data]) => data);
// "Clear form" on the page: back to the defaults, then those dropped as well.
const clearForm = () => {
  methods.reset();
  methods.reset(
    Object.fromEntries(
      Object.keys(methods.getValues()).map(name => [name, undefined]),
    ),
  );
};

beforeEach(() => {
  onSubmit.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('a creatable dropdown given a value its list does not have', () => {
  const linked = { defaultValues: { kind: UNLISTED }, creatable: true };
  const created = { label: UNLISTED, value: UNLISTED };

  it('shows the value as the one chosen, and sends it', async () => {
    await show({ ...linked, options: VALIDATORS, required: true });

    expect(shown()).toEqual(created);
    expect(hidden().value).toBe(UNLISTED);

    await submit();

    expect(sent()).toEqual([{ kind: UNLISTED }]);
    expect(host.textContent).not.toContain(REQUIRED);
    expect(host.textContent).not.toContain(NOT_IN_LIST);
  });

  it.each([
    ['is empty', { options: NONE }],
    ['is loading', { options: VALIDATORS, loading: true }],
  ])('shows it while the list %s as well', async (_label, list) => {
    await show({ ...linked, ...list, required: true });

    expect(shown()).toEqual(created);

    await submit();

    expect(sent()).toEqual([{ kind: UNLISTED }]);
  });

  it('shows and sends it when the form resets to the link as it mounts', async () => {
    await show({
      ...linked,
      options: VALIDATORS,
      required: true,
      resetOnMount: true,
    });

    expect(shown()).toEqual(created);

    await submit();

    expect(sent()).toEqual([{ kind: UNLISTED }]);
  });

  // As Delegate draws its validators: searched, paged, and late.
  it.each([
    ['has loaded', VALIDATORS],
    ['is empty', NONE],
  ])(
    'refuses an object, which it cannot show, when the list %s',
    async (_l, options) => {
      await show({
        defaultValues: { kind: { address: UNLISTED } },
        creatable: true,
        options,
        required: true,
        resetOnMount: true,
        onInputChange: jest.fn(),
        handleScrollBottom: jest.fn(),
      });
      await submit();

      expect(shown()).toBeNull();
      expect(sent()).toEqual([]);
      expect(host.textContent).toContain(NOT_IN_LIST);
    },
  );

  it('shows the option of the list once the list has the value', async () => {
    await show({ ...linked, options: VALIDATORS });
    await show({ ...linked, options: WITH_UNLISTED });

    expect(shown()).toEqual(WITH_UNLISTED[1]);
    expect(held()).toBe(UNLISTED);
  });

  it('shows a value the form is given later', async () => {
    await show({ creatable: true, options: VALIDATORS });
    expect(shown()).toBeNull();

    await run(() => methods.setValue('kind', UNLISTED));

    expect(shown()).toEqual(created);
  });

  it('shows nothing for nothing, and refuses that as a missing value', async () => {
    await show({ creatable: true, options: VALIDATORS, required: true });
    await submit();

    expect(shown()).toBeNull();
    expect(sent()).toEqual([]);
    expect(host.textContent).toContain(REQUIRED);
  });

  it('still shows and sends a value of the list', async () => {
    await show({
      defaultValues: { kind: LISTED },
      creatable: true,
      options: VALIDATORS,
      required: true,
    });

    expect(shown()).toEqual(VALIDATORS[0]);

    await submit();

    expect(sent()).toEqual([{ kind: LISTED }]);
  });

  it('keeps the option a pick showed when the list no longer has it', async () => {
    await show({ creatable: true, options: VALIDATORS });
    await pick('Validator one');
    await show({ creatable: true, options: NONE });

    expect(shown()).toEqual(VALIDATORS[0]);
  });

  it('is emptied by a reset', async () => {
    await show({ ...linked, options: VALIDATORS });
    expect(shown()).toEqual(created);

    await run(clearForm);

    expect(shown()).toBeNull();
    expect(hidden().value).toBe('');
    expect(held() ?? '').toBe('');
  });
});

describe('a dropdown given a value its loaded list does not have', () => {
  const linked = { defaultValues: { kind: 'abc' } };
  const ABC: Option = { label: 'Abc', value: 'abc' };

  it('refuses the value with a message on the field, and does not send it', async () => {
    await show(linked);
    await submit();

    expect(sent()).toEqual([]);
    expect(host.textContent).toContain(NOT_IN_LIST);
    expect(shown()).toBeNull();
    expect(held()).toBe('abc');
  });

  it('refuses it on a required field the form reset to the link as it mounted', async () => {
    await show({ ...linked, required: true, resetOnMount: true });
    await submit();

    expect(sent()).toEqual([]);
    expect(shown()).toBeNull();
    expect(host.textContent).toContain(NOT_IN_LIST);
  });

  it('sends a value of the list on such a field', async () => {
    await show({
      defaultValues: { kind: '2' },
      required: true,
      resetOnMount: true,
    });
    await submit();

    expect(sent()).toEqual([{ kind: 2 }]);
  });

  it.each([
    ['is empty', { options: NONE }],
    ['is missing', { options: null as unknown as Option[] }],
    ['is loading', { loading: true }],
  ])('does not refuse it while the list %s', async (_label, list) => {
    await show({ ...linked, ...list });
    await submit();

    expect(sent()).toEqual([{ kind: 'abc' }]);
    expect(host.textContent).not.toContain(NOT_IN_LIST);
  });

  // The pack currency of an ITO: ten assets of many, and a rule of its own.
  it.each([
    ['is searched', { onInputChange: jest.fn() }],
    ['is paged', { handleScrollBottom: jest.fn() }],
  ])('does not refuse it when the list %s', async (_label, part) => {
    await show({ ...linked, ...part, required: true, resetOnMount: true });
    await submit();

    expect(sent()).toEqual([{ kind: 'abc' }]);
    expect(host.textContent).not.toContain(NOT_IN_LIST);
  });

  it('refuses it once the list has loaded without it', async () => {
    await show({ ...linked, loading: true });
    await show({ ...linked, loading: false });
    await submit();

    expect(sent()).toEqual([]);
    expect(host.textContent).toContain(NOT_IN_LIST);
  });

  it('takes the refusal back and sends the value once the list has it', async () => {
    await show(linked);
    await submit();
    expect(host.textContent).toContain(NOT_IN_LIST);

    await show({ ...linked, options: [...KINDS, ABC] });

    expect(shown()).toEqual(ABC);
    expect(host.textContent).not.toContain(NOT_IN_LIST);

    await submit();

    expect(sent()).toEqual([{ kind: 'abc' }]);
  });

  it('takes the refusal back when a value of the list is picked', async () => {
    await show(linked);
    await submit();
    await pick('Upgrade');

    expect(host.textContent).not.toContain(NOT_IN_LIST);

    await submit();

    expect(sent()).toEqual([{ kind: 2 }]);
  });

  it('still sends a value of the list, a number given as text as well', async () => {
    await show({ defaultValues: { kind: '2' } });
    await submit();

    expect(shown()).toEqual(KINDS[2]);
    expect(sent()).toEqual([{ kind: 2 }]);
    expect(host.textContent).not.toContain(NOT_IN_LIST);
  });

  it('sends nothing chosen when the field is not required', async () => {
    await show();
    await submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain(NOT_IN_LIST);
  });

  it('does not refuse a pick the list no longer has', async () => {
    await show();
    await pick('Deploy');
    await show({ options: [KINDS[1]] });
    await submit();

    expect(shown()).toEqual(KINDS[0]);
    expect(sent()).toEqual([{ kind: 1 }]);
  });

  it('does not refuse a pick whose option a selectFilter rewrote', async () => {
    const assets: Option[] = [{ label: 'NFT-AB12/1', value: 'NFT-AB12/1' }];
    const selectFilter = (option: Option) => {
      option.label = option.label.split('/')[0];
      option.value = option.label;
      return option;
    };

    await show({ options: assets, selectFilter });
    await pick('NFT-AB12/1');
    await submit();

    expect(sent()).toEqual([{ kind: 'NFT-AB12/1' }]);
    expect(host.textContent).not.toContain(NOT_IN_LIST);
  });

  it('does not refuse the number a defaultValue shows', async () => {
    await show({ defaultValues: { kind: 12 }, defaultValue: '12' });
    await submit();

    expect(shown()).toEqual({ label: '12', value: 12 });
    expect(sent()).toEqual([{ kind: 12 }]);
  });

  it('refuses a value other than the number a defaultValue shows', async () => {
    await show({ defaultValues: { kind: 13 }, defaultValue: '12' });
    await submit();

    expect(sent()).toEqual([]);
    expect(host.textContent).toContain(NOT_IN_LIST);
  });

  it('still runs the rule its field brings, on a value of the list', async () => {
    const propsValidate = jest.fn((): unknown => 'Rule of the field');

    await show({ defaultValues: { kind: 2 }, propsValidate });
    await submit();

    expect(sent()).toEqual([]);
    expect(host.textContent).toContain('Rule of the field');

    propsValidate.mockReturnValue(true);
    await submit();

    expect(sent()).toEqual([{ kind: 2 }]);
  });

  it('lets the rule of the field speak first, and refuses after it', async () => {
    const propsValidate = jest.fn((): unknown => 'Rule of the field');

    await show({ ...linked, propsValidate });
    await submit();

    expect(sent()).toEqual([]);
    expect(host.textContent).toContain('Rule of the field');
    expect(host.textContent).not.toContain(NOT_IN_LIST);

    propsValidate.mockReturnValue(true);
    await submit();

    expect(sent()).toEqual([]);
    expect(host.textContent).toContain(NOT_IN_LIST);
  });

  it('is emptied by a reset, the refusal with it', async () => {
    await show(linked);
    await submit();
    expect(host.textContent).toContain(NOT_IN_LIST);

    await run(clearForm);

    expect(shown()).toBeNull();
    expect(hidden().value).toBe('');
    expect(held() ?? '').toBe('');
    expect(host.textContent).not.toContain(NOT_IN_LIST);

    await submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
