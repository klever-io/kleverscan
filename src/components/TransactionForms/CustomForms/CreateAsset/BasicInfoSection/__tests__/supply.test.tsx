import theme from '@/styles/theme';
import { screen } from '@testing-library/dom';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { BasicInfoSection } from '..';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: '' }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/imageValidate', () => ({
  validateImgUrl: jest.fn().mockResolvedValue([true, '']),
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const Harness = ({ kind }: { kind: 'nft' | 'fungible' }) => {
  const methods = useForm({ mode: 'onChange' });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form>
          <BasicInfoSection
            isNFT={kind === 'nft'}
            isFungible={kind === 'fungible'}
          />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const setup = (kind: 'nft' | 'fungible') => {
  act(() => {
    root.render(<Harness kind={kind} />);
  });
};

const field = (name: string) =>
  host.querySelector(`input[name="${name}"]`) as HTMLInputElement;

const type = async (name: string, value: string) => {
  await act(async () => {
    const input = field(name);
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('Create Asset supply fields', () => {
  it('rejects a decimal max supply for an NFT', async () => {
    setup('nft');
    await type('maxSupply', '10.5');
    expect(field('maxSupply').step).toBe('1');
    expect(screen.getByText('Only integer numbers allowed')).toBeTruthy();
  });

  it('accepts a whole max supply for an NFT', async () => {
    setup('nft');
    await type('maxSupply', '10');
    expect(screen.queryByText('Only integer numbers allowed')).toBeNull();
  });

  it('still accepts 10.5 for a fungible asset with precision 2', async () => {
    setup('fungible');
    await type('precision', '2');
    await type('maxSupply', '10.5');
    expect(field('maxSupply').step).toBe('0.01');
    expect(host.querySelector('[data-field-error]')).toBeNull();
  });
});

describe('Create Asset agreement row', () => {
  it('never shows the row while both supplies are unset', () => {
    let seen = false;
    const note = (records: MutationRecord[]) => {
      records.forEach(record =>
        record.addedNodes.forEach(node => {
          if (node.textContent?.includes('I agree that')) seen = true;
        }),
      );
    };
    const observer = new MutationObserver(note);
    observer.observe(host, { childList: true, subtree: true });
    setup('fungible');
    note(observer.takeRecords());
    observer.disconnect();
    expect(seen).toBe(false);
    expect(screen.queryByText(/I agree that/)).toBeNull();
  });

  it('appears once both supplies hold the same value', async () => {
    setup('fungible');
    await type('initialSupply', '5');
    await type('maxSupply', '5');
    expect(screen.getByText(/I agree that/)).toBeTruthy();
  });
});
