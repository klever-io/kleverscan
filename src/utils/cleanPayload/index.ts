type Plain = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Plain => {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const isEmpty = (value: unknown): boolean =>
  value === null || value === undefined || Number.isNaN(value);

// Drops object keys holding null, undefined or NaN. Array elements and emptied
// objects stay: the node tells a missing object from an empty one.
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
