import {
  canBroadcastMultisign,
  hasSignatures,
  hasSignerSignature,
  isAlreadySignedError,
  isMultisigPendingError,
  mergeCosignature,
  MULTISIGN_GENERIC_ERROR,
  MULTISIGN_STALE_NONCE_ERROR,
  MULTISIGN_STALE_NONCE_PENDING_ERROR,
  multisignPostErrorMessage,
  normalizeMultisignTx,
  shouldSignMultisignTx,
  signedWeight,
} from '.';

describe('isMultisigPendingError', () => {
  it.each([
    new Error('MULTISIG_PENDING'),
    new Error('Failed to sign transaction: MULTISIG_PENDING'),
    'MULTISIG_PENDING',
  ])('recognises %s', error => {
    expect(isMultisigPendingError(error)).toBe(true);
  });

  it.each([
    new Error('Failed to sign transaction: Unknown error'),
    new Error('MULTISIG_PENDING could not be delivered'),
    new Error('NOT_MULTISIG_PENDING'),
    undefined,
    null,
    {},
  ])('does not take %s for it', error => {
    expect(isMultisigPendingError(error)).toBe(false);
  });
});

describe('isAlreadySignedError', () => {
  it('recognises only the duplicate answer of the service', () => {
    expect(
      isAlreadySignedError('address has already signed this transaction'),
    ).toBe(true);
    expect(isAlreadySignedError('invalid signature')).toBe(false);
    expect(isAlreadySignedError('')).toBe(false);
    expect(isAlreadySignedError(undefined)).toBe(false);
  });
});

describe('normalizeMultisignTx', () => {
  it('reads the lowercase key the fixed API sends', () => {
    expect(normalizeMultisignTx({ hash: 'a', threshold: 1 })).toEqual({
      hash: 'a',
      Threshold: 1,
    });
  });

  it('still reads the capitalised key the old API sent', () => {
    expect(normalizeMultisignTx({ hash: 'a', Threshold: 3 })).toEqual({
      hash: 'a',
      Threshold: 3,
    });
  });

  it('prefers the lowercase key when both are present', () => {
    expect(normalizeMultisignTx({ threshold: 2, Threshold: 0 }).Threshold).toBe(
      2,
    );
  });

  it('falls back to 0 when the threshold is missing or not a number', () => {
    expect(normalizeMultisignTx({}).Threshold).toBe(0);
    expect(normalizeMultisignTx({ threshold: 'x' }).Threshold).toBe(0);
  });
});

describe('signedWeight', () => {
  it('sums the weights of the signers that signed', () => {
    expect(
      signedWeight([
        { weight: 2, signed: true },
        { weight: 5, signed: false },
        { weight: 3, signed: true },
      ]),
    ).toBe(5);
  });

  it('is 0 with no signers', () => {
    expect(signedWeight(undefined)).toBe(0);
    expect(signedWeight([])).toBe(0);
  });

  it('ignores a weight that is not a number', () => {
    expect(
      signedWeight([
        { weight: 'x', signed: true },
        { weight: '4', signed: true },
      ]),
    ).toBe(4);
  });
});

describe('canBroadcastMultisign', () => {
  const signers = [
    { weight: 1, signed: true },
    { weight: 1, signed: false },
  ];

  it('allows broadcast once the signed weight reaches the threshold', () => {
    expect(canBroadcastMultisign({ signers, Threshold: 1 })).toBe(true);
  });

  it('refuses while the signed weight is below the threshold', () => {
    expect(canBroadcastMultisign({ signers, Threshold: 2 })).toBe(false);
  });

  it('refuses when the threshold is 0 or unknown, as the API does', () => {
    expect(canBroadcastMultisign({ signers, Threshold: 0 })).toBe(false);
    expect(canBroadcastMultisign({ signers })).toBe(false);
    expect(canBroadcastMultisign(undefined)).toBe(false);
  });

  it('leaves a transaction imported from JSON to the chain', () => {
    expect(
      canBroadcastMultisign({ signers: [], Threshold: 0, fromJSON: true }),
    ).toBe(true);
  });
});

describe('hasSignatures', () => {
  it('needs at least one non-empty signature string', () => {
    expect(hasSignatures(['c2ln'])).toBe(true);
    expect(hasSignatures(['', 'c2ln'])).toBe(true);
  });

  it('is false for an empty, blank or missing list', () => {
    expect(hasSignatures([])).toBe(false);
    expect(hasSignatures([''])).toBe(false);
    expect(hasSignatures([null, 1])).toBe(false);
    expect(hasSignatures(undefined)).toBe(false);
    expect(hasSignatures('c2ln')).toBe(false);
  });
});

describe('mergeCosignature', () => {
  const RawData = { Nonce: 1 };

  it('takes the signed transaction when nothing was signed before', () => {
    expect(
      mergeCosignature(
        { RawData, Signature: [] },
        { RawData: { Nonce: 1, Signed: true }, Signature: ['bmV3'] },
      ),
    ).toEqual({ RawData: { Nonce: 1, Signed: true }, Signature: ['bmV3'] });
  });

  it('appends the new signature to the ones already collected', () => {
    expect(
      mergeCosignature(
        { RawData, Signature: ['b2xk'] },
        { RawData, Signature: ['bmV3'] },
      ),
    ).toEqual({ RawData, Signature: ['b2xk', 'bmV3'] });
  });

  it('does not duplicate signatures the wallet echoes back', () => {
    expect(
      mergeCosignature(
        { RawData, Signature: ['b2xk'] },
        { RawData, Signature: ['b2xk', 'bmV3'] },
      ),
    ).toEqual({ RawData, Signature: ['b2xk', 'bmV3'] });
  });

  it('is null when the wallet adds no signature', () => {
    expect(
      mergeCosignature({ RawData, Signature: ['b2xk'] }, { RawData }),
    ).toBeNull();
    expect(
      mergeCosignature(
        { RawData, Signature: ['b2xk'] },
        { RawData, Signature: ['b2xk', ''] },
      ),
    ).toBeNull();
    expect(
      mergeCosignature({ RawData }, { RawData, Signature: [] }),
    ).toBeNull();
  });

  it('leaves the stored transaction untouched', () => {
    const raw = { RawData, Signature: ['b2xk'] };

    mergeCosignature(raw, { RawData, Signature: ['bmV3'] });
    mergeCosignature(raw, { RawData, Signature: [] });

    expect(raw.Signature).toEqual(['b2xk']);
  });
});

describe('hasSignerSignature', () => {
  const signers = [
    { address: 'klv1a', weight: 1, signed: false },
    { address: 'klv1b', weight: 1, signed: true },
  ];

  it('is true when a signer signed and the signature is stored', () => {
    expect(hasSignerSignature({ signers, raw: { Signature: ['c2ln'] } })).toBe(
      true,
    );
  });

  it('is false for a proposed record with no signature at all', () => {
    expect(
      hasSignerSignature({
        signers: signers.map(signer => ({ ...signer, signed: false })),
        raw: { Signature: [] },
      }),
    ).toBe(false);
    expect(hasSignerSignature({ signers, raw: {} })).toBe(false);
    expect(hasSignerSignature({ signers })).toBe(false);
  });

  it('is false when signatures are stored but no signer is marked as signed', () => {
    expect(
      hasSignerSignature({
        signers: signers.map(signer => ({ ...signer, signed: false })),
        raw: { Signature: ['c2ln'] },
      }),
    ).toBe(false);
    expect(
      hasSignerSignature({ signers: [], raw: { Signature: ['c2ln'] } }),
    ).toBe(false);
  });

  it('falls back to the signature list when the record has no signer list', () => {
    expect(hasSignerSignature({ raw: { Signature: ['c2ln'] } })).toBe(true);
    expect(hasSignerSignature({ raw: { Signature: [] } })).toBe(false);
    expect(hasSignerSignature(undefined)).toBe(false);
  });
});

describe('shouldSignMultisignTx', () => {
  it('always signs what goes to the Multisign service', () => {
    expect(shouldSignMultisignTx(false, false)).toBe(true);
    expect(shouldSignMultisignTx(false, true)).toBe(true);
  });

  it('leaves the choice to the user for a JSON download', () => {
    expect(shouldSignMultisignTx(true, false)).toBe(false);
    expect(shouldSignMultisignTx(true, true)).toBe(true);
  });
});

describe('multisignPostErrorMessage', () => {
  it("shows the service's own message", () => {
    expect(
      multisignPostErrorMessage(
        'missing signature: sign the transaction with the sender account or one of its permission signers',
        false,
      ),
    ).toBe(
      'Missing signature: sign the transaction with the sender account or one of its permission signers',
    );
    expect(multisignPostErrorMessage('invalid signature', true)).toBe(
      'Invalid signature',
    );
  });

  it('explains a stale nonce on a new transaction', () => {
    expect(
      multisignPostErrorMessage(
        'transaction nonce is lower than account nonce',
        false,
      ),
    ).toBe(MULTISIGN_STALE_NONCE_ERROR);
  });

  it('explains a stale nonce on a pending transaction and that it can be deleted', () => {
    const message = multisignPostErrorMessage(
      'transaction nonce is lower than account nonce',
      true,
    );
    expect(message).toBe(MULTISIGN_STALE_NONCE_PENDING_ERROR);
    expect(message).toMatch(/delete/i);
    expect(MULTISIGN_STALE_NONCE_ERROR).not.toMatch(/delete/i);
  });

  it('falls back to a generic message when there is no usable text', () => {
    expect(multisignPostErrorMessage(new Error('Failed to fetch'), false)).toBe(
      MULTISIGN_GENERIC_ERROR,
    );
    expect(multisignPostErrorMessage('  ', false)).toBe(
      MULTISIGN_GENERIC_ERROR,
    );
    expect(multisignPostErrorMessage(undefined, true)).toBe(
      MULTISIGN_GENERIC_ERROR,
    );
  });
});
