import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import Transfer from '../Transfer';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

interface IItem {
  elementId: number;
  collection?: unknown;
  royaltiesFeeAmount?: number;
}

const asset = (value: string, extra: Record<string, unknown>) => ({
  label: value,
  value,
  assetId: value,
  precision: 2,
  isNFT: false,
  ...extra,
});

// 10% of the amount: 1 on a transfer of 10.
const PERCENT = asset('PCT-AAAA', {
  royalties: { transferPercentage: [{ amount: 100000, percentage: 1000 }] },
});
// 2 KLV per transfer.
const FIXED = asset('NFT-BBBB', {
  isNFT: true,
  royalties: { transferFixed: 2000000 },
});
const PLAIN = asset('PLN-CCCC', { royalties: undefined });

const mockMulti = {
  queue: [] as IItem[],
  selectedId: 0,
  setSelectedRoyaltiesFees: jest.fn(),
};

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => mockMulti,
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('../../FormInput', () => ({ __esModule: true, default: () => null }));
jest.mock('../../styles', () => {
  const mockReact = jest.requireActual('react');
  const plain = ({ children }: { children?: unknown }) =>
    mockReact.createElement('div', null, children);
  return { FormBody: plain, FormSection: plain, RoyaltiesContainer: plain };
});
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
}));

const Harness = ({ formKey }: { formKey: number }) => {
  const methods = useForm({ mode: 'all', defaultValues: { amount: 10 } });
  return (
    <FormProvider {...methods}>
      <Transfer formKey={formKey} handleFormSubmit={jest.fn()} />
    </FormProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

// Renders the form of one queue item, again after the queue changed.
const show = (formKey = 0) =>
  act(() => root.render(<Harness formKey={formKey} />));

beforeEach(() => {
  mockMulti.queue = [{ elementId: 0 }];
  mockMulti.selectedId = 0;
  // As the provider: the amount goes to the selected queue item.
  mockMulti.setSelectedRoyaltiesFees.mockReset().mockImplementation(amount => {
    const selected = mockMulti.queue.find(
      item => item.elementId === mockMulti.selectedId,
    );
    if (selected) selected.royaltiesFeeAmount = amount;
  });
  host = document.createElement('div');
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
});

describe('the royalty a Transfer form writes to the queue', () => {
  it('writes the percentage royalty of its asset', () => {
    mockMulti.queue[0].collection = PERCENT;
    show();
    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(1);
  });

  it('writes the fixed royalty of an NFT', () => {
    mockMulti.queue[0].collection = FIXED;
    show();
    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(2);
  });

  it('writes 0 once its asset has no transfer royalties', () => {
    mockMulti.queue[0].collection = PERCENT;
    show();
    mockMulti.queue[0].collection = PLAIN;
    show();
    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(0);
  });

  it('does not write when there is no royalty to clear', () => {
    mockMulti.queue[0].collection = PLAIN;
    show();
    expect(mockMulti.setSelectedRoyaltiesFees).not.toHaveBeenCalled();
  });

  it('writes nothing while another queue item is the selected one', () => {
    mockMulti.queue = [{ elementId: 0, collection: PERCENT }, { elementId: 1 }];
    mockMulti.selectedId = 1;
    show(0);
    expect(mockMulti.setSelectedRoyaltiesFees).not.toHaveBeenCalled();
    expect(mockMulti.queue[1].royaltiesFeeAmount).toBeUndefined();
  });

  it('writes its royalty once it becomes the selected item', () => {
    mockMulti.queue = [{ elementId: 0, collection: PERCENT }, { elementId: 1 }];
    mockMulti.selectedId = 1;
    show(0);
    mockMulti.selectedId = 0;
    show(0);
    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(1);
    expect(mockMulti.queue[1].royaltiesFeeAmount).toBeUndefined();
  });

  it('finds its own asset by element id after the first queue item is removed', () => {
    mockMulti.queue = [{ elementId: 1, collection: PERCENT }];
    mockMulti.selectedId = 1;
    show(1);
    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(1);
    expect(host.textContent).toContain('Royalties: 1 PCT-AAAA');
  });
});
