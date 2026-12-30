import { encodeByType, getJSType } from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';

export const BOOL_ERROR = 'Enter true or false';
export const ADDRESS_ERROR = 'Enter a valid Klever address';

const noTypes = { types: {} } as ContractABI;

// The input types the arguments section draws with a label and a value.
const DRAWN_TYPES = [
  'text',
  'string',
  'number',
  'checkbox',
  'array',
  'variadic',
  'object',
  'struct',
  'enum',
];

// Any other type, like the "hidden" of a shared link, is drawn as plain text.
export const drawnArgumentType = (type?: string): string | undefined =>
  type === undefined || DRAWN_TYPES.includes(type) ? type : 'text';

// An optional<T> is an argument that is there or not: no Option<, which
// always is one argument.
export const isOptionalArgument = (rawType?: unknown): boolean =>
  typeof rawType === 'string' && /^optional</i.test(rawType);

// A variadic or a multi argument is several arguments, an optional one is
// one or none: the form sends none of them.
export const isVariadicArgument = (
  rawType?: unknown,
  jsType?: string,
): boolean =>
  jsType === 'variadic' ||
  (typeof rawType === 'string' &&
    (getJSType(rawType) === 'variadic' || isOptionalArgument(rawType)));

// Where a blank is no value while an empty text would be one.
const OPTIONAL_TEXT = [
  'Option<String>',
  'Option<&str>',
  'Option<ManagedBuffer>',
  'Option<TokenIdentifier>',
  'Option<Address>',
];
export const EMPTY_OPTION_HINT = 'An empty field sends no value';

export const isOptionalText = (rawType?: unknown): boolean =>
  typeof rawType === 'string' && OPTIONAL_TEXT.includes(rawType);

export const optionLeaf = (rawType: string): string => {
  let type = rawType;
  while (/^Option<.*>$/.test(type)) type = type.slice(7, -1);
  return type;
};

export const isBoolArgument = (rawType?: string): boolean =>
  typeof rawType === 'string' &&
  ['bool', 'boolean'].includes(optionLeaf(rawType));

// A bool that can be left out: a toggle is always true or false, so it is
// drawn as a choice with no value in it.
export const isOptionalBool = (rawType?: unknown): boolean => {
  if (typeof rawType !== 'string') return false;
  const inner = rawType.replace(/^optional<(.*)>$/i, '$1');
  return (
    (inner !== rawType || inner.startsWith('Option<')) && isBoolArgument(inner)
  );
};

export const BOOL_CHOICES = [
  { label: 'No value', value: '' },
  { label: 'True', value: 'true' },
  { label: 'False', value: 'false' },
];

// The encoder sends any text as true, "false" and "0" as well.
export const boolValue = (value: unknown): boolean | undefined => {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim().toLowerCase();
  if (text === 'true' || text === '1') return true;
  return text === 'false' || text === '0' ? false : undefined;
};

const isEmpty = (value: unknown): boolean =>
  value === '' || value === undefined || value === null;

export const validateBoolArgument = (
  value: unknown,
  rawType?: string,
): true | string =>
  !isBoolArgument(rawType) ||
  isEmpty(value) ||
  boolValue(value) !== undefined ||
  BOOL_ERROR;

export const validateAddressArgument = (
  value: unknown,
  rawType?: string,
): true | string => {
  if (typeof rawType !== 'string' || optionLeaf(rawType) !== 'Address') {
    return true;
  }
  if (typeof value !== 'string' || value === '') return true;
  try {
    encodeByType(value, 'Address', noTypes);
    return true;
  } catch {
    return ADDRESS_ERROR;
  }
};
