import { PERCENTAGE_PRECISION } from '@/utils/globalVariables';

export const EMPTY_MARKER = '- -';

export const referralFee = (referralPercentage?: number): string => {
  if (referralPercentage === undefined) return '0%';
  if (
    typeof referralPercentage !== 'number' ||
    !Number.isFinite(referralPercentage) ||
    referralPercentage < 0
  ) {
    return EMPTY_MARKER;
  }
  const percent = referralPercentage / 10 ** PERCENTAGE_PRECISION;
  return `${Number(percent.toFixed(PERCENTAGE_PRECISION))}%`;
};

export const displayName = (name: string | undefined, id: string): string =>
  typeof name === 'string' && name.trim() !== '' ? name.trim() : id;
