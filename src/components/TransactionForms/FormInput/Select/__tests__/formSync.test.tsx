import theme from '@/styles/theme';
import { act, useEffect } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  UseFormReturn,
} from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import FormInput from '../..';

type Option = { label: string; value: unknown };

const mockLog: unknown[][] = [];
const mockReal = { on: false };
const mockRouter = {
  query: {} as Record<string, unknown>,
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/utils', () => ({
  setQueryAndRouter: (query: Record<string, unknown>) => {
    mockLog.push(['url', query.contractDetails]);
  },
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
// A button per option, and the value the dropdown is told to show.
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: (props: any) => {
    const { createElement } = jest.requireActual('react');
    if (mockReal.on) {
      const Real = jest.requireActual('@/components/Select').default;
      return createElement(Real, props);
    }
    return createElement(
      'span',
      {
        'data-select': '',
        'data-shown': JSON.stringify(
          props.value === undefined ? 'uncontrolled' : props.value,
        ),
      },
      (props.options || []).map((option: Option) =>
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

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const OPERATIONS: Option[] = [
  { label: 'Deploy', value: 1 },
  { label: 'Invoke', value: 0 },
  { label: 'Upgrade', value: 2 },
];
const DEPLOY = OPERATIONS[0];
const INVOKE = OPERATIONS[1];
const UPGRADE = OPERATIONS[2];

let methods: UseFormReturn<Record<string, unknown>>;
const customOnChange = jest.fn((option: Option) => {
  mockLog.push(['custom', option.value, methods.getValues(NAME.current)]);
});
const NAME = { current: 'kind' };
const onSubmit = jest.fn();

const Harness = ({
  defaultValues,
  options,
  defaultValue,
}: {
  defaultValues: Record<string, unknown>;
  options: Option[];
  defaultValue?: string;
}) => {
  methods = useForm({ mode: 'all', defaultValues });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <FormInput
            name={NAME.current}
            title="Kind"
            type="dropdown"
            options={options as { label: string; value: any }[]}
            customOnChange={customOnChange}
            defaultValue={defaultValue}
            required
          />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

let removeRow: (index: number) => void;

// Rows as the forms render them: keyed by id, named by position.
const Rows = () => {
  methods = useForm({ mode: 'all', defaultValues: { rows: [{}, {}, {}] } });
  const { fields, remove } = useFieldArray({
    control: methods.control,
    name: 'rows',
  });
  removeRow = remove;
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form>
          {fields.map((field, index) => (
            <FormInput
              key={field.id}
              name={`rows[${index}].kind`}
              type="dropdown"
              options={OPERATIONS as { label: string; value: any }[]}
            />
          ))}
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

// Rows filled from defaults, with the reset the Contract form runs on mount.
const ResetRows = ({ defaults }: { defaults: Record<string, unknown> }) => {
  methods = useForm({ mode: 'all', defaultValues: defaults });
  const { fields } = useFieldArray({ control: methods.control, name: 'rows' });
  useEffect(() => {
    methods.reset(defaults);
  }, [defaults]);
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          {fields.map((field, index) => (
            <FormInput
              key={field.id}
              name={`rows[${index}].kind`}
              type="dropdown"
              options={OPERATIONS as { label: string; value: any }[]}
            />
          ))}
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

// What a form tells: the values a watcher saw and the setValue calls made.
const seen: unknown[] = [];
const setCalls: unknown[][] = [];
const told = { renders: 0, flags: {} as Record<string, unknown> };
const NO_DEFAULTS = {};
const NO_OPTIONS: Option[] = [];

// A sibling as Withdraw has them: it renders a field for one choice only.
const Watcher = () => {
  const kind = useFormContext().watch('kind');
  seen.push(kind);
  return kind === 1 ? <FormInput name="amount" title="Amount" /> : null;
};

// Its effect runs before those of the dropdown below it, in the same commit.
const Earlier = ({ tick, action }: { tick: number; action?: () => void }) => {
  useEffect(() => {
    if (tick) action?.();
  }, [tick]);
  return null;
};

interface IWatched {
  defaults?: Record<string, unknown>;
  options?: Option[];
  resetOnMount?: boolean;
  tick?: number;
  action?: () => void;
  second?: boolean;
}

const Watched = ({
  defaults = NO_DEFAULTS,
  options = OPERATIONS,
  resetOnMount = false,
  tick = 0,
  action,
  second = false,
}: IWatched) => {
  methods = useForm({ mode: 'all', defaultValues: defaults });
  useEffect(() => {
    if (resetOnMount) methods.reset(defaults);
  }, [defaults]);
  told.renders++;
  const { isDirty, dirtyFields, touchedFields, errors } = methods.formState;
  told.flags = {
    isDirty,
    dirty: Object.keys(dirtyFields),
    touched: Object.keys(touchedFields),
    errors: Object.keys(errors),
  };
  const setValue = ((...args: [string, unknown]) => {
    setCalls.push(args);
    return methods.setValue(...args);
  }) as typeof methods.setValue;
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods} setValue={setValue}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <Earlier tick={tick} action={action} />
          <FormInput
            name="kind"
            title="Kind"
            type="dropdown"
            options={options as { label: string; value: any }[]}
            customOnChange={customOnChange}
            required
          />
          {second && (
            <FormInput
              name="other"
              type="dropdown"
              options={OPERATIONS as { label: string; value: any }[]}
            />
          )}
          <Watcher />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};
const CLEAN = { isDirty: false, dirty: [], touched: [], errors: [] };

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
const mount = (
  defaultValues: Record<string, unknown> = {},
  options: Option[] = OPERATIONS,
  defaultValue?: string,
) =>
  run(() =>
    root.render(
      <Harness
        defaultValues={defaultValues}
        options={options}
        defaultValue={defaultValue}
      />,
    ),
  );

const hidden = () =>
  host.querySelector(`input[name="${NAME.current}"]`) as HTMLInputElement;
// The option the dropdown shows: null is a dropdown told to show nothing.
const shown = () =>
  JSON.parse(
    hidden()
      .parentElement!.querySelector('[data-select]')!
      .getAttribute('data-shown') as string,
  );
const held = () => methods.getValues(NAME.current);
const pick = (value: unknown) =>
  run(() =>
    (
      hidden().parentElement!.querySelector(
        `[data-option="${value}"]`,
      ) as HTMLElement
    ).click(),
  );
// "Clear form" on the page: back to the defaults, then those dropped as well.
const clearForm = () => {
  methods.reset();
  methods.reset(
    Object.fromEntries(
      Object.keys(methods.getValues()).map(name => [name, undefined]),
    ),
  );
};

const show = (props: IWatched = {}) =>
  run(() => root.render(<Watched {...props} />));
const submit = () =>
  run(() => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
const amount = () => host.querySelector('input[name="amount"]');

beforeEach(() => {
  seen.length = 0;
  setCalls.length = 0;
  told.renders = 0;
  mockLog.length = 0;
  mockReal.on = false;
  NAME.current = 'kind';
  customOnChange.mockClear();
  onSubmit.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('a dropdown shows what the form holds', () => {
  it.each([
    ['a reset to nothing', () => methods.reset({})],
    ['Clear form', clearForm],
    ['a value emptied from outside', () => methods.setValue('kind', undefined)],
    ['a value set to an empty text', () => methods.setValue('kind', '')],
  ])('shows nothing and holds nothing after %s', async (_label, empty) => {
    await mount();
    await pick(1);
    expect(shown()).toEqual(DEPLOY);
    expect(held()).toBe(1);

    await run(empty);

    expect(shown()).toBeNull();
    expect(hidden().value).toBe('');
    expect(held() ?? '').toBe('');
  });

  it('shows the default a reset brings and holds it as the option does', async () => {
    await mount();
    await pick(1);
    await run(() => methods.reset({ kind: 2 }));

    expect(shown()).toEqual(UPGRADE);
    expect(held()).toBe(2);
  });

  it('shows the option a value set from outside matches', async () => {
    await mount();
    await pick(1);
    await run(() => methods.setValue('kind', 0));

    expect(shown()).toEqual(INVOKE);
    expect(held()).toBe(0);
  });

  it.each([
    ['in the defaults', { kind: '1' }, () => undefined],
    ['from a reset', {}, () => methods.reset({ kind: '1' })],
    ['from outside', {}, () => methods.setValue('kind', '1')],
    ['over another pick', { kind: 2 }, () => methods.setValue('kind', '1')],
  ])(
    'holds the number of the option when it arrives as text %s',
    async (_label, defaultValues, arrive) => {
      await mount(defaultValues);
      await run(arrive);

      expect(held()).toBe(1);
      expect(shown()).toEqual(DEPLOY);
      // Following the form is no pick: no link is written, nobody is told.
      expect(mockLog).toEqual([]);
      expect(customOnChange).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      'a boolean',
      [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
      'false',
      false,
      { label: 'No', value: false },
    ],
    [
      'an asset id',
      [
        { label: 'KLV', value: 'KLV' },
        { label: 'KFI', value: 'KFI' },
      ],
      'KFI',
      'KFI',
      { label: 'KFI', value: 'KFI' },
    ],
  ])(
    'holds %s as the option does',
    async (_label, options, arrives, holds, shows) => {
      await mount({ kind: arrives }, options);

      expect(held()).toBe(holds);
      expect(shown()).toEqual(shows);
    },
  );

  it('takes no text for an option that holds an object', async () => {
    await mount({ kind: '[object Object]' }, [
      { label: 'Thing', value: { id: 1 } },
    ]);

    expect(held()).toBe('[object Object]');
    expect(shown()).toBeNull();
  });

  it('holds the number when the hidden input is left with Tab', async () => {
    await mount();
    await pick(1);
    await run(() => {
      hidden().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });

    expect(held()).toBe(1);
    expect(shown()).toEqual(DEPLOY);
  });

  it('keeps a pick the options no longer list', async () => {
    await mount();
    await pick(1);
    await run(() =>
      root.render(<Harness defaultValues={{}} options={[INVOKE]} />),
    );

    expect(shown()).toEqual(DEPLOY);
    expect(held()).toBe(1);
    expect(mockLog).toHaveLength(2);
  });

  it('keeps the pick of a row that moves up when the row above is removed', async () => {
    await run(() => root.render(<Rows />));
    for (const [row, value] of [
      [1, 2],
      [2, 0],
      [0, 1],
    ]) {
      NAME.current = `rows[${row}].kind`;
      await pick(value);
    }
    expect(mockLog).toHaveLength(3);

    await run(() => removeRow(0));

    expect(methods.getValues('rows')).toStrictEqual([{ kind: 2 }, { kind: 0 }]);
    NAME.current = 'rows[0].kind';
    expect(shown()).toEqual(UPGRADE);
    NAME.current = 'rows[1].kind';
    expect(shown()).toEqual(INVOKE);
    expect(mockLog).toHaveLength(3);
  });

  it('still shows the number a defaultValue brings', async () => {
    await mount({}, [], '12');

    expect(shown()).toEqual({ label: '12', value: 12 });
  });

  it('refuses a value no option holds as a missing one', async () => {
    await mount({ kind: 'abc' });
    await run(() => {
      host
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
    });

    expect(shown()).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(host.textContent).toContain('This field is required');
  });
});

describe('a dropdown in a row the form fills and then resets on mount', () => {
  it.each([
    ['a number', 2, UPGRADE],
    ['a text', '2', UPGRADE],
    ['the value 0', 0, INVOKE],
  ])(
    'keeps %s the unmount of the first rows dropped',
    async (_label, arrives, option) => {
      // The dropdown code loads on first use: these rows mount with it there.
      await mount();
      const rows = [{ kind: option.value }, { kind: 1 }];
      const defaults = { rows: [{ kind: arrives }, { kind: 1 }] };
      await run(() => root.render(<ResetRows defaults={defaults} />));

      expect(methods.getValues('rows')).toEqual(rows);
      NAME.current = 'rows[0].kind';
      expect(shown()).toEqual(option);
      NAME.current = 'rows[1].kind';
      expect(shown()).toEqual(DEPLOY);
      expect(mockLog).toEqual([]);

      await submit();
      expect(onSubmit.mock.calls.map(call => call[0])).toEqual([{ rows }]);
    },
  );
});

describe('those who watch a dropdown value', () => {
  const TEXT = { kind: '1', amount: 5 };

  it('see the number of the option when a text arrives and the form resets on mount', async () => {
    await show({ defaults: TEXT, resetOnMount: true });

    expect(seen[seen.length - 1]).toBe(1);
    expect(amount()).not.toBeNull();
    expect(held()).toBe(1);
    expect(shown()).toEqual(DEPLOY);
    // Telling them is no pick and no edit.
    expect(mockLog).toEqual([]);
    expect(customOnChange).not.toHaveBeenCalled();
    expect(told.flags).toEqual(CLEAN);

    await submit();
    expect(onSubmit.mock.calls[0][0]).toEqual({ kind: 1, amount: 5 });
  });

  it('see the number when the options arrive after the text', async () => {
    await show({ defaults: TEXT, options: NO_OPTIONS });
    expect(seen[seen.length - 1]).toBe('1');
    expect(amount()).toBeNull();

    await show({ defaults: TEXT });

    expect(seen[seen.length - 1]).toBe(1);
    expect(amount()).not.toBeNull();
    expect(shown()).toEqual(DEPLOY);
    expect(mockLog).toEqual([]);
  });

  it('are told once: a later render writes nothing', async () => {
    await show({ defaults: TEXT, resetOnMount: true });
    const calls = setCalls.length;
    const renders = told.renders;

    await settle();
    expect(told.renders).toBe(renders);
    await show({ defaults: TEXT, resetOnMount: true });

    expect(setCalls).toHaveLength(calls);
    expect(told.renders).toBe(renders + 1);
    expect(held()).toBe(1);
  });

  it('are not told while a field in Custom value mode is typed in', async () => {
    await show({ defaults: { other: '2' }, second: true });
    await run(() =>
      (host.querySelector('[data-option="text"]') as HTMLElement).click(),
    );
    const calls = setCalls.length;
    const input = hidden();
    for (const text of ['2', '21']) {
      await run(() => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(input, text);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    expect(setCalls).toHaveLength(calls);
    expect(held()).toBe('21');
    expect(methods.getValues('other')).toBe(2);
  });
});

describe('a form emptied or reset between a render and its effects', () => {
  const emptied = () => {
    expect(held() ?? '').toBe('');
    expect(shown()).toBeNull();
    expect(hidden().value).toBe('');
  };
  const reset = () => {
    expect(held()).toBe(2);
    expect(shown()).toEqual(UPGRADE);
  };

  // The render reads the value, Earlier changes the form, and only then run
  // the effects of the dropdown, with the value of that render.
  it.each([
    ['Clear form', '1', clearForm, emptied],
    ['Clear form', 1, clearForm, emptied],
    ['a reset to nothing', '1', () => methods.reset({}), emptied],
    ['a reset to nothing', 1, () => methods.reset({}), emptied],
    ['a reset to defaults', '1', () => methods.reset({ kind: 2 }), reset],
    ['a reset to defaults', 1, () => methods.reset({ kind: 2 }), reset],
  ])(
    'follows %s and does not bring %p back',
    async (_label, value, action, follows) => {
      await show();
      await run(() => {
        methods.reset({ kind: value }, { keepDefaultValues: true });
        root.render(
          <Watched options={[...OPERATIONS]} tick={1} action={action} />,
        );
      });

      follows();
      expect(mockLog).toEqual([]);
    },
  );
});

describe('a pick by the user', () => {
  it('tells customOnChange, then sets the value, then writes the link', async () => {
    NAME.current = 'rows[0].kind';
    await mount();
    await pick(1);

    // customOnChange ran before the value was set, the link after it.
    expect(mockLog).toEqual([
      ['custom', 1, ''],
      ['url', '{"rows":[{"kind":1}]}'],
    ]);
    expect(held()).toBe(1);
    expect(shown()).toEqual(DEPLOY);
  });
});

describe('the Custom value text mode', () => {
  it('leaves a typed value as text, also one an option holds as a number', async () => {
    await mount();
    await pick(1);
    await run(() =>
      (host.querySelector('[data-option="text"]') as HTMLElement).click(),
    );
    const input = hidden();
    // Only the Custom value switch is a dropdown now.
    expect(host.querySelectorAll('[data-select]')).toHaveLength(1);
    await run(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, '2');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(held()).toBe('2');
  });
});

describe('the real dropdown', () => {
  const key = (name: string) =>
    run(() => {
      hidden()
        .parentElement!.querySelector('.react-select__input')!
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: name, bubbles: true }),
        );
    });
  const own = (part: string) =>
    hidden().parentElement!.querySelector(`.react-select__${part}`);
  const label = () => own('single-value')?.textContent ?? null;

  // react-select keeps its own last pick when it is handed undefined.
  it('shows its placeholder again after the form was emptied', async () => {
    mockReal.on = true;
    await mount();
    await key('ArrowDown');
    await key('Enter');
    expect(label()).toBe('Deploy');
    expect(held()).toBe(1);

    await run(() => methods.reset({}));

    expect(label()).toBeNull();
    expect(own('placeholder')).not.toBeNull();
  });
});
