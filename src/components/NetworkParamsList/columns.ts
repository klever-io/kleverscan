export type ParamColumnKey = 'number' | 'parameter' | 'currentValue' | 'action';

/** Table query-key prefix; the refresh button watches it to spin. */
export const PARAMS_DATA_NAME = 'parameters';

interface IParamColumn {
  key: ParamColumnKey;
  header: string;
  i18nKey: string;
  width?: number;
  span?: number;
  rightAligned?: boolean;
}

/** The action column has no heading: its button names itself. */
export const PARAM_COLUMNS: IParamColumn[] = [
  {
    key: 'number',
    header: 'Number',
    i18nKey: 'proposals:Table.Number',
    width: 100,
  },
  {
    key: 'parameter',
    header: 'Parameter',
    i18nKey: 'proposals:Table.Parameter',
    span: 2,
  },
  {
    key: 'currentValue',
    header: 'Current value',
    i18nKey: 'proposals:Table.CurrentValue',
    width: 220,
    rightAligned: true,
  },
  { key: 'action', header: '', i18nKey: '', width: 200 },
];

export const HEADED_COLUMNS = PARAM_COLUMNS.filter(c => c.i18nKey !== '');

export const RIGHT_ALIGNED_COLUMNS = PARAM_COLUMNS.reduce<number[]>(
  (indexes, column, index) =>
    column.rightAligned ? [...indexes, index] : indexes,
  [],
);
