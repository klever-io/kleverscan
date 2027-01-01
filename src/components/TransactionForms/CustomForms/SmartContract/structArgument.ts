import type { ABIType } from '@/types/contracts';
import { encodeByType, getJSType } from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';
import {
  hasValidNestedBytes,
  isBytesType,
  nestedBytesType,
  withBytes,
} from './bytesArgument';
import {
  integerProblem,
  isIntegerType,
  longJsonNumber,
  longNumberError,
} from './integerArgument';
import { isOptionalArgument, isVariadicArgument } from './scalarArgument';

type Types = Record<string, ABIType>;

export const STRUCT_ERROR = 'Enter the struct as JSON, for example {"name": 1}';
export const LIST_ERROR = 'Enter the list as JSON, for example [1, 2]';
export const UNSUPPORTED_ERROR =
  'This argument type cannot be sent from this form yet';
export const OPTIONAL_ERROR =
  'Leave this empty: a value for an optional argument cannot be sent from this form yet';
export const TOKEN_TYPE_ERROR =
  'A KdaTokenType inside a struct, a list or an Option cannot be sent from this form yet';
export const TOKEN_TYPE_ENUM_ERROR =
  'A KdaTokenType can only be sent with an ABI that describes it as an enum';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// The struct an argument is read as: its own type or the one under a single
// Option<. A name the encoder reads as a type of its own is not a struct.
export const structArgumentName = (
  rawType?: string,
  types?: Types,
): string | undefined => {
  if (typeof rawType !== 'string') return undefined;
  const name = rawType.match(/^Option<(.*)>$/)?.[1] ?? rawType;
  return getJSType(name) === name && types?.[name]?.type === 'struct'
    ? name
    : undefined;
};

// The enum an argument is read as: its own type or the one under one Option<.
export const enumArgumentName = (
  rawType?: unknown,
  types?: Types,
): string | undefined => {
  if (typeof rawType !== 'string') return undefined;
  const name = rawType.match(/^Option<(.*)>$/)?.[1] ?? rawType;
  return getJSType(name) === name && types?.[name]?.type === 'enum'
    ? name
    : undefined;
};

// A number that is the discriminant of no variant goes out as it is. A name
// is left to the encoder, an enum without numbers has nothing to check.
export const enumProblem = (
  value: unknown,
  name: string,
  enumType?: ABIType,
  subject = 'This value',
): string | undefined => {
  const variants: unknown = enumType?.variants;
  if (!Array.isArray(variants)) return undefined;
  const numbers = variants
    .map(variant => variant?.discriminant)
    .filter(discriminant => typeof discriminant === 'number');
  const isNumeric =
    typeof value === 'number' ||
    (typeof value === 'string' && value.trim() !== '' && !isNaN(Number(value)));
  // Only the number of a variant goes out: its fields would be left behind.
  const chosen = variants.find(variant =>
    isNumeric
      ? variant?.discriminant === Number(value)
      : typeof value === 'string' && variant?.name === value.trim(),
  );
  if (Array.isArray(chosen?.fields) && chosen.fields.length > 0) {
    return `${subject} is a variant of ${name} with fields, which cannot be sent from this form yet`;
  }
  if (!isNumeric || numbers.length === 0) return undefined;
  return numbers.includes(Number(value))
    ? undefined
    : `${subject} is not a variant of ${name}`;
};

export const validateEnumArgument = (
  value: unknown,
  rawType?: unknown,
  types?: Types,
): true | string => {
  const name = enumArgumentName(rawType, types);
  if (!name) return true;
  return enumProblem(value, name, types?.[name]) ?? true;
};

const isBlank = (value: unknown): boolean =>
  value === '' ||
  value === undefined ||
  value === null ||
  (typeof value === 'number' && isNaN(value)) ||
  (Array.isArray(value) && value.length === 0);

// A variadic, a multi or an optional argument holding anything: not sent
// from here yet. Left blank it is no argument.
export const validateVariadicArgument = (
  value: unknown,
  rawType?: unknown,
  jsType?: string,
): true | string => {
  if (!isVariadicArgument(rawType, jsType) || isBlank(value)) return true;
  return isOptionalArgument(rawType) ? OPTIONAL_ERROR : UNSUPPORTED_ERROR;
};

// In the order the encoder reads a type: its own names, a struct, Option<,
// List< or Vec<.
const holdsTokenType = (
  type: unknown,
  types?: Types,
  seen: string[] = [],
): boolean => {
  if (typeof type !== 'string') return false;
  if (type === 'KdaTokenType') return true;
  const known = types?.[type];
  if (known) {
    const fields: unknown = known.fields;
    return (
      known.type === 'struct' &&
      Array.isArray(fields) &&
      !seen.includes(type) &&
      fields.some(field => holdsTokenType(field?.type, types, [...seen, type]))
    );
  }
  if (type.startsWith('Option<')) {
    return holdsTokenType(type.slice(7, -1), types, seen);
  }
  if (type.startsWith('List<') || type.startsWith('Vec<')) {
    return holdsTokenType(type.slice(type.indexOf('<') + 1, -1), types, seen);
  }
  return false;
};

// Below the top level the encoder sends a KdaTokenType as its name with a
// length, where a contract reads one byte.
// Whether the value itself carries one: an Option< left out sends nothing.
const carriesTokenType = (
  value: unknown,
  type: unknown,
  types?: Types,
): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof type !== 'string' || !holdsTokenType(type, types)) return false;
  if (type === 'KdaTokenType') return true;
  const known = types?.[type];
  if (known) {
    const fields: { name?: string; type?: string }[] = known.fields || [];
    return (
      isRecord(value) &&
      fields.some(field =>
        carriesTokenType(value[String(field?.name)], field?.type, types),
      )
    );
  }
  const inner = type.slice(type.indexOf('<') + 1, -1);
  if (type.startsWith('Option<')) return carriesTokenType(value, inner, types);
  return (
    Array.isArray(value) &&
    value.some(item => carriesTokenType(item, inner, types))
  );
};

const parsed = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

export const hasNestedTokenType = (
  rawType: unknown,
  types: Types | undefined,
  value: unknown,
): boolean =>
  rawType !== 'KdaTokenType' && carriesTokenType(parsed(value), rawType, types);

// At top level, also under one Option<, the form sends an enum of the ABI as
// its number, one byte. Anywhere else the encoder writes the name as text.
export const validateTokenTypeArgument = (
  value: unknown,
  rawType?: unknown,
  types?: Types,
): true | string => {
  if (isBlank(value)) return true;
  if (enumArgumentName(rawType, types) === 'KdaTokenType') return true;
  if (rawType === 'KdaTokenType') return TOKEN_TYPE_ENUM_ERROR;
  return !hasNestedTokenType(rawType, types, value) || TOKEN_TYPE_ERROR;
};

// The item type of a list as its ABI writes it, also under one Option<.
export const listItemType = (rawType?: string): string | undefined => {
  if (typeof rawType !== 'string') return undefined;
  const list = rawType.match(/^Option<(.*)>$/i)?.[1] ?? rawType;
  return list.match(/^List<(.*)>$/i)?.[1];
};

// The struct parseArgument encodes item by item: it reads the item type of
// a list up to the first '>', so that is repeated here.
export const structListName = (
  rawType?: string,
  types?: Types,
  jsType?: string,
): string | undefined => {
  if (typeof rawType !== 'string') return undefined;
  if ((jsType || getJSType(rawType)) !== 'array') return undefined;
  const list = rawType.toLowerCase().startsWith('option')
    ? rawType.match(/<(.*)>/)?.[1]
    : rawType;
  const inner = list?.split('<')[1]?.split('>')[0];
  return inner !== undefined && structArgumentName(inner, types) === inner
    ? inner
    : undefined;
};

// Per struct: unknown keys in the order of the value, then the fields in ABI
// order, each one missing or read in depth. The first problem wins.
const findProblem = (
  value: unknown,
  type: unknown,
  types: Types | undefined,
  nested: boolean,
): string | undefined => {
  if (typeof type !== 'string') return undefined;
  const struct = types?.[type];
  if (struct?.type === 'struct') {
    const fields: unknown = struct.fields;
    if (!Array.isArray(fields) || !isRecord(value)) return undefined;
    const names = fields.map(field => field?.name);
    if (names.every(name => typeof name === 'string')) {
      const unknown = Object.keys(value).find(key => !names.includes(key));
      if (unknown !== undefined) return `Unknown field "${unknown}" in ${type}`;
    }
    for (const field of fields) {
      const name = field?.name;
      const fieldType = field?.type;
      if (typeof name !== 'string' || typeof fieldType !== 'string') continue;
      const present =
        Object.prototype.hasOwnProperty.call(value, name) &&
        value[name] !== undefined;
      // The encoder reads a nested struct itself and throws on a key that is
      // not there, also an optional one: only the top struct may leave it out.
      if (!present && (nested || !fieldType.startsWith('Option<'))) {
        return `Missing field "${name}" in ${type}`;
      }
      const problem = present
        ? findProblem(value[name], fieldType, types, true)
        : undefined;
      if (problem) return problem;
    }
    return undefined;
  }
  if (type.startsWith('Option<')) {
    return findProblem(value, type.slice(7, -1), types, nested);
  }
  if (type.startsWith('List<') || type.startsWith('Vec<')) {
    if (!Array.isArray(value)) return undefined;
    const inner = type.slice(type.indexOf('<') + 1, -1);
    for (const item of value) {
      const problem = findProblem(item, inner, types, true);
      if (problem) return problem;
    }
  }
  return undefined;
};

const SCALARS = [
  'u8',
  'u16',
  'u32',
  'usize',
  'u64',
  'i8',
  'i16',
  'i32',
  'isize',
  'i64',
  'bool',
  'boolean',
  'Address',
  'BigUint',
  'BigInt',
  'bytes',
  'BoxedBytes',
  'Vec<u8>',
  '&[u8]',
  'TokenIdentifier',
  'KdaTokenType',
  'String',
  '&str',
  'ManagedBuffer',
];

// Whether the encoder reads the type, in its own order. Only then a throw
// tells something about the value: a type it cannot read throws on any.
const isEncodable = (
  type: unknown,
  types: Types | undefined,
  seen: string[] = [],
): boolean => {
  if (typeof type !== 'string') return false;
  if (SCALARS.includes(type) || type.startsWith('utf-8 string')) return true;
  const known = types?.[type];
  if (known) {
    if (seen.includes(type)) return true;
    if (known.type === 'enum') {
      const variants: unknown = known.variants;
      return Array.isArray(variants) && variants.every(isRecord);
    }
    const fields: unknown = known.fields;
    return (
      known.type === 'struct' &&
      Array.isArray(fields) &&
      fields.every(
        field =>
          typeof field?.name === 'string' &&
          isEncodable(field?.type, types, [...seen, type]),
      )
    );
  }
  if (type.startsWith('Option<')) {
    return isEncodable(type.slice(7, -1), types, seen);
  }
  if (type.startsWith('List<') || type.startsWith('Vec<')) {
    return isEncodable(type.slice(type.indexOf('<') + 1, -1), types, seen);
  }
  return false;
};

const encodes = (value: unknown, type: string, types?: Types): boolean => {
  try {
    encodeByType(value, type, { types: types || {} } as ContractABI, true);
    return true;
  } catch {
    return false;
  }
};

const TEXT_TYPES = [
  'Address',
  'TokenIdentifier',
  'KdaTokenType',
  'String',
  '&str',
  'ManagedBuffer',
];

// The encoder sends any text as true and an object as "[object Object]".
// Types in the order the encoder reads them; bytes have their own rule.
const findMistyped = (
  value: unknown,
  type: unknown,
  types: Types | undefined,
  subject: string,
): string | undefined => {
  if (typeof type !== 'string' || isBytesType(type)) return undefined;
  if (isIntegerType(type)) return integerProblem(value, type, subject, true);
  if (type === 'bool' || type === 'boolean') {
    // The numbers 0 and 1 go out as false and true, as at top level.
    return typeof value === 'boolean' || value === 0 || value === 1
      ? undefined
      : `${subject} must be true or false`;
  }
  if (TEXT_TYPES.includes(type) || type.startsWith('utf-8 string')) {
    return typeof value === 'string'
      ? undefined
      : `${subject} must be text in quotes`;
  }
  const known = types?.[type];
  if (known) {
    if (known.type === 'enum') return enumProblem(value, type, known, subject);
    const fields: unknown = known.fields;
    if (known.type !== 'struct' || !Array.isArray(fields) || !isRecord(value)) {
      return undefined;
    }
    for (const field of fields) {
      if (typeof field?.name !== 'string') continue;
      const problem = findMistyped(
        value[field.name],
        field?.type,
        types,
        `Field "${field.name}" in ${type}`,
      );
      if (problem) return problem;
    }
    return undefined;
  }
  if (type.startsWith('Option<')) {
    return value === null || value === undefined
      ? undefined
      : findMistyped(value, type.slice(7, -1), types, subject);
  }
  if (type.startsWith('List<') || type.startsWith('Vec<')) {
    if (!Array.isArray(value)) return undefined;
    const inner = type.slice(type.indexOf('<') + 1, -1);
    for (const item of value) {
      const problem = findMistyped(item, inner, types, subject);
      if (problem) return problem;
    }
  }
  return undefined;
};

// The fields as parseArgument encodes them, one by one, without its catch.
// The value comes with its bytes converted.
const findUnencodable = (
  value: Record<string, unknown>,
  name: string,
  types: Types | undefined,
  where: string,
): string | undefined => {
  const fields: unknown = types?.[name]?.fields;
  if (!Array.isArray(fields)) return undefined;
  for (const field of fields) {
    const fieldName = field?.name;
    const type = field?.type;
    if (typeof fieldName !== 'string' || !isEncodable(type, types)) continue;
    const fieldValue = value[fieldName];
    // The encoder sends null as the text "null" or as false.
    const isNull = fieldValue === null && !type.startsWith('Option<');
    if (isNull || !encodes(fieldValue, type, types)) {
      return `Could not encode field "${fieldName}" in ${where}`;
    }
    const mistyped = findMistyped(
      fieldValue,
      type,
      types,
      `Field "${fieldName}" in ${where}`,
    );
    if (mistyped) return mistyped;
  }
  return undefined;
};

// A value that is no object and an ABI that does not tell are left alone.
export const validateStruct = (
  value: unknown,
  type?: string,
  types?: Types,
): true | string => {
  try {
    const problem = findProblem(value, type, types, false);
    if (problem) return problem;
    const name = structArgumentName(type, types);
    if (!name || !isRecord(value)) return true;
    const converted = withBytes(value, name, types);
    return findUnencodable(converted, name, types, name) ?? true;
  } catch {
    return true;
  }
};

// The text of a struct input: empty is no value, any other text has to be a
// JSON object. A type that is no struct is left to the other rules.
export const validateStructArgument = (
  text: unknown,
  type?: string,
  types?: Types,
): true | string => {
  try {
    if (!structArgumentName(type, types)) return true;
    if (text === '' || text === undefined || text === null) return true;
    let value: unknown;
    try {
      value = JSON.parse(text as string);
    } catch {
      return STRUCT_ERROR;
    }
    if (!isRecord(value)) return STRUCT_ERROR;
    const long = longJsonNumber(text);
    return long ? longNumberError(long) : validateStruct(value, type, types);
  } catch {
    return true;
  }
};

// The text of a list of structs, item by item as parseArgument sends it.
// What is no JSON list is left alone: it goes out as no value.
export const validateStructListArgument = (
  text: unknown,
  rawType?: string,
  types?: Types,
  jsType?: string,
): true | string => {
  try {
    const name = structListName(rawType, types, jsType);
    if (!name || typeof text !== 'string') return true;
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return true;
    const problem = findProblem(list, `List<${name}>`, types, false);
    if (problem) return problem;
    const bytesType = nestedBytesType(rawType, types, 'array');
    const items = bytesType ? withBytes(list, bytesType, types) : list;
    for (let index = 0; index < items.length; index++) {
      const item: unknown = items[index];
      const where = `item ${index + 1} of ${rawType}`;
      const field = isRecord(item)
        ? findUnencodable(item, name, types, where)
        : undefined;
      if (field) return field;
      if (isEncodable(name, types) && !encodes(item, name, types)) {
        return `Could not encode ${where}`;
      }
    }
    return true;
  } catch {
    return true;
  }
};

// The text of a list: a JSON list of a type parseArgument encodes item by
// item. A list of structs and bytes that are not hex have their own rules.
export const validateListArgument = (
  text: unknown,
  rawType?: string,
  types?: Types,
  jsType?: string,
): true | string => {
  if (typeof rawType !== 'string' || typeof text !== 'string') return true;
  if (text === '' || (jsType || getJSType(rawType)) !== 'array') return true;
  const inner = listItemType(rawType);
  // An item that is a list, a Vec or an Option went out as a bare count.
  if (inner === undefined || inner.includes('<')) return UNSUPPORTED_ERROR;
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch {
    return LIST_ERROR;
  }
  if (!Array.isArray(list)) return LIST_ERROR;
  const long = longJsonNumber(text);
  if (long) return longNumberError(long);
  try {
    if (structListName(rawType, types, jsType)) return true;
    const bytesType = nestedBytesType(rawType, types, 'array');
    if (bytesType && !hasValidNestedBytes(list, bytesType, types)) return true;
    const items = bytesType ? withBytes(list, bytesType, types) : list;
    for (let index = 0; index < items.length; index++) {
      const item: unknown = items[index];
      const unencodable =
        item === null ||
        (isEncodable(inner, types) && !encodes(item, inner, types));
      if (unencodable) {
        return `Could not encode item ${index + 1} of ${rawType}`;
      }
      const mistyped = findMistyped(
        item,
        inner,
        types,
        `Item ${index + 1} of ${rawType}`,
      );
      if (mistyped) return mistyped;
    }
    return true;
  } catch {
    return true;
  }
};
