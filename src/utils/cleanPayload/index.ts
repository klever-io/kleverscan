type Plain = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Plain => {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

// JSON turns NaN and both infinities into null, so they count as empty.
const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  (typeof value === 'number' && !Number.isFinite(value));

// Drops object keys holding null, undefined or a non-finite number. Array
// elements and emptied objects stay: the node tells missing from empty.
export const cleanPayload = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map(item => cleanPayload(item)) as unknown as T;
  }
  if (!isPlainObject(value)) return value;

  const cleaned: Plain = {};
  Object.keys(value).forEach(key => {
    if (!isEmpty(value[key])) cleaned[key] = cleanPayload(value[key]);
  });
  return cleaned as T;
};
