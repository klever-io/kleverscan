import { optionLeaf } from './scalarArgument';

// The range of each sized type: the encoder reads usize and isize as 32 bits.
const RANGES: Record<string, [string, string]> = {
  u8: ['0', '255'],
  u16: ['0', '65535'],
  u32: ['0', '4294967295'],
  usize: ['0', '4294967295'],
  u64: ['0', '18446744073709551615'],
  i8: ['-128', '127'],
  i16: ['-32768', '32767'],
  i32: ['-2147483648', '2147483647'],
  isize: ['-2147483648', '2147483647'],
  i64: ['-9223372036854775808', '9223372036854775807'],
};

const rangeOf = (type: string): [string, string] | undefined =>
  Object.prototype.hasOwnProperty.call(RANGES, type) ? RANGES[type] : undefined;

export const isIntegerType = (type?: string): boolean =>
  typeof type === 'string' &&
  (rangeOf(type) !== undefined || type === 'BigUint' || type === 'BigInt');

// A number or its decimal text, compared as a BigInt: no float in between.
const wholeNumber = (value: unknown): bigint | undefined => {
  // Above 2^53 a number has already lost digits: only its text is exact.
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? BigInt(value) : undefined;
  }
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return /^-?\d+$/.test(text) ? BigInt(text) : undefined;
};

const SIGNED = ['i8', 'i16', 'i32', 'isize', 'i64'];

// A signed type goes out as its shortest unsigned bytes, a sized one only at
// top level: from 0x80 up the first byte reads as the sign of a negative.
const signProblem = (
  number: bigint,
  type: string,
  subject: string,
  nested: boolean,
): string | undefined => {
  const shortest = type === 'BigInt' || (!nested && SIGNED.includes(type));
  if (!shortest || number < BigInt(0)) return undefined;
  const hex = number.toString(16);
  const signed = hex.length % 2 === 0 && parseInt(hex[0], 16) >= 8;
  return signed
    ? `${subject} cannot be sent as ${type} from this form yet`
    : undefined;
};

// What keeps a value from going out as the integer type, if anything. The
// encoder wraps, truncates and reads an empty text as zero without a throw.
export const integerProblem = (
  value: unknown,
  type: string,
  subject = 'This value',
  nested = false,
): string | undefined => {
  if (!isIntegerType(type)) return undefined;
  const number = wholeNumber(value);
  const range = rangeOf(type);
  if (range) {
    const inside =
      number !== undefined &&
      number >= BigInt(range[0]) &&
      number <= BigInt(range[1]);
    return inside
      ? signProblem(number, type, subject, nested)
      : `${subject} must be a whole number from ${range[0]} to ${range[1]} (${type})`;
  }
  if (number === undefined)
    return `${subject} must be a whole number (${type})`;
  if (number >= BigInt(0)) return signProblem(number, type, subject, nested);
  // The encoder sends a negative BigInt as zero bytes.
  return type === 'BigUint'
    ? `${subject} must be a whole number, not negative (BigUint)`
    : `${subject} cannot be negative, a negative BigInt is not supported yet`;
};

const isBlank = (value: unknown): boolean =>
  value === '' ||
  value === undefined ||
  value === null ||
  (typeof value === 'number' && isNaN(value));

// A top-level argument, also under an Option<. A blank one is no value.
export const validateIntegerArgument = (
  value: unknown,
  rawType?: string,
): true | string => {
  if (typeof rawType !== 'string' || isBlank(value)) return true;
  const leaf = optionLeaf(rawType);
  // Under an Option< the encoder writes a sized type at its full width.
  return integerProblem(value, leaf, undefined, leaf !== rawType) ?? true;
};

const WIDE = ['u64', 'i64', 'usize', 'isize', 'BigUint', 'BigInt'];

// The types a number input cannot hold: it rounds what is typed above 2^53.
export const isWideIntegerArgument = (rawType?: unknown): boolean =>
  typeof rawType === 'string' && WIDE.includes(optionLeaf(rawType));

export const longNumberError = (token: string): string =>
  `Put ${token} in quotes: a number this long loses digits`;

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

// Counted on the text: a whole number is compared as a BigInt, a fraction
// keeps fifteen digits and never parses to a whole number.
const losesDigits = (token: string): boolean => {
  const [mantissa, exponent = '0'] = token.replace(/^-/, '').split(/[eE]/);
  const [whole, fraction = ''] = mantissa.split('.');
  let digits = (whole + fraction).replace(/^0+/, '');
  let power = Number(exponent) - fraction.length;
  while (power < 0 && digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    power++;
  }
  if (digits === '') return false;
  if (power < 0) return digits.length > 15 || Number.isInteger(Number(token));
  return (
    digits.length + power > 16 || BigInt(digits + '0'.repeat(power)) > MAX_SAFE
  );
};

// The first bare number of a JSON text that is another number once parsed.
export const longJsonNumber = (text: unknown): string | undefined => {
  if (typeof text !== 'string') return undefined;
  const bare = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  const tokens = bare.match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g) ?? [];
  return tokens.find(losesDigits);
};

// The lower bound of a number input, which refuses below zero without one.
// A BigInt has none: its own rule names what cannot be sent.
export const integerInputMin = (rawType?: string): number | undefined => {
  if (typeof rawType !== 'string') return undefined;
  const leaf = optionLeaf(rawType);
  if (leaf === 'BigInt') return -Infinity;
  const range = rangeOf(leaf);
  return range ? Number(range[0]) : undefined;
};
