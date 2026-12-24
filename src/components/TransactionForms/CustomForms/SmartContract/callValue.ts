export const DUPLICATE_TOKEN_ERROR =
  'This token is already used in another row';

const tokenOf = (row: unknown): unknown =>
  typeof row === 'object' && row !== null
    ? (row as { label?: unknown }).label
    : undefined;

// Whether a row above this one holds the same token: only the last amount of
// a token is sent.
export const isDuplicateToken = (rows: unknown, index: number): boolean => {
  if (!Array.isArray(rows)) return false;
  const token = tokenOf(rows[index]);
  return (
    typeof token === 'string' &&
    token !== '' &&
    rows.slice(0, index).some(row => tokenOf(row) === token)
  );
};

export const hasDuplicateToken = (rows: unknown): boolean =>
  Array.isArray(rows) &&
  rows.some((_row, index) => isDuplicateToken(rows, index));
