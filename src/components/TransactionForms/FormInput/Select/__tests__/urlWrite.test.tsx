import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Select from '..';

type Option = { label: string; value: unknown };

const mockDropdown: { pick: (option: Option) => void } = {
  pick: () => undefined,
};
const mockWrites: Record<string, unknown>[] = [];
const mockRouter = {
  query: { contract: 'ProposalContract', tab: 'x' } as Record<string, unknown>,
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/utils', () => ({
  setQueryAndRouter: (query: Record<string, unknown>) => {
    mockWrites.push(query);
  },
}));
// The dropdown itself is not under test: it hands its onChange to the test.
jest.mock('next/dynamic', () => () => (props: any) => {
  mockDropdown.pick = props.onChange;
  return null;
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let methods: UseFormReturn<Record<string, unknown>>;
const customOnChange = jest.fn();

const Harness = ({
  name,
  defaultValues,
}: {
  name: string;
  defaultValues: Record<string, unknown>;
}) => {
  methods = useForm({ mode: 'all', defaultValues });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Select name={name} options={[]} customOnChange={customOnChange} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockWrites.length = 0;
  customOnChange.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const pick = async (
  name: string,
  defaultValues: Record<string, unknown>,
  option: Option,
) => {
  await act(async () => {
    root.render(<Harness name={name} defaultValues={defaultValues} />);
  });
  await act(async () => {
    mockDropdown.pick(option);
  });
};

const writtenDetails = () => {
  expect(mockWrites).toHaveLength(1);
  return mockWrites[0].contractDetails as string;
};

describe('the link after a dropdown pick', () => {
  it.each([
    [
      'a row that had a value',
      'parameters[0].label',
      { description: 'd', parameters: [{ label: 2, value: 'old' }] },
      { description: 'd', parameters: [{ label: 6, value: 'old' }] },
    ],
    [
      'an empty row',
      'parameters[0].label',
      { description: 'd', parameters: [{}] },
      { description: 'd', parameters: [{ label: 6 }] },
    ],
    [
      'a dotted name',
      'staking.interestType',
      { collection: 'KLV' },
      { collection: 'KLV', staking: { interestType: 6 } },
    ],
  ])(
    'holds the pick of %s under its nested name only',
    async (_label, name, defaultValues, expected) => {
      await pick(name, defaultValues, { label: 'Six', value: 6 });

      const details = JSON.parse(writtenDetails());
      expect(details).toStrictEqual(expected);
      expect(Object.keys(details)).not.toContain(name);
      expect(methods.getValues(name)).toBe(6);
    },
  );

  it.each([
    [
      'over an earlier pick',
      { collection: 'KLV', triggerType: 0 },
      1,
      '{"collection":"KLV","triggerType":1}',
    ],
    [
      'as a first pick',
      { collection: 'KLV' },
      1,
      '{"collection":"KLV","triggerType":1}',
    ],
    [
      'when the pick is empty',
      { collection: 'KLV' },
      '',
      '{"collection":"KLV","triggerType":""}',
    ],
  ])(
    'holds a flat name as before %s',
    async (_label, defaultValues, value, expected) => {
      const option = { label: 'Picked', value };

      await pick('triggerType', defaultValues, option);

      expect(writtenDetails()).toBe(expected);
      expect(mockWrites[0]).toStrictEqual({
        contract: 'ProposalContract',
        tab: 'x',
        contractDetails: expected,
      });
      expect(methods.getValues('triggerType')).toBe(value);
      expect(customOnChange).toHaveBeenCalledTimes(1);
      expect(customOnChange).toHaveBeenCalledWith(option);
    },
  );
});
