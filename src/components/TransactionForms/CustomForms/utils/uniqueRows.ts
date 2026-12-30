import { useEffect } from 'react';
import { useFormContext } from 'react-hook-form';

export const ADDRESS_TAKEN = 'This address is already used in another row';
export const URI_LABEL_TAKEN = 'This label is already used in another URI';
export const PARAMETER_TAKEN = 'This parameter is already used in another row';

const keyOf = (value: unknown): string =>
  value === undefined || value === null ? '' : String(value);

// A list sent as an object keyed by one field of its rows: a second row with
// a key already used would replace the first. Returns the rule of that field.
export const useUniqueRowKeys = (
  list: string,
  keyField: string,
  message: string,
): ((index: number) => true | string) => {
  const { watch, getValues, trigger, getFieldState, formState } =
    useFormContext<any>();

  const nameOf = (index: number) => `${list}[${index}].${keyField}`;
  const keysOf = (rows: unknown): string[] =>
    Array.isArray(rows) ? rows.map(row => keyOf(row?.[keyField])) : [];
  const shares = (keys: string[], index: number): boolean =>
    keys[index] !== '' &&
    keys.some((key, other) => other !== index && key === keys[index]);

  const keys = keysOf(watch(list));
  // The other row is not checked when this one takes its key or lets it go.
  const outdated = keys
    .map((_, index) => {
      const shown =
        getFieldState(nameOf(index), formState).error?.message === message;
      return shown !== shares(keys, index) ? nameOf(index) : '';
    })
    .filter(Boolean);

  useEffect(() => {
    if (outdated.length) trigger(outdated);
  }, [outdated.join()]);

  return index => (shares(keysOf(getValues(list)), index) ? message : true);
};
