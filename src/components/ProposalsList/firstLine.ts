export const fullFirstLine = (description: unknown): string => {
  if (typeof description !== 'string') return '';
  const first = description
    .split(/\r\n|\r|\n/)
    .find(line => line.trim() !== '');
  return first === undefined ? '' : first.replace(/\s+/g, ' ').trim();
};
