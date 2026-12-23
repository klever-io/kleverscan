// The names the encoder sends to encodeBytes. It matches them by exact case
// and throws on any other spelling, so no case folding here.
const BYTES_TYPES = ['bytes', 'BoxedBytes', '&[u8]', 'Vec<u8>'];

export const BYTES_ERROR = 'Enter a hex value, for example 0x68656c6c6f';
export const BYTES_HINT = 'Hex, with or without 0x';
export const BYTES_PLACEHOLDER = 'E.g. 0x68656c6c6f';

export const isBytesType = (type?: string): boolean =>
  BYTES_TYPES.includes(type ?? '');

export const isBytesArgument = (rawType?: string): boolean =>
  isBytesType(rawType) || isBytesType(rawType?.match(/^Option<(.*)>$/)?.[1]);

// Empty and a bare 0x are valid: both are zero bytes.
export const isHex = (value: string): boolean =>
  /^(0x)?([0-9a-f]{2})*$/i.test(value);

export const stripHexPrefix = (value: string): string =>
  value.replace(/^0x/i, '');

export const validateBytes = (value: unknown): true | string =>
  typeof value !== 'string' || isHex(value) || BYTES_ERROR;
