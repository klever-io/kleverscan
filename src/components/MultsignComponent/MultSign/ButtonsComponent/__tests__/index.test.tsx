import { fireEvent, render, screen } from '@testing-library/react';
import React, { act } from 'react';
import { ThemeProvider } from 'styled-components';
import theme from '@/styles/theme';
import type { IMultisignData } from '../..';
import { ButtonsComponent } from '..';
import api from '@/services/api';
import { toast } from 'react-toastify';
import {
  MULTISIGN_ALREADY_SIGNED_ERROR,
  MULTISIGN_PENDING_JSON_MESSAGE,
  MULTISIGN_PENDING_MESSAGE,
  MULTISIGN_STALE_NONCE_PENDING_ERROR,
  MULTISIGN_UNSIGNED_ERROR,
} from '@/utils/multisign';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// RTL 12 renders through the legacy `react-dom` entry, which React 19 removed.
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

// The shared multisign styles import InputGlobal, whose dependency chain
// reaches an ESM-only package Jest does not transform. ButtonsComponent only
// uses its styled wrappers, so a plain element stands in.
jest.mock('@/components/InputGlobal', () => 'input');

jest.mock('@klever/connect', () => ({
  Transaction: { fromTransaction: jest.fn() },
}));

const mockExtension: {
  wallet: { signTransaction: jest.Mock } | null;
  walletAddress: string;
} = { wallet: null, walletAddress: 'klv1owner' };

jest.mock('@/contexts/extension', () => ({
  useExtension: () => mockExtension,
}));

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

const mockSetMultisignExport = jest.fn();

jest.mock('@/contexts/contract', () => ({
  useContract: () => ({ setMultisignExport: mockSetMultisignExport }),
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));

const tx = (hash: string, fromJSON?: boolean): IMultisignData =>
  ({
    hash,
    address: 'klv1owner',
    signers: [],
    Threshold: 1,
    raw: { hash, RawData: {} },
    decodedTx: {},
    ...(fromJSON ? { fromJSON: true } : {}),
  }) as unknown as IMultisignData;

const renderButtons = (
  multiSignData: IMultisignData,
  multiSignDataRef: IMultisignData[],
) => {
  const setSelectedHash = jest.fn();
  const refetchMultisignData = jest.fn();
  render(
    <ThemeProvider theme={theme}>
      <ButtonsComponent
        setSignBcastTransaction={jest.fn()}
        multiSignData={multiSignData}
        multiSignDataRef={multiSignDataRef}
        setTxHash={jest.fn()}
        draggingOverlayCount={0}
        setDragginOverlayCount={jest.fn()}
        setSelectedHash={setSelectedHash}
        refetchMultisignData={refetchMultisignData}
      />
    </ThemeProvider>,
  );
  return { setSelectedHash, refetchMultisignData };
};

describe('ButtonsComponent "Remove JSON file"', () => {
  it('removes the selected imported transaction, not the last entry', () => {
    const imported = tx('json-1', true);
    const list = [tx('api-1'), imported, tx('api-2')];
    const { setSelectedHash } = renderButtons(imported, list);

    fireEvent.click(screen.getByText('Remove JSON file'));

    expect(list.map(e => e.hash)).toEqual(['api-1', 'api-2']);
    expect(setSelectedHash).toHaveBeenCalledWith('');
  });

  it('is not offered for a transaction that came from the API', () => {
    const list = [tx('api-1'), tx('json-1', true)];
    renderButtons(list[0], list);

    expect(screen.queryByText('Remove JSON file')).not.toBeInTheDocument();
    expect(screen.getByText('Download JSON file')).toBeInTheDocument();
  });
});

describe('ButtonsComponent co-signing a pending transaction', () => {
  const mockedPost = api.post as jest.Mock;
  const toastError = toast.error as jest.Mock;
  const toastSuccess = toast.success as jest.Mock;

  const signingWallet = (Signature: string[]) => ({
    signTransaction: jest.fn().mockResolvedValue({
      toJSON: () => ({ RawData: {}, Signature }),
    }),
  });

  const withSignatures = (record: IMultisignData, Signature: string[]) =>
    ({
      ...record,
      raw: { ...record.raw, Signature },
    }) as IMultisignData;

  const clickSign = () =>
    act(async () => {
      fireEvent.click(screen.getByText('Sign Transaction'));
    });

  const cosign = async (pending: IMultisignData) => {
    const utils = renderButtons(pending, [pending]);
    await clickSign();
    return utils;
  };

  beforeEach(() => {
    mockedPost.mockReset();
    toastError.mockReset();
    toastSuccess.mockReset();
    mockExtension.wallet = signingWallet(['c2ln']);
  });

  afterAll(() => {
    mockExtension.wallet = null;
  });

  it('posts the signature and refetches the list', async () => {
    mockedPost.mockResolvedValue({ data: {}, error: '' });

    const { refetchMultisignData } = await cosign(tx('pending-1'));

    expect(mockedPost).toHaveBeenCalledWith(
      expect.objectContaining({
        route: 'transaction',
        body: expect.objectContaining({
          hash: 'pending-1',
          raw: { RawData: {}, Signature: ['c2ln'] },
        }),
      }),
    );
    expect(refetchMultisignData).toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith(
      'Transaction signed successfully',
    );
  });

  it("shows the service's message when the post is refused", async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'permission id not found on sender account',
    });

    const { refetchMultisignData } = await cosign(tx('pending-1'));

    expect(toastError).toHaveBeenCalledWith(
      'Permission id not found on sender account',
    );
    expect(refetchMultisignData).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('explains a stale nonce and that the pending transaction can be deleted', async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'transaction nonce is lower than account nonce',
    });

    await cosign(tx('pending-1'));

    expect(toastError).toHaveBeenCalledWith(
      MULTISIGN_STALE_NONCE_PENDING_ERROR,
    );
  });

  it('does not post when the wallet returns no signature', async () => {
    mockExtension.wallet = signingWallet([]);

    await cosign(tx('pending-1'));

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(MULTISIGN_UNSIGNED_ERROR);
  });

  it("appends the co-signer's signature to the proposer's", async () => {
    mockedPost.mockResolvedValue({ data: {}, error: '' });
    const pending = withSignatures(tx('pending-1'), ['cHJvcG9zZXI=']);

    await cosign(pending);

    expect(mockedPost.mock.calls[0][0].body.raw.Signature).toEqual([
      'cHJvcG9zZXI=',
      'c2ln',
    ]);
    expect(
      (pending.raw as unknown as { Signature: string[] }).Signature,
    ).toEqual(['cHJvcG9zZXI=']);
  });

  it('does not post or change the record when the wallet returns no signature for a signed record', async () => {
    mockExtension.wallet = signingWallet([]);
    const pending = withSignatures(tx('pending-1'), ['cHJvcG9zZXI=']);

    await cosign(pending);
    await clickSign();

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledTimes(2);
    expect(toastError).toHaveBeenCalledWith(MULTISIGN_UNSIGNED_ERROR);
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(
      (pending.raw as unknown as { Signature: string[] }).Signature,
    ).toEqual(['cHJvcG9zZXI=']);
  });

  it('posts the stored signatures when the wallet has already signed the record, without adding a duplicate', async () => {
    mockedPost.mockResolvedValue({ data: {}, error: '' });
    mockExtension.wallet = signingWallet(['c2ln']);
    const pending = withSignatures(tx('pending-1'), ['cHJvcG9zZXI=', 'c2ln']);

    const { refetchMultisignData } = await cosign(pending);

    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(mockedPost.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        route: 'transaction',
        tries: 1,
        body: {
          hash: 'pending-1',
          address: 'klv1owner',
          raw: {
            hash: 'pending-1',
            RawData: {},
            Signature: ['cHJvcG9zZXI=', 'c2ln'],
          },
        },
      }),
    );
    expect(toastError).not.toHaveBeenCalled();
    expect(refetchMultisignData).toHaveBeenCalled();
    expect(
      (pending.raw as unknown as { Signature: string[] }).Signature,
    ).toEqual(['cHJvcG9zZXI=', 'c2ln']);
  });

  it("shows the service's answer when a resend of an already signed record changes nothing", async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'address has already signed this transaction',
    });
    mockExtension.wallet = signingWallet(['cHJvcG9zZXI=']);
    const pending = withSignatures(tx('pending-1'), ['cHJvcG9zZXI=']);

    await cosign(pending);

    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith(
      'Address has already signed this transaction',
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('asks the api for a single try when posting a new co-signature', async () => {
    mockedPost.mockResolvedValue({ data: {}, error: '' });

    await cosign(tx('pending-1'));

    expect(mockedPost).toHaveBeenCalledWith(
      expect.objectContaining({ route: 'transaction', tries: 1 }),
    );
  });

  it('tells a wallet that already signed an imported JSON transaction without decoding or posting it', async () => {
    mockExtension.wallet = signingWallet(['cHJvcG9zZXI=']);
    const imported = withSignatures(tx('json-1', true), ['cHJvcG9zZXI=']);

    await cosign(imported);

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(MULTISIGN_ALREADY_SIGNED_ERROR);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("adds the co-signer's signature to an imported JSON transaction without posting it", async () => {
    mockedPost.mockResolvedValue({ data: { tx: { hash: 'json-1' } } });
    const imported = withSignatures(tx('json-1', true), ['cHJvcG9zZXI=']);
    const list = [imported];
    renderButtons(imported, list);

    await clickSign();

    expect(mockedPost).toHaveBeenCalledTimes(1);
    expect(mockedPost).toHaveBeenCalledWith(
      expect.objectContaining({ route: 'transaction/decode' }),
    );
    expect(
      (list[0].raw as unknown as { Signature: string[] }).Signature,
    ).toEqual(['cHJvcG9zZXI=', 'c2ln']);
    expect(list[0].decodedTx).toEqual({ hash: 'json-1' });
    expect(toastSuccess).toHaveBeenCalledWith(
      'Transaction signed successfully',
    );
  });

  it('does not report an imported JSON transaction as signed when the wallet adds no signature', async () => {
    mockExtension.wallet = signingWallet([]);
    const imported = withSignatures(tx('json-1', true), ['cHJvcG9zZXI=']);

    await cosign(imported);

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(MULTISIGN_UNSIGNED_ERROR);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  const rejectingWallet = (message: string) => ({
    signTransaction: jest.fn().mockRejectedValue(new Error(message)),
  });

  it('reports success and refetches when the wallet handed the signature to Multisign itself', async () => {
    mockExtension.wallet = rejectingWallet(
      'Failed to sign transaction: MULTISIG_PENDING',
    );

    const { refetchMultisignData } = await cosign(tx('pending-1'));

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledWith(MULTISIGN_PENDING_MESSAGE);
    expect(toastError).not.toHaveBeenCalled();
    expect(refetchMultisignData).toHaveBeenCalledTimes(1);
  });

  it('keeps an imported JSON transaction unchanged when the wallet handed it to Multisign', async () => {
    mockExtension.wallet = rejectingWallet(
      'Failed to sign transaction: MULTISIG_PENDING',
    );
    const imported = withSignatures(tx('json-1', true), ['cHJvcG9zZXI=']);

    const { refetchMultisignData } = await cosign(imported);

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith(MULTISIGN_PENDING_JSON_MESSAGE);
    expect(toastError).not.toHaveBeenCalled();
    expect(refetchMultisignData).not.toHaveBeenCalled();
    expect(
      (imported.raw as unknown as { Signature: string[] }).Signature,
    ).toEqual(['cHJvcG9zZXI=']);
  });

  it('reports success when the service already holds the new signature the wallet returned', async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'address has already signed this transaction',
    });
    mockExtension.wallet = signingWallet(['cHJvcG9zZXI=', 'c2ln']);
    const pending = withSignatures(tx('pending-1'), ['cHJvcG9zZXI=']);

    const { refetchMultisignData } = await cosign(pending);

    expect(toastSuccess).toHaveBeenCalledWith(
      'Transaction signed successfully',
    );
    expect(toastError).not.toHaveBeenCalled();
    expect(refetchMultisignData).toHaveBeenCalledTimes(1);
  });

  it('shows an error when the user rejects in the wallet', async () => {
    mockExtension.wallet = rejectingWallet(
      'Failed to sign transaction: Unknown error',
    );

    const { refetchMultisignData } = await cosign(tx('pending-1'));

    expect(toastError).toHaveBeenCalledWith(
      'Something went wrong, please try again',
    );
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(refetchMultisignData).not.toHaveBeenCalled();
  });

  it('explains a stale nonce refused on broadcast', async () => {
    mockedPost.mockResolvedValue({
      data: null,
      error: 'transaction nonce is lower than account nonce',
    });
    const ready = {
      ...tx('pending-1'),
      signers: [{ address: 'klv1owner', weight: 1, signed: true }],
    } as IMultisignData;
    renderButtons(ready, [ready]);

    await act(async () => {
      fireEvent.click(screen.getByText('Broadcast Transaction'));
    });

    expect(mockedPost).toHaveBeenCalledWith(
      expect.objectContaining({ route: 'broadcast/pending-1' }),
    );
    expect(toastError).toHaveBeenCalledWith(
      MULTISIGN_STALE_NONCE_PENDING_ERROR,
    );
  });
});

describe('ButtonsComponent "Download JSON file"', () => {
  beforeEach(() => {
    mockSetMultisignExport.mockReset();
    (toast.success as jest.Mock).mockReset();
  });

  it('opens the JSON modal with the whole record instead of downloading', () => {
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click');
    const record = {
      ...tx('json-1', true),
      raw: { hash: 'json-1', RawData: { Nonce: 9 }, Signature: ['a', 'b'] },
    } as unknown as IMultisignData;
    renderButtons(record, [record]);

    fireEvent.click(screen.getByText('Download JSON file'));

    expect(mockSetMultisignExport).toHaveBeenCalledTimes(1);
    const file = mockSetMultisignExport.mock.calls[0][0];
    expect(file.fileName).toBe('klv1owner - Nonce: 9.json');
    expect(file.signatures).toBe(2);
    expect(JSON.parse(file.text)).toEqual(record.raw);
    expect(click).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it('counts no signatures and names an unknown nonce for a bare record', () => {
    const record = tx('api-1');
    renderButtons(record, [record]);

    fireEvent.click(screen.getByText('Download JSON file'));

    const file = mockSetMultisignExport.mock.calls[0][0];
    expect(file.fileName).toBe('klv1owner - Nonce: unknown.json');
    expect(file.signatures).toBe(0);
  });
});

describe('ButtonsComponent paste JSON import', () => {
  const mockedPost = api.post as jest.Mock;
  const signedJSON = JSON.stringify({
    RawData: { Sender: 'c2VuZGVy', Contract: [{ Type: 0 }] },
    Signature: ['c2ln'],
  });

  beforeEach(() => {
    mockedPost.mockReset();
    (toast.success as jest.Mock).mockReset();
    (toast.error as jest.Mock).mockReset();
  });

  const paste = (value: string) =>
    fireEvent.change(screen.getByLabelText('Paste signed JSON'), {
      target: { value },
    });

  const submit = async () => {
    await act(async () => {
      fireEvent.click(screen.getByText('Import pasted JSON'));
    });
  };

  it('keeps the import disabled until something other than spaces is pasted', () => {
    renderButtons(tx(''), []);
    const button = screen.getByText('Import pasted JSON') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
    paste('   ');
    expect(button.disabled).toBe(true);
    paste(signedJSON);
    expect(button.disabled).toBe(false);
  });

  it('decodes pasted JSON like an imported file and clears the field', async () => {
    mockedPost.mockResolvedValue({
      data: { tx: { hash: 'pasted-1', sender: 'klv1sender' } },
      error: '',
    });
    const list: IMultisignData[] = [];
    const { setSelectedHash } = renderButtons(tx(''), list);

    paste(signedJSON);
    await submit();

    expect(mockedPost).toHaveBeenCalledWith(
      expect.objectContaining({
        route: 'transaction/decode',
        body: JSON.parse(signedJSON),
      }),
    );
    expect(setSelectedHash).toHaveBeenCalledWith('pasted-1');
    expect(list.map(e => [e.hash, e.fromJSON])).toEqual([['pasted-1', true]]);
    expect(
      (screen.getByLabelText('Paste signed JSON') as HTMLTextAreaElement).value,
    ).toBe('');
  });

  it('refuses JSON that is not a multisign transaction without calling the api', async () => {
    renderButtons(tx(''), []);

    paste('{"RawData":{}}');
    await submit();

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'The JSON data is malformed or incorrect',
    );
    expect(
      (screen.getByLabelText('Paste signed JSON') as HTMLTextAreaElement).value,
    ).toBe('{"RawData":{}}');
  });

  it('shows one toast for pasted text that is not JSON', async () => {
    renderButtons(tx(''), []);

    paste('not json');
    await submit();

    expect(mockedPost).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      'The JSON data is malformed or incorrect',
    );
  });

  it('says so and keeps the pasted JSON when the node refuses to decode it', async () => {
    mockedPost.mockResolvedValue({ data: null, error: 'cannot decode' });
    const list: IMultisignData[] = [];
    const { setSelectedHash } = renderButtons(tx(''), list);

    paste(signedJSON);
    await submit();

    expect(toast.error).toHaveBeenCalledWith(
      'Error while decoding, please try again.',
      expect.anything(),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(setSelectedHash).not.toHaveBeenCalled();
    expect(list).toEqual([]);
    expect(
      (screen.getByLabelText('Paste signed JSON') as HTMLTextAreaElement).value,
    ).toBe(signedJSON);
  });

  it('keeps the pasted JSON when decoding fails', async () => {
    mockedPost.mockRejectedValue(new Error('network'));
    const list: IMultisignData[] = [];
    renderButtons(tx(''), list);

    paste(signedJSON);
    await submit();

    expect(toast.error).toHaveBeenCalledWith(
      'Error while decoding, please try again.',
      expect.anything(),
    );
    expect(list).toEqual([]);
    expect(
      (screen.getByLabelText('Paste signed JSON') as HTMLTextAreaElement).value,
    ).toBe(signedJSON);
  });
});
