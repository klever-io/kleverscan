import SubmitButton from '@/components/Form/SubmitButton';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const multi = {
  isMultiContract: false,
  kdaFeePoolIsFetching: false,
  processFeesMsgs: () => ({
    totalFeesMsg: '1 KLV',
    totalKappFeesMsg: '1',
    totalBandwidthFeesMsg: '0',
  }),
};

jest.mock('@/contexts/contract', () => ({
  useContract: () => ({ txLoading: false, submitForms: jest.fn() }),
}));

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => multi,
}));

jest.mock('@/contexts/extension', () => ({
  useExtension: () => ({
    extensionInstalled: true,
    connectExtension: jest.fn(),
    walletAddress: 'klv1connected',
    extensionLoading: false,
  }),
}));

jest.mock('@/components/Tooltip', () => () => null);

jest.mock('@/styles/common', () => ({
  FlexSpan: (props: { children?: unknown }) => props.children,
}));

jest.mock('../../styles', () => {
  const React = require('react');
  const pass = (props: { children?: unknown }) =>
    React.createElement('div', null, props.children);
  return {
    SubmitContainer: pass,
    FeeContainer: pass,
    HiddenSubmitButton: () =>
      React.createElement('i', { 'data-testid': 'hidden-submit' }),
    ButtonContainer: ({
      submit: _submit,
      ...props
    }: {
      submit?: boolean;
      children?: unknown;
    }) => React.createElement('button', props),
  };
});

describe('SubmitButton hidden prop', () => {
  let container: HTMLDivElement;
  let root: Root;

  const renderButton = (hidden?: boolean) => {
    act(() => {
      root.render(<SubmitButton hidden={hidden} />);
    });
  };

  beforeEach(() => {
    multi.isMultiContract = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('renders only the hidden submit in single mode when hidden', () => {
    renderButton(true);
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('[data-testid="hidden-submit"]')).not.toBe(
      null,
    );
    expect(container.textContent).not.toContain('Estimated Fees');
  });

  it('keeps the visible button and fee line when not hidden', () => {
    renderButton();
    expect(container.querySelector('button')?.textContent).toBe(
      'Create Transaction',
    );
    expect(container.querySelector('[data-testid="hidden-submit"]')).toBeNull();
    expect(container.textContent).toContain('Estimated Fees');
  });
});
