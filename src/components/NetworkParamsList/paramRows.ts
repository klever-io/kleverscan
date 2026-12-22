import { NUMBER_LOCALE } from '@/components/DataList/format';
import { proposalsMap } from '@/components/Tabs/NetworkParams/proposalsMap';
import { formatAmount } from '@/utils/formatFunctions';

export interface INetworkParamRow {
  number: number;
  name: string;
  parameter: string;
  currentValue: string;
}

type Payload = { parameters?: Record<string, { value?: unknown }> } | null;

export const paramRows = (data: Payload | undefined): INetworkParamRow[] => {
  if (!data) return [];
  const live = data.parameters ?? {};
  return Object.keys(proposalsMap)
    .map((key, index) => {
      const entry = proposalsMap[key as keyof typeof proposalsMap];
      const raw = live[key]?.value;
      let currentValue = '';
      if (raw) {
        const value = Number(raw) / 10 ** entry.precision;
        const formatted =
          entry.unit === 'Gas'
            ? formatAmount(value)
            : value.toLocaleString(NUMBER_LOCALE);
        currentValue = `${formatted} ${entry.unit}`;
      }
      return {
        number: index,
        name: key,
        parameter: entry.message || '',
        currentValue,
      };
    })
    .filter(row => row.parameter !== '' && row.currentValue !== '');
};
