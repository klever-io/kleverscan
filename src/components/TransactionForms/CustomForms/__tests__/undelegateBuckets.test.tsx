import theme from '@/styles/theme';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import Undelegate from '../Undelegate';

type Option = { label: string; value: unknown };

const WALLET =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';
const OTHER = 'klv1othervalidator';

const mockWallet = { assets: [] as unknown[] };
const mockSubmit = jest.fn();

jest.mock('@/contexts/contract', () => ({
  useContract: () => ({
    getAssets: async () => mockWallet.assets,
    senderAccount: '',
  }),
}));
jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({ walletAddress: mockWalletAddress() }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));
jest.mock('@/utils/parseValues', () => ({
  parseAddress: (address: string) => address,
}));
jest.mock('next/dynamic', () => (loader: any) => {
  const R = jest.requireActual('react');
  let Loaded: any = null;
  let pending: any = null;
  return function MockDynamic(props: any) {
    const [, force] = R.useState(0);
    R.useEffect(() => {
      if (Loaded) return;
      pending =
        pending ||
        loader().then((m: any) => {
          Loaded = m.default || m;
        });
      let live = true;
      pending.then(() => live && force((n: number) => n + 1));
      return () => {
        live = false;
      };
    }, []);
    return Loaded ? R.createElement(Loaded, props) : null;
  };
});
// The real dropdown rule, with a stand-in for the box: the option on show
// and the options on offer.
jest.mock('@/components/Select', () => ({
  __esModule: true,
  default: (props: any) => {
    const { createElement } = jest.requireActual('react');
    return createElement(
      'span',
      {
        'data-shown': props.value ? String(props.value.value) : '',
        'data-options': (props.options || [])
          .map((option: Option) => String(option.value))
          .join(','),
      },
      null,
    );
  },
}));

function mockWalletAddress() {
  return WALLET;
}

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The Buckets tab opens the form with the bucket of the row as its value.
const Harness = ({ bucketId }: { bucketId: string }) => {
  const methods = useForm({ mode: 'all', defaultValues: { bucketId } });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <Undelegate formKey={0} handleFormSubmit={mockSubmit} />
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  mockSubmit.mockClear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
      await Promise.resolve();
    });
  }
};

const open = async (buckets: unknown[], bucketId: string) => {
  mockWallet.assets = [{ assetId: 'KLV', buckets }];
  await act(async () => {
    root.render(<Harness bucketId={bucketId} />);
  });
  await settle();
};

const submit = async () => {
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
};

// The label has a dropdown of its own ("Custom value?"): the box comes last.
const box = () => Array.from(host.querySelectorAll('[data-options]')).pop();
const offered = () => box()?.getAttribute('data-options');
const onShow = () => box()?.getAttribute('data-shown');

const SELF = { id: 'bucketself', delegation: WALLET };
const AWAY = { id: 'bucketaway', delegation: OTHER };
const FREE = { id: 'bucketfree' };

describe('Undelegate: the bucket the Buckets tab opens the form with', () => {
  it('is shown and sent when it is delegated to the wallet itself', async () => {
    await open([SELF, AWAY, FREE], SELF.id);

    expect(offered()).toBe('bucketself,bucketaway');
    expect(onShow()).toBe(SELF.id);
    await submit();
    expect(mockSubmit).toHaveBeenCalledWith({ bucketId: SELF.id });
  });

  it('is sent from a wallet that has only buckets on its own validator', async () => {
    await open([SELF], SELF.id);

    expect(offered()).toBe('bucketself');
    expect(onShow()).toBe(SELF.id);
    await submit();
    expect(mockSubmit).toHaveBeenCalledWith({ bucketId: SELF.id });
  });

  it('is sent when it is delegated to another validator, as before', async () => {
    await open([SELF, AWAY, FREE], AWAY.id);

    expect(onShow()).toBe(AWAY.id);
    await submit();
    expect(mockSubmit).toHaveBeenCalledWith({ bucketId: AWAY.id });
  });

  it('is refused when it has no delegation: that bucket is not offered', async () => {
    await open([SELF, AWAY, FREE], FREE.id);

    expect(offered()).toBe('bucketself,bucketaway');
    expect(onShow()).toBe('');
    await submit();
    expect(host.textContent).toContain('This field is required');
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});
