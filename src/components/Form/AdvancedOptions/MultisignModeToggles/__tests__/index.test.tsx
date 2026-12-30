import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import theme from '@/styles/theme';
import api from '@/services/api';
import { submitMultisignTx } from '@/utils/multisign/submit';
import { MultisignModeToggles } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () => {
  const actual = jest.requireActual('react-dom');
  const client = jest.requireActual('react-dom/client');
  const ReactLib = jest.requireActual('react');
  const roots = new Map<
    Element,
    { render: (ui: React.ReactNode) => void; unmount: () => void }
  >();

  return {
    ...actual,
    render: (ui: React.ReactNode, container: Element) => {
      const root = roots.get(container) ?? client.createRoot(container);
      roots.set(container, root);
      ReactLib.act(() => {
        root.render(ui);
      });
      return root;
    },
    unmountComponentAtNode: (container: Element) => {
      const root = roots.get(container);
      if (!root) return false;
      ReactLib.act(() => {
        root.unmount();
      });
      roots.delete(container);
      return true;
    },
  };
});

jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn(tx => tx) },
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

const mockedPost = api.post as jest.Mock;

const DOWNLOAD = 'Download JSON instead of using the multisign service';
const SIGN = 'Sign the transaction now';

const renderToggles = (download = false, sign = false) => {
  const downloadJSON = { current: download };
  const signTxMultiSign = { current: sign };
  render(
    <ThemeProvider theme={theme}>
      <MultisignModeToggles
        downloadJSON={downloadJSON}
        signTxMultiSign={signTxMultiSign}
      />
    </ThemeProvider>,
  );
  return { downloadJSON, signTxMultiSign };
};

describe('MultisignModeToggles', () => {
  beforeEach(() => mockedPost.mockReset());

  it('hides the sign choice and signs when the transaction goes to the service', () => {
    const { signTxMultiSign } = renderToggles(false, false);

    expect(screen.queryByLabelText(SIGN)).not.toBeInTheDocument();
    expect(screen.getByLabelText(DOWNLOAD)).not.toBeChecked();
    expect(signTxMultiSign.current).toBe(true);
  });

  it('offers the sign choice, unsigned by default, once Download JSON is on', () => {
    const { downloadJSON, signTxMultiSign } = renderToggles();

    fireEvent.click(screen.getByLabelText(DOWNLOAD));

    expect(downloadJSON.current).toBe(true);
    expect(screen.getByLabelText(SIGN)).not.toBeChecked();
    expect(signTxMultiSign.current).toBe(false);

    fireEvent.click(screen.getByLabelText(SIGN));

    expect(screen.getByLabelText(SIGN)).toBeChecked();
    expect(signTxMultiSign.current).toBe(true);
  });

  it('keeps a download sign choice made before the toggles remount', () => {
    renderToggles(true, true);

    expect(screen.getByLabelText(SIGN)).toBeChecked();
  });

  it('download on, sign "No", download off, submit: the choice resets to sign and the post is signed', async () => {
    const { downloadJSON, signTxMultiSign } = renderToggles();

    fireEvent.click(screen.getByLabelText(DOWNLOAD));
    expect(screen.getByLabelText(SIGN)).not.toBeChecked();
    expect(signTxMultiSign.current).toBe(false);

    fireEvent.click(screen.getByLabelText(DOWNLOAD));

    expect(downloadJSON.current).toBe(false);
    expect(screen.queryByLabelText(SIGN)).not.toBeInTheDocument();
    expect(signTxMultiSign.current).toBe(true);

    const RawData = { Sender: 'c2VuZGVy', Nonce: 1 };
    const wallet = {
      signTransaction: jest.fn().mockResolvedValue({
        toJSON: () => ({ RawData, Signature: ['c2ln'] }),
      }),
    };
    mockedPost.mockResolvedValue({ data: {}, error: '' });

    const result = await submitMultisignTx({
      wallet,
      unsignedTx: { txHash: 'abc', result: { RawData } },
      address: 'klv1sender',
      downloadJSON: downloadJSON.current,
      signTx: signTxMultiSign.current,
    });

    expect(result.ok).toBe(true);
    expect(wallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(mockedPost.mock.calls[0][0].body.raw.Signature).toEqual(['c2ln']);
  });
});
