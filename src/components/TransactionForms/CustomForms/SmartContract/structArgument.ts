import type { ABIType } from '@/types/contracts';
import { encodeByType, getJSType } from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';
import { nestedBytesType, withBytes } from './bytesArgument';

type Types = Record<string, ABIType>;

export const STRUCT_ERROR = 'Enter the struct as JSON, for example {"name": 1}';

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
    return isRecord(value) ? validateStruct(value, type, types) : STRUCT_ERROR;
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
