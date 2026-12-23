import type { ABIType } from '@/types/contracts';
import { getJSType } from '@klever/connect-contracts';

type Types = Record<string, ABIType>;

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

// A value that is no object and an ABI that does not tell are left alone.
export const validateStruct = (
  value: unknown,
  type?: string,
  types?: Types,
): true | string => {
  try {
    return findProblem(value, type, types, false) ?? true;
  } catch {
    return true;
  }
};

// The text of an input: what is not JSON is left to the other rules.
export const validateStructArgument = (
  text: unknown,
  type?: string,
  types?: Types,
): true | string => {
  if (typeof text !== 'string') return true;
  try {
    return validateStruct(JSON.parse(text), type, types);
  } catch {
    return true;
  }
};
