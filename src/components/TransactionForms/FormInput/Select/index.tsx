import { useMulticontract } from '@/contexts/contract/multicontract';
import { controlLoading } from '@/components/TransactionForms/ControlSkeleton';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, useEffect, useState } from 'react';
import { FieldValues, get, useFormContext, Validate } from 'react-hook-form';
import { onChangeWrapper } from '..';
import { Container, HiddenInput } from './styles';

const BaseSelect = dynamic(() => import('@/components/Select'), {
  ssr: false,
  loading: controlLoading,
}) as any;

export interface IDropdownItem {
  label: string;
  value: any;
}

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === '';

// A link and the DOM hand a value over as text: 1 and "1" are one choice.
const sameChoice = (a: unknown, b: unknown) =>
  Object.is(a, b) ||
  (!isEmpty(a) &&
    !isEmpty(b) &&
    typeof a !== 'object' &&
    typeof b !== 'object' &&
    String(a) === String(b));

const findOption = (options: IDropdownItem[] | undefined, value: unknown) =>
  options?.find(item => item.value === value) ??
  options?.find(item => sameChoice(item.value, value));

export const NOT_IN_LIST = 'This value is not in the list';

// FormInput registers its own rule under the name first, and a second
// `validate` replaces it: the rule of a dropdown, and the one it hands on to.
type Rule = Validate<unknown, FieldValues>;
const fieldRules = new WeakMap<Rule, Rule | undefined>();

// The option on show and the form value it stands for. A selectFilter can
// rewrite the option's own value, and a defaultValue stands for none.
interface IShown {
  option: IDropdownItem;
  of?: unknown;
  always?: boolean;
}

export interface IFilter extends React.InputHTMLAttributes<HTMLInputElement> {
  options?: IDropdownItem[];
  selectPlaceholder?: string;
  title?: string;
  name?: string;
  error?: boolean;
  onInputChange?: (e: any) => void;
  handleScrollBottom?: () => void;
  creatable?: boolean;
  selectFilter?: (e: any) => any;
  loading?: boolean;
  customOnChange?: (e: any) => void;
  defaultValue?: string;
}

const Filter: React.FC<PropsWithChildren<IFilter>> = ({
  options,
  name,
  selectPlaceholder,
  title,
  error,
  value,
  handleScrollBottom,
  onInputChange,
  creatable,
  selectFilter,
  customOnChange,
  loading,
  defaultValue,
  ...rest
}) => {
  const {
    register,
    setValue,
    getValues,
    watch,
    control,
    trigger,
    getFieldState,
  } = useFormContext<any>();

  const { isMultiContract } = useMulticontract();

  const router = useRouter();
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [shown, setShown] = useState<IShown | undefined>(undefined);

  const held = name ? watch(name) : value;
  // Read in the render: a reset empties the form before any effect runs, and
  // the hidden input then hands back whatever it still shows.
  const selected =
    shown && (shown.always || (!isEmpty(held) && sameChoice(shown.of, held)))
      ? shown.option
      : undefined;

  // A list that is searched or paged shows a part of itself, and one that
  // is empty or loading none yet: neither tells that a value is not in it.
  const whole =
    !loading && !!options?.length && !onInputChange && !handleScrollBottom;
  // Nothing on show stands for the value, so it would be sent unseen. A
  // creatable list shows any text; a whole one shows all it can hold.
  const unlisted = (candidate: unknown) =>
    !isEmpty(candidate) &&
    !findOption(options, candidate) &&
    !(
      shown &&
      sameChoice(shown.always ? shown.option.value : shown.of, candidate)
    ) &&
    (creatable ? typeof candidate === 'object' : whole);
  const refused = unlisted(held);

  const registered: unknown = name
    ? get(control._fields, name)?._f?.validate
    : undefined;
  const ownRule = typeof registered === 'function' && (registered as Rule);
  const fieldRule =
    ownRule && fieldRules.has(ownRule)
      ? fieldRules.get(ownRule)
      : ownRule || undefined;
  // The rule of the field speaks first: it knows more than the list does.
  const validate: Rule = async (incoming, values) => {
    const told = fieldRule ? await fieldRule(incoming, values) : true;
    if (told !== true && told !== undefined) return told;
    return unlisted(incoming) ? NOT_IN_LIST : true;
  };
  fieldRules.set(validate, fieldRule);

  const handleSelect = (selected: any) => {
    if (name === undefined) return;

    customOnChange && customOnChange(selected);
    setShown({ option: selected, of: selected.value });
    setValue(name, selected.value, { shouldValidate: true });

    const e = {
      target: {
        name,
        value: selected.value,
      },
    } as React.ChangeEvent<HTMLInputElement>;
    // The form holds the pick by now. Given a nested name as well, the link
    // would repeat it as a flat key, which no form has a field for.
    const flatName = /[.[]/.test(name) ? '' : name;
    onChangeWrapper(isMultiContract, router, getValues, flatName)(e);
  };

  useEffect(() => {
    if (isEmpty(held)) return;
    const match = findOption(options, held);
    if (!match) {
      // A creatable list takes a value it does not have, as one typed in.
      if (creatable && typeof held !== 'object')
        setShown(prev =>
          prev && !prev.always && Object.is(prev.of, held)
            ? prev
            : { option: { label: String(held), value: held }, of: held },
        );
      return;
    }
    const own = match.value;
    const option: IDropdownItem = selectFilter ? selectFilter(match) : match;
    if (!option) return;
    setShown(prev =>
      prev &&
      prev.option.value === option.value &&
      prev.option.label === option.label &&
      Object.is(prev.of, own) &&
      !prev.always
        ? prev
        : { option, of: own },
    );
    // Following the form is no pick: no link is written, nobody is told.
    // Only this choice is retyped: a reset since the render is left alone.
    const current = name ? getValues(name) : undefined;
    if (name && !Object.is(own, current) && sameChoice(own, current))
      setValue(name, own);
  }, [held, options]);

  // The hidden input turns a text into its option's value as it registers,
  // and nobody is told: this tells those who watch the field, value unchanged.
  useEffect(() => {
    if (!name) return;
    const current = getValues(name);
    if (Object.is(current, held) || !sameChoice(current, held)) return;
    setValue(name, held);
    setValue(name, current);
  });

  // A refusal is taken back once the list or the form no longer earns it.
  useEffect(() => {
    if (!name || refused) return;
    if (getFieldState(name).error?.message === NOT_IN_LIST) trigger(name);
  }, [refused]);

  // A row that mounts or shifts under a name brings its value, and the
  // unmount of the row that had the name drops it: it goes back.
  useEffect(() => {
    if (!name || shown?.always || isEmpty(held) || !isEmpty(getValues(name)))
      return;
    const back = selected ? shown?.of : findOption(options, held)?.value;
    if (back !== undefined) setValue(name, back);
  }, [name]);

  useEffect(() => {
    if (defaultValue && parseInt(defaultValue)) {
      setShown({
        option: { value: parseInt(defaultValue), label: defaultValue },
        always: true,
      });
    }
  }, [defaultValue]);

  // The label and the message belong to the box the user sees.
  const {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': invalid,
    ...hiddenRest
  } = rest;

  return (
    <Container $error={error} isOpenMenu={isSelectOpen}>
      <BaseSelect
        placeholder={
          selectPlaceholder ? selectPlaceholder : `Choose ${title ? title : ''}`
        }
        onMenuOpen={() => setIsSelectOpen(true)}
        onMenuClose={() => setIsSelectOpen(false)}
        options={options}
        onChange={(e: any) => handleSelect(e)}
        onInputChange={onInputChange}
        // null and not undefined, at which react-select shows its last pick.
        value={selected?.value !== undefined ? selected : null}
        onMenuScrollToBottom={handleScrollBottom}
        creatable={creatable}
        isLoading={loading}
        loadingMessage={() => 'Loading...'}
        inputId={id}
        // react-select writes its own aria-describedby.
        aria-errormessage={describedBy}
        aria-invalid={invalid}
      />

      {name && (
        <HiddenInput
          {...hiddenRest}
          type="text"
          value={selected?.value !== undefined ? selected.value : ''}
          {...register(name, {
            // The input holds text: the form takes the option's own value.
            setValueAs: (incoming: unknown) =>
              (findOption(options, incoming) ?? { value: incoming }).value,
            validate,
          })}
        />
      )}
    </Container>
  );
};

export default Filter;
