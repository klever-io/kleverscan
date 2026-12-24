import type { ABIType } from '@/types/contracts';
import { getJSType, hexToBytes } from '@klever/connect-contracts';

type Types = Record<string, ABIType>;

// The names the encoder sends to encodeBytes. It matches them by exact case
// and throws on any other spelling, so no case folding here.
const BYTES_TYPES = ['bytes', 'BoxedBytes', '&[u8]', 'Vec<u8>'];

export const BYTES_ERROR = 'Enter a hex value, for example 0x68656c6c6f';
export const BYTES_HINT = 'Hex, with or without 0x';
export const BYTES_PLACEHOLDER = 'E.g. 0x68656c6c6f';
export const NESTED_BYTES_ERROR =
  'Every bytes value must be hex, for example 0x68656c6c6f';
export const NESTED_BYTES_HINT = 'Bytes values as hex, with or without 0x';

export const isBytesType = (type?: string): boolean =>
  BYTES_TYPES.includes(type ?? '');

export const isBytesArgument = (rawType?: string): boolean => {
  if (typeof rawType !== 'string') return false;
  const inner = rawType.match(/^Option<(.*)>$/)?.[1];
  return (
    isBytesType(rawType) || (inner !== undefined && isBytesArgument(inner))
  );
};

// Empty and a bare 0x are valid: both are zero bytes.
export const isHex = (value: string): boolean =>
  /^(0x)?([0-9a-f]{2})*$/i.test(value);

export const stripHexPrefix = (value: string): string =>
  value.replace(/^0x/i, '');

export const validateBytes = (value: unknown): true | string =>
  typeof value !== 'string' || isHex(value) || BYTES_ERROR;

// An ABI comes from a file or the API: a field or a type may be missing.
const structFields = (type: string, types?: Types) => {
  if (types?.[type]?.type !== 'struct') return undefined;
  const fields = types[type].fields;
  return Array.isArray(fields) ? fields : [];
};

const isByteArray = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(item => Number.isInteger(item) && item >= 0 && item <= 255);

// Same order as encodeByType: bytes, a struct by name, Option<, List< or Vec<.
const hasBytesLeaf = (
  type: string,
  types?: Types,
  seen: string[] = [],
): boolean => {
  if (typeof type !== 'string') return false;
  if (isBytesType(type)) return true;
  const fields = structFields(type, types);
  if (fields) {
    return (
      !seen.includes(type) &&
      fields.some(field => hasBytesLeaf(field?.type, types, [...seen, type]))
    );
  }
  if (type.startsWith('Option<')) {
    return hasBytesLeaf(type.slice(7, -1), types, seen);
  }
  if (type.startsWith('List<') || type.startsWith('Vec<')) {
    return hasBytesLeaf(type.slice(type.indexOf('<') + 1, -1), types, seen);
  }
  return false;
};

const walk = (
  value: unknown,
  type: string,
  types: Types | undefined,
  onBad: () => void,
): unknown => {
  if (!hasBytesLeaf(type, types)) return value;
  if (isBytesType(type)) {
    if (typeof value === 'string' && isHex(value)) {
      return hexToBytes(stripHexPrefix(value));
    }
    // An array of byte numbers goes to the encoder as it is.
    if (!isByteArray(value)) onBad();
    return value;
  }
  const fields = structFields(type, types);
  if (fields) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      onBad();
      return value;
    }
    const copy: Record<string, unknown> = { ...value };
    fields.forEach(field => {
      if (!hasBytesLeaf(field?.type, types)) return;
      copy[field.name] = walk(copy[field.name], field.type, types, onBad);
    });
    return copy;
  }
  if (type.startsWith('Option<')) {
    if (value === null || value === undefined) return value;
    return walk(value, type.slice(7, -1), types, onBad);
  }
  if (!Array.isArray(value)) {
    onBad();
    return value;
  }
  const inner = type.slice(type.indexOf('<') + 1, -1);
  return value.map(item => walk(item, inner, types, onBad));
};

// A copy with every hex text at a bytes position turned into real bytes.
export const convertNestedBytes = (
  value: unknown,
  type: string,
  types?: Types,
): unknown => walk(value, type, types, () => undefined);

export const hasValidNestedBytes = (
  value: unknown,
  type: string,
  types?: Types,
): boolean => {
  let valid = true;
  walk(value, type, types, () => {
    valid = false;
  });
  return valid;
};

// The encoder wants real bytes: a string comes out as garbage. A value
// with a bytes text that is not hex goes on as it is, the form refuses it.
export const withBytes = <T>(value: T, type: string, types?: Types): T =>
  hasValidNestedBytes(value, type, types)
    ? (convertNestedBytes(value, type, types) as T)
    : value;

// The type parseArgument encodes a JSON argument by, when it holds bytes.
// It reads a list item type up to the first '>', so that is repeated here.
export const nestedBytesType = (
  rawType = '',
  types?: Types,
  jsType?: string,
): string | undefined => {
  if (typeof rawType !== 'string') return undefined;
  const kind = jsType || getJSType(rawType);
  let type: string | undefined;
  if (kind === 'object' || kind === 'struct') {
    type = structFields(rawType, types) && rawType;
  } else if (kind === 'array') {
    const list = rawType.toLowerCase().startsWith('option')
      ? rawType.match(/<(.*)>/)?.[1]
      : rawType;
    // A tuple and an array are read as 'array' too: only a list is converted.
    if (/^list</i.test(list ?? '')) {
      type = `List<${list?.split('<')[1]?.split('>')[0]}>`;
    }
  }
  return type && hasBytesLeaf(type, types) ? type : undefined;
};

export const validateNestedBytes = (
  value: unknown,
  type?: string,
  types?: Types,
): true | string => {
  if (!type || !hasBytesLeaf(type, types)) return true;
  if (typeof value !== 'string' || value === '') return true;
  try {
    return hasValidNestedBytes(JSON.parse(value), type, types)
      ? true
      : NESTED_BYTES_ERROR;
  } catch {
    return NESTED_BYTES_ERROR;
  }
};
