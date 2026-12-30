import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Sell from '../Sell';

const NFT = {
  label: 'NFT-AAAA',
  value: 'NFT-AAAA',
  isNFT: true,
  royalties: { marketFixed: 2000000 },
};

let mockQueue: { elementId: number; collection?: unknown }[] = [];
const mockSetRoyalties = jest.fn();

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({
    isMultiContract: false,
    queue: mockQueue,
    selectedId: 1,
    setSelectedRoyaltiesFees: mockSetRoyalties,
  }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/formatFunctions', () => ({
  toLocaleFixed: (value: number) => String(value),
}));
jest.mock('../../KDASelect', () => ({ KDASelect: () => null }));
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: () => null,
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Harness = ({ formKey }: { formKey: number }) => {
  const methods = useForm({ mode: 'all' });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Sell formKey={formKey} handleFormSubmit={jest.fn()} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSetRoyalties.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = async (formKey: number) => {
  await act(async () => {
    root.render(<Harness formKey={formKey} />);
  });
};

describe('Sell: the queue item of the form', () => {
  // After a removal the item with id 1 is the first one in the queue.
  it('reads the asset of the queue item with its own id', async () => {
    mockQueue = [{ elementId: 1, collection: NFT }];

    await mount(1);

    expect(host.textContent).toContain('Royalties: 2 KLV');
    expect(mockSetRoyalties).toHaveBeenCalledWith(2);
  });

  it('does not read the item that sits at the position of its id', async () => {
    mockQueue = [{ elementId: 1 }, { elementId: 0, collection: NFT }];

    await mount(1);

    expect(host.textContent).not.toContain('Royalties');
    expect(mockSetRoyalties).not.toHaveBeenCalled();
  });

  it('renders without an asset when its queue item is gone', async () => {
    mockQueue = [{ elementId: 0, collection: NFT }];

    await mount(1);

    expect(host.querySelector('[name="marketplaceId"]')).not.toBeNull();
    expect(host.textContent).not.toContain('Royalties');
  });
});
