import { contractFormKeys, pickFormKeys } from '../formKeys';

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
  ['AssetTriggerContract', 'triggerType', 'ticker'],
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
  ['ITOTriggerContract', 'triggerType', 'receiver'],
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
      if (own) details[own] = 'kept';

      expect(pickFormKeys(type, details)).toEqual(own ? { [own]: 'kept' } : {});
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

  it('passes what sits under an allowed key unchanged', () => {
    const packInfo = [
      { currencyId: 'KLV', packs: [{ amount: 1, price: 2, extra: true }] },
    ];
    const royalties = { address: 'klv1x', splitRoyalties: [{ anything: 1 }] };

    const itoLink = pickFormKeys('ConfigITOContract', { packInfo });
    const assetLink = pickFormKeys('CreateAssetContract', { royalties });

    expect(itoLink.packInfo).toBe(packInfo);
    expect(assetLink.royalties).toBe(royalties);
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
