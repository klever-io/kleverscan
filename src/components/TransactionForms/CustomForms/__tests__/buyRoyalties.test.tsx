import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import Buy from '../Buy';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

interface IItem {
  elementId: number;
  royaltiesFeeAmount?: number;
}

const mockMulti = {
  queue: [] as IItem[],
  selectedId: 0,
  setSelectedRoyaltiesFees: jest.fn(),
};
const mockGetAsset = jest.fn();

jest.mock('@/contexts/contract', () => ({ useContract: () => ({}) }));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => mockMulti,
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
}));
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Mainnet' }));
jest.mock('@/services/requests/asset', () => ({
  getAsset: (id: string) => mockGetAsset(id),
}));
jest.mock('../../FormInput', () => ({ __esModule: true, default: () => null }));
jest.mock('../../styles', () => {
  const mockReact = jest.requireActual('react');
  const plain = ({ children }: { children?: unknown }) =>
    mockReact.createElement('div', null, children);
  return { FormBody: plain, FormSection: plain, RoyaltiesContainer: plain };
});

const found = (itoFixed?: number) => ({
  data: { asset: { royalties: itoFixed ? { itoFixed } : {} } },
});
const NOT_FOUND = { error: 'asset not found', data: null };

// 2 KLV per ITO buy.
const FIXED = 'ITO-AAAA';
const PLAIN = 'ITO-CCCC';
const ASSETS: Record<string, unknown> = {
  [FIXED]: found(2000000),
  [PLAIN]: found(),
};

let live: UseFormReturn<Record<string, unknown>>;

const Harness = ({ formKey }: { formKey: number }) => {
  const methods = useForm<Record<string, unknown>>({ mode: 'all' });
  live = methods;
  return (
    <FormProvider {...methods}>
      <Buy formKey={formKey} handleFormSubmit={jest.fn()} />
    </FormProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
    });
  }
};

// Renders the form of one queue item, again after the queue changed.
const show = async (formKey = 0) => {
  await act(async () => root.render(<Harness formKey={formKey} />));
  await settle();
};

const typeId = async (id: string, formKey = 0) => {
  await act(async () => live.setValue('id', id));
  await show(formKey);
};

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
  mockGetAsset
    .mockReset()
    .mockImplementation(async (id: string) => ASSETS[id] ?? NOT_FOUND);
  host = document.createElement('div');
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
});

describe('the royalty a Buy form writes to the queue', () => {
  it('writes the fixed ITO fee of its asset', async () => {
    await show();
    await typeId(FIXED);

    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(2);
    expect(host.textContent).toContain('Royalties: 2 KLV');
  });

  it('writes 0 once its asset has no fixed ITO fee', async () => {
    await show();
    await typeId(FIXED);
    await typeId(PLAIN);

    expect(mockGetAsset).toHaveBeenLastCalledWith(PLAIN);
    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(0);
    expect(host.textContent).not.toContain('Royalties');
  });

  it('does not write again while the fee stays the same', async () => {
    await show();
    const writes = mockMulti.setSelectedRoyaltiesFees.mock.calls.length;
    await typeId('abc');
    await typeId('abcd');
    await typeId(PLAIN);

    expect(mockGetAsset).toHaveBeenLastCalledWith(PLAIN);
    expect(mockMulti.setSelectedRoyaltiesFees).toHaveBeenCalledTimes(writes);
    expect(writes).toBeLessThanOrEqual(1);
  });

  it('writes nothing while another queue item is the selected one', async () => {
    mockMulti.queue = [{ elementId: 0 }, { elementId: 1 }];
    mockMulti.selectedId = 1;
    await show(0);
    await typeId(FIXED);

    expect(host.textContent).toContain('Royalties: 2 KLV');
    expect(mockMulti.setSelectedRoyaltiesFees).not.toHaveBeenCalled();
    expect(mockMulti.queue[1].royaltiesFeeAmount).toBeUndefined();
  });

  it('writes its fee once it becomes the selected item', async () => {
    mockMulti.queue = [{ elementId: 0 }, { elementId: 1 }];
    mockMulti.selectedId = 1;
    await show(0);
    await typeId(FIXED);
    mockMulti.selectedId = 0;
    await show(0);

    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(2);
    expect(mockMulti.queue[1].royaltiesFeeAmount).toBeUndefined();
  });

  it('does not write again when it is selected with its fee already in the queue', async () => {
    mockMulti.queue = [{ elementId: 0 }, { elementId: 1 }];
    await show(0);
    await typeId(FIXED);
    const writes = mockMulti.setSelectedRoyaltiesFees.mock.calls.length;
    mockMulti.selectedId = 1;
    await show(0);
    mockMulti.selectedId = 0;
    await show(0);

    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(2);
    expect(mockMulti.setSelectedRoyaltiesFees).toHaveBeenCalledTimes(writes);
  });

  it.each([
    ['answers with an error', async () => NOT_FOUND],
    ['answers without an asset', async () => ({ data: null })],
    ['is rejected', () => Promise.reject(new Error('offline'))],
  ])(
    'drops the fee of the previous asset when the lookup %s',
    async (_label, lookup) => {
      await show();
      await typeId(FIXED);
      mockGetAsset.mockImplementation(lookup);
      await typeId('ITO-BBBB');

      expect(mockGetAsset).toHaveBeenLastCalledWith('ITO-BBBB');
      expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(0);
      expect(host.textContent).not.toContain('Royalties');
    },
  );

  it('drops the fee of the previous asset for an id that is not an asset', async () => {
    await show();
    await typeId(FIXED);
    await typeId('order1');

    expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(0);
    expect(host.textContent).not.toContain('Royalties');
  });

  describe('with a lookup that answers late', () => {
    const answers: Record<string, (response: unknown) => void> = {};
    const answer = async (id: string, response: unknown) => {
      await act(async () => answers[id](response));
      await settle();
    };

    beforeEach(() => {
      mockGetAsset.mockImplementation(
        (id: string) =>
          new Promise(resolve => {
            answers[id] = resolve;
          }),
      );
    });

    it('ignores the answer for an id that a later asset id replaced', async () => {
      await show();
      await typeId('ITO-SLOW');
      await typeId(FIXED);
      await answer(FIXED, found(2000000));
      await answer('ITO-SLOW', found(7000000));

      expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(2);
      expect(host.textContent).toContain('Royalties: 2 KLV');
    });

    it('ignores the answer for an id that a non-asset id replaced', async () => {
      await show();
      await typeId('ITO-SLOW');
      await typeId('order1');
      await answer('ITO-SLOW', found(7000000));

      expect(mockMulti.queue[0].royaltiesFeeAmount).toBe(0);
      expect(host.textContent).not.toContain('Royalties');
    });
  });
});
