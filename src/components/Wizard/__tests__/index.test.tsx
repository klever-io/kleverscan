import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import theme from '@/styles/theme';
import Wizard from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockRefs = {
  isMultisig: { current: false },
  downloadJSON: { current: false },
  resetSendOptions: jest.fn(),
  resetFormsData: jest.fn(),
};

jest.mock('@/contexts/contract', () => ({ useContract: () => mockRefs }));
jest.mock('../createAsset', () => () => null);

const mount = () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(
      <ThemeProvider theme={theme}>
        <Wizard isOpen closeModal={jest.fn()} />
      </ThemeProvider>,
    );
  });
  act(() => root.unmount());
};

describe('Wizard', () => {
  it('turns off multisign mode left on by a contract form', () => {
    mockRefs.isMultisig.current = true;
    mockRefs.downloadJSON.current = true;

    mount();

    expect(mockRefs.isMultisig.current).toBe(false);
    expect(mockRefs.downloadJSON.current).toBe(false);
  });

  it('resets what an earlier form set in Advanced options when it opens, once', () => {
    mockRefs.resetSendOptions.mockClear();
    const root = createRoot(document.createElement('div'));
    const view = () => (
      <ThemeProvider theme={theme}>
        <Wizard isOpen closeModal={jest.fn()} />
      </ThemeProvider>
    );

    act(() => root.render(view()));
    expect(mockRefs.resetSendOptions).toHaveBeenCalledTimes(1);

    // A step of the wizard renders it again.
    act(() => root.render(view()));
    expect(mockRefs.resetSendOptions).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });

  it('drops what it collected to send when it is closed, not on a step', () => {
    mockRefs.resetFormsData.mockClear();
    const root = createRoot(document.createElement('div'));
    const view = () => (
      <ThemeProvider theme={theme}>
        <Wizard isOpen closeModal={jest.fn()} />
      </ThemeProvider>
    );

    act(() => root.render(view()));
    act(() => root.render(view()));
    expect(mockRefs.resetFormsData).not.toHaveBeenCalled();

    act(() => root.unmount());
    expect(mockRefs.resetFormsData).toHaveBeenCalledTimes(1);
  });

  it('leaves multisign mode off when it was off', () => {
    mockRefs.isMultisig.current = false;
    mockRefs.downloadJSON.current = false;

    mount();

    expect(mockRefs.isMultisig.current).toBe(false);
    expect(mockRefs.downloadJSON.current).toBe(false);
  });
});
