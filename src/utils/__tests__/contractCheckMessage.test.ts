/**
 * @jest-environment node
 */
import {
  checkMessage,
  checkSignatureWindow,
  sha256Hex,
} from '../contractCheckMessage';

describe('checkMessage', () => {
  const base = {
    contractAddress: 'klv1contract',
    paymentTxHash: 'abc123',
    fileSha256Hex: 'f00d',
    kscVersion: '0.45.0',
  };

  it('matches the backend reference string with every version set', () => {
    expect(
      checkMessage(
        { ...base, rustVersion: '1.80.0', wasmOptVersion: '119' },
        1700000000000,
      ),
    ).toBe(
      'Submit check for contract klv1contract payment abc123 file f00d ksc 0.45.0 rust 1.80.0 wasmopt 119 at 1700000000000',
    );
  });

  it('matches the backend reference string with only ksc_version set', () => {
    expect(
      checkMessage(
        { ...base, rustVersion: '', wasmOptVersion: '' },
        1700000000000,
      ),
    ).toBe(
      'Submit check for contract klv1contract payment abc123 file f00d ksc 0.45.0 rust  wasmopt  at 1700000000000',
    );
  });
});

describe('checkSignatureWindow', () => {
  it('rounds down to the 2 minute window', () => {
    expect(checkSignatureWindow(1700000000000 + 119_999)).toBe(1700000040000);
    expect(checkSignatureWindow(1700000040000)).toBe(1700000040000);
  });
});

describe('sha256Hex', () => {
  it('matches the backend reference digest for "fake zip"', async () => {
    await expect(sha256Hex(new Blob(['fake zip']))).resolves.toBe(
      '9a53aa7be7f38b1807449c3607863ece9be4ff9305b68875684185185cb07a4b',
    );
  });
});
