import { contractFormKeys, nestedFormKeys, pickFormKeys } from '../formKeys';

// A key that holds an object or a list keeps a value of that kind only.
const filled = (key: string, leaf: string): unknown => {
  const shape = nestedFormKeys[key];
  if (!shape) return leaf;
  return shape.list ? [] : {};
};

// [type, a field of its form, a key its form has no field for]
const cases: [string, string | null, string][] = [
  ['TransferContract', 'receiver', 'bucketId'],
  ['CreateAssetContract', 'ticker', 'collection'],
  ['CreateValidatorContract', 'ownerAddress', 'amount'],
  ['ValidatorConfigContract', 'blsPublicKey', 'ownerAddress'],
  ['FreezeContract', 'collection', 'receiver'],
  ['UnfreezeContract', 'bucketId', 'amount'],
  ['DelegateContract', 'receiver', 'collection'],
  ['UndelegateContract', 'bucketId', 'receiver'],
  ['WithdrawContract', 'withdrawType', 'receiver'],
  ['ClaimContract', 'claimType', 'collection'],
  ['UnjailContract', null, 'amount'],
  ['AssetTriggerContract', 'collection', 'ticker'],
  ['SetAccountNameContract', 'name', 'receiver'],
  ['ProposalContract', 'parameters', 'amount'],
  ['VoteContract', 'proposalId', 'collection'],
  ['ConfigITOContract', 'packInfo', 'triggerType'],
  ['BuyContract', 'currencyAmount', 'collection'],
  ['SellContract', 'marketplaceId', 'receiver'],
  ['CancelMarketOrderContract', 'orderId', 'amount'],
  ['CreateMarketplaceContract', 'referralAddress', 'marketplaceId'],
  ['ConfigMarketplaceContract', 'marketplaceId', 'collection'],
  ['DepositContract', 'depositType', 'receiver'],
  ['ITOTriggerContract', 'collection', 'receiver'],
  ['UpdateAccountPermissionContract', 'permissions', 'amount'],
  ['SmartContract', 'callValue', 'collection'],
];

describe('pickFormKeys', () => {
  it('has a case for every type that has a list', () => {
    expect(cases.map(([type]) => type).sort()).toEqual(
      Object.keys(contractFormKeys).sort(),
    );
  });

  it.each(cases)(
    '%s keeps its own field %s and drops %s',
    (type, own, foreign) => {
      const details: Record<string, unknown> = { [foreign]: 'x', stray: 1 };
      if (own) details[own] = filled(own, 'kept');

      expect(pickFormKeys(type, details)).toEqual(
        own ? { [own]: filled(own, 'kept') } : {},
      );
    },
  );

  it('keeps the asset of a Freeze link and drops what Freeze has no field for', () => {
    expect(
      pickFormKeys('FreezeContract', {
        collection: 'KLV',
        collectionAssetId: '3',
        amount: 1.5,
        kda: 'X-1234',
        assetId: 'X-1234',
        receiver: 'klv1x',
      }),
    ).toEqual({ collection: 'KLV', collectionAssetId: '3', amount: 1.5 });
  });

  it('passes of what sits under an allowed key what has an input', () => {
    const packInfo = [
      { currencyId: 'KLV', packs: [{ amount: 1, price: 2, extra: true }] },
    ];
    const royalties = { address: 'klv1x', splitRoyalties: [{ anything: 1 }] };

    const itoLink = pickFormKeys('ConfigITOContract', { packInfo });
    const assetLink = pickFormKeys('CreateAssetContract', { royalties });

    expect(itoLink.packInfo).toEqual([
      { currencyId: 'KLV', packs: [{ amount: 1, price: 2 }] },
    ]);
    expect(assetLink.royalties).toEqual({
      address: 'klv1x',
      splitRoyalties: [{}],
    });
  });

  it.each([
    ['an unknown type', 'NopeContract'],
    ['an empty type', ''],
    ['undefined', undefined],
    ['a repeated param', ['FreezeContract', 'FreezeContract']],
    ['a single-item array', ['FreezeContract']],
    ['an Object.prototype name', 'constructor'],
    ['__proto__', '__proto__'],
    ['hasOwnProperty', 'hasOwnProperty'],
  ])('lets nothing through for %s', (_label, type) => {
    expect(
      pickFormKeys(type, { amount: 1, collection: 'KLV', includes: 1 }),
    ).toEqual({});
  });

  it('drops a __proto__ key of the link', () => {
    const details = JSON.parse('{"amount":1,"__proto__":{"polluted":1}}');

    const picked = pickFormKeys('FreezeContract', details);

    expect(picked).toEqual({ amount: 1 });
    expect(Object.getPrototypeOf(picked)).toBe(Object.prototype);
    expect((picked as { polluted?: unknown }).polluted).toBeUndefined();
  });

  it('does not change the object it is given', () => {
    const details = { amount: 1, stray: 2 };

    pickFormKeys('FreezeContract', details);

    expect(details).toEqual({ amount: 1, stray: 2 });
  });
});

// [type, trigger type, the fields that trigger type shows]
const triggerCases: [string, number, string[]][] = [
  ['AssetTriggerContract', 0, ['receiver', 'amount', 'value']],
  ['AssetTriggerContract', 1, ['amount']],
  ['AssetTriggerContract', 2, ['receiver', 'amount']],
  ['AssetTriggerContract', 3, []],
  ['AssetTriggerContract', 4, []],
  ['AssetTriggerContract', 5, ['receiver']],
  ['AssetTriggerContract', 6, ['role']],
  ['AssetTriggerContract', 7, ['receiver']],
  ['AssetTriggerContract', 8, ['mime', 'receiver', 'name', 'metadata']],
  ['AssetTriggerContract', 9, []],
  ['AssetTriggerContract', 10, ['logo']],
  ['AssetTriggerContract', 11, ['uris']],
  ['AssetTriggerContract', 12, ['receiver']],
  ['AssetTriggerContract', 13, ['staking']],
  // Update Royalties starts from the royalties of its asset: a link fills none.
  ['AssetTriggerContract', 14, []],
  ['AssetTriggerContract', 15, ['kdaPool']],
  ['AssetTriggerContract', 16, []],
  ['AssetTriggerContract', 17, []],
  ['ITOTriggerContract', 0, ['packInfo']],
  ['ITOTriggerContract', 1, ['status']],
  ['ITOTriggerContract', 2, ['receiverAddress']],
  ['ITOTriggerContract', 3, ['maxAmount']],
  ['ITOTriggerContract', 4, ['defaultLimitPerAddress']],
  ['ITOTriggerContract', 5, ['startTime', 'endTime']],
  ['ITOTriggerContract', 6, ['whitelistStatus']],
  ['ITOTriggerContract', 7, ['whitelistInfo']],
  ['ITOTriggerContract', 8, ['whitelistInfo']],
  ['ITOTriggerContract', 9, ['whitelistStartTime', 'whitelistEndTime']],
];

// A link that carries every key any trigger type of its form has.
const fullLink = (type: string, triggerType: unknown) => ({
  ...Object.fromEntries(
    contractFormKeys[type].map(key => [key, filled(key, 'x')]),
  ),
  triggerType,
  stray: 1,
});

describe('pickFormKeys on a trigger form', () => {
  it.each(['AssetTriggerContract', 'ITOTriggerContract'])(
    'has a case for every field of %s',
    type => {
      const covered = triggerCases
        .filter(([caseType]) => caseType === type)
        .flatMap(([, , own]) => own);

      expect(
        [
          ...new Set([
            'collection',
            'collectionAssetId',
            'triggerType',
            ...covered,
          ]),
        ].sort(),
      ).toEqual([...contractFormKeys[type]].sort());
    },
  );

  it.each(triggerCases)(
    '%s of trigger type %i keeps the asset, the type and its own fields only',
    (type, triggerType, own) => {
      const picked = pickFormKeys(type, fullLink(type, triggerType));

      expect(Object.keys(picked).sort()).toEqual(
        ['collection', 'collectionAssetId', 'triggerType', ...own].sort(),
      );
      expect(picked.triggerType).toBe(triggerType);
    },
  );

  const unknownTypes: [string, unknown][] = [
    ['a number no trigger type has', 99],
    ['a negative number', -1],
    ['a fraction', 1.5],
    ['a number as text', '8'],
    ['an Object.prototype name', 'constructor'],
    ['null', null],
    ['a list', [8]],
    ['an object', { valueOf: 8 }],
    ['true', true],
  ];

  describe.each(['AssetTriggerContract', 'ITOTriggerContract'])('%s', type => {
    it('keeps only the asset of a link without a trigger type', () => {
      const { triggerType: _none, ...link } = fullLink(type, undefined);

      expect(pickFormKeys(type, link)).toEqual({
        collection: 'x',
        collectionAssetId: 'x',
      });
    });

    it.each(unknownTypes)(
      'keeps only the asset when the trigger type is %s',
      (_label, triggerType) => {
        expect(pickFormKeys(type, fullLink(type, triggerType))).toEqual({
          collection: 'x',
          collectionAssetId: 'x',
        });
      },
    );
  });
});
