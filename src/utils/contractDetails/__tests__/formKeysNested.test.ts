import { pickFormKeys } from '../formKeys';

const ADDRESS =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const capitalized = (key: string) => key[0].toUpperCase() + key.slice(1);

// The same value with, in every object of it, a key no input has, each of
// its keys once more in another letter case, and the prototype names.
const dirty = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(dirty);
  if (!isRecord(value)) return value;

  const noisy: Record<string, unknown> = { stray: 1, prototype: { a: 1 } };
  Object.entries(value).forEach(([key, inner]) => {
    noisy[key] = dirty(inner);
    noisy[capitalized(key)] = 'case';
    noisy[key.toUpperCase()] = 'case';
  });
  Object.defineProperty(noisy, '__proto__', {
    value: { polluted: 1 },
    enumerable: true,
  });
  Object.defineProperty(noisy, 'constructor', {
    value: { polluted: 1 },
    enumerable: true,
  });
  return noisy;
};

const uris = [
  { label: 'site', value: 'https://example.test' },
  { label: 'docs', value: 'https://docs.example.test' },
];
const royalties = {
  address: ADDRESS,
  transferFixed: 1,
  marketPercentage: 2,
  marketFixed: 3,
  itoPercentage: 4,
  itoFixed: 5,
  transferPercentage: [
    { amount: 10, percentage: 1 },
    { amount: 20, percentage: 2 },
  ],
  splitRoyalties: [
    {
      address: ADDRESS,
      percentTransferPercentage: 1,
      percentTransferFixed: 2,
      percentMarketPercentage: 3,
      percentMarketFixed: 4,
      percentITOPercentage: 5,
      percentITOFixed: 6,
    },
  ],
};
const staking = {
  interestType: 1,
  apr: 2,
  minEpochsToClaim: 3,
  minEpochsToUnstake: 4,
  minEpochsToWithdraw: 5,
};
const role = {
  address: ADDRESS,
  hasRoleMint: true,
  hasRoleSetITOPrices: false,
  hasRoleDeposit: true,
  hasRoleTransfer: false,
};
const properties = {
  canFreeze: true,
  canWipe: false,
  canPause: true,
  canMint: true,
  canBurn: false,
  canChangeOwner: true,
  canAddRoles: false,
};
const kdaPool = { adminAddress: ADDRESS, quotient: 2, active: true };
const whitelistInfo = [
  { address: ADDRESS, limit: 5 },
  { address: ADDRESS, limit: 6 },
];
const packInfo = [
  {
    currencyId: 'TST-AAAA',
    packType: 1,
    packs: [
      { amount: 1, price: 2 },
      { amount: 3, price: 4 },
    ],
  },
  { currencyId: 'KLV', packType: 0, packs: [{ amount: 1, price: 9 }] },
];
const parameters = [
  { label: 0, value: '100' },
  { label: 7, value: '5' },
];
const permissions = [
  {
    permissionName: 'ops',
    threshold: 2,
    type: 1,
    binaryOperations: '0101',
    signers: [
      { address: ADDRESS, weight: 1 },
      { address: ADDRESS, weight: 2 },
    ],
  },
];
const scArguments = [
  { name: 'to', type: 'string', raw_type: 'Address', value: ADDRESS },
  { type: 'number', raw_type: 'u64', value: 7, required: true },
  {
    name: 'kind',
    type: 'enum',
    raw_type: 'Kind',
    value: 1,
  },
  { type: 'array', raw_type: 'List', value: ['a', 'b'] },
];
const callValue = [
  { label: 'KLV', amount: 1 },
  { label: 'TST-AAAA', amount: 2 },
];

const twoRows = { transferPercentage: [{}, {}] };

// [type, what else the link carries, the key, its value with every inner key]
const cases: [string, Record<string, unknown>, string, unknown][] = [
  ['CreateAssetContract', {}, 'uris', uris],
  ['CreateAssetContract', twoRows, 'royalties', royalties],
  ['CreateAssetContract', {}, 'staking', staking],
  ['CreateAssetContract', {}, 'roles', [role, role]],
  ['CreateAssetContract', {}, 'properties', properties],
  ['CreateValidatorContract', {}, 'uris', uris],
  ['ValidatorConfigContract', {}, 'uris', uris],
  ['AssetTriggerContract', { triggerType: 6 }, 'role', role],
  ['AssetTriggerContract', { triggerType: 11 }, 'uris', uris],
  ['AssetTriggerContract', { triggerType: 13 }, 'staking', staking],
  ['AssetTriggerContract', { triggerType: 15 }, 'kdaPool', kdaPool],
  ['ProposalContract', {}, 'parameters', parameters],
  ['ConfigITOContract', {}, 'whitelistInfo', whitelistInfo],
  ['ConfigITOContract', {}, 'packInfo', packInfo],
  ['ITOTriggerContract', { triggerType: 0 }, 'packInfo', packInfo],
  ['ITOTriggerContract', { triggerType: 7 }, 'whitelistInfo', whitelistInfo],
  ['ITOTriggerContract', { triggerType: 8 }, 'whitelistInfo', whitelistInfo],
  ['UpdateAccountPermissionContract', {}, 'permissions', permissions],
  ['SmartContract', {}, 'arguments', scArguments],
  ['SmartContract', {}, 'callValue', callValue],
];

describe('pickFormKeys under a key that holds an object or a list', () => {
  it.each(cases)(
    '%s %j keeps every inner key of %s that has an input',
    (type, rest, key, value) => {
      expect(pickFormKeys(type, { ...rest, [key]: value })[key]).toEqual(value);
    },
  );

  it.each(cases)(
    '%s %j drops every inner key of %s that has no input, at any depth',
    (type, rest, key, value) => {
      const picked = pickFormKeys(type, { ...rest, [key]: dirty(value) })[key];

      expect(picked).toEqual(value);
      expect(JSON.stringify(picked)).not.toMatch(/stray|case|polluted/);
    },
  );

  it('drops a property the Create Asset form has no toggle for', () => {
    expect(
      pickFormKeys('CreateAssetContract', {
        properties: { canMint: true, limitTransfer: true },
      }),
    ).toEqual({ properties: { canMint: true } });
  });

  it('drops a key that differs from a real one in letter case only', () => {
    const picked = pickFormKeys('UpdateAccountPermissionContract', {
      permissions: [
        {
          permissionName: 'ops',
          signers: [{ address: ADDRESS, weight: 1, Weight: 9 }],
          Signers: [{ address: ADDRESS, weight: 9 }],
        },
      ],
    });
    const asset = pickFormKeys('CreateAssetContract', {
      royalties: { address: ADDRESS, Address: 'klv1other' },
    });

    expect(picked).toEqual({
      permissions: [
        { permissionName: 'ops', signers: [{ address: ADDRESS, weight: 1 }] },
      ],
    });
    expect(asset).toEqual({ royalties: { address: ADDRESS } });
  });

  it('drops the uri a link names beside the value its input shows', () => {
    expect(
      pickFormKeys('CreateAssetContract', {
        uris: [{ label: 'site', uri: 'https://unseen.test' }],
      }),
    ).toEqual({ uris: [{ label: 'site' }] });
  });

  it('drops the operations a permission has no input for', () => {
    expect(
      pickFormKeys('UpdateAccountPermissionContract', {
        permissions: [{ type: 1, operations: 'ffff' }],
      }),
    ).toEqual({ permissions: [{ type: 1 }] });
  });

  it('keeps the order of a list and drops what is no object in it', () => {
    expect(
      pickFormKeys('CreateAssetContract', {
        uris: [uris[1], 'x', null, [uris[0]], 7, uris[0], true],
      }),
    ).toEqual({ uris: [uris[1], uris[0]] });
    expect(
      pickFormKeys('ConfigITOContract', {
        packInfo: [{ currencyId: 'KLV', packs: ['x', { amount: 1 }, null] }],
      }),
    ).toEqual({ packInfo: [{ currencyId: 'KLV', packs: [{ amount: 1 }] }] });
  });

  it('keeps an empty object and an empty list', () => {
    expect(
      pickFormKeys('CreateAssetContract', { royalties: {}, uris: [] }),
    ).toEqual({ royalties: {}, uris: [] });
  });

  const objects = ['royalties', 'staking', 'properties'];
  const lists = ['uris', 'roles', 'transferPercentage'];
  const wrong: [string, unknown][] = [
    ['a text', 'x'],
    ['a number', 5],
    ['true', true],
    ['null', null],
  ];

  it.each(wrong)('drops %s where an object or a list belongs', (_l, value) => {
    const link = Object.fromEntries(
      [...objects, ...lists].map(key => [key, value]),
    );

    expect(pickFormKeys('CreateAssetContract', { ...link, name: 'T' })).toEqual(
      { name: 'T' },
    );
  });

  it('drops a list where an object belongs and an object where a list does', () => {
    expect(
      pickFormKeys('CreateAssetContract', {
        ...Object.fromEntries(objects.map(key => [key, [{ address: 'x' }]])),
        ...Object.fromEntries(lists.map(key => [key, { 0: { label: 'x' } }])),
        royalties: { address: ADDRESS, splitRoyalties: { address: 'x' } },
      }),
    ).toEqual({ royalties: { address: ADDRESS } });
  });

  it('does not change the object it is given, at any depth', () => {
    const link = { packInfo: dirty(packInfo), permissions: dirty(permissions) };
    const before = JSON.stringify(link);

    pickFormKeys('ConfigITOContract', link);
    pickFormKeys('UpdateAccountPermissionContract', link);

    expect(JSON.stringify(link)).toBe(before);
  });
});

describe('pickFormKeys on the rows of the transfer percentage', () => {
  it('keeps a row per item and nothing a link put inside it', () => {
    expect(
      pickFormKeys('CreateAssetContract', {
        transferPercentage: [{ amount: 1, stray: 2 }, {}],
      }),
    ).toEqual({ transferPercentage: [{}, {}] });
  });

  it.each([
    ['no rows', {}, []],
    ['an empty list of rows', { transferPercentage: [] }, []],
    ['one row', { transferPercentage: [{}] }, [{ amount: 10, percentage: 1 }]],
    ['two rows', twoRows, royalties.transferPercentage],
    [
      'three rows',
      { transferPercentage: [{}, {}, {}] },
      royalties.transferPercentage,
    ],
  ])('keeps the values the rows show with %s', (_label, rows, kept) => {
    const link = {
      ...rows,
      royalties: { transferPercentage: royalties.transferPercentage },
    };

    expect(pickFormKeys('CreateAssetContract', link).royalties).toEqual({
      transferPercentage: kept,
    });
  });

  // Update Royalties replaces every royalty of the asset and starts from
  // what the asset has: what a link holds was typed for another state of it.
  it('gives Update Royalties none of the royalties of a link', () => {
    expect(
      pickFormKeys('AssetTriggerContract', {
        triggerType: 14,
        collection: 'TST-AAAA',
        ...twoRows,
        royalties,
      }),
    ).toEqual({ triggerType: 14, collection: 'TST-AAAA' });
  });
});

describe('pickFormKeys on the arguments of a smart contract', () => {
  const shownTypes = [
    'text',
    'string',
    'number',
    'checkbox',
    'array',
    'variadic',
    'object',
    'enum',
    'struct',
    'Vec',
  ];

  it.each(shownTypes)('keeps an argument of the type %s', type => {
    const item = { type, raw_type: 'u64', value: 1 };

    expect(pickFormKeys('SmartContract', { arguments: [item] })).toEqual({
      arguments: [item],
    });
  });

  it.each([
    ['hidden', 'hidden'],
    ['hidden in capitals', 'HIDDEN'],
    ['file', 'file'],
    ['password', 'password'],
    ['date', 'date'],
    ['submit', 'submit'],
    ['a shown type in another case', 'Number'],
    ['an Object.prototype name', 'constructor'],
    ['a number', 1],
    ['a list', ['number']],
    ['null', null],
  ])('keeps an argument of the type %s in its place', (_label, type) => {
    const first = { type: 'number', raw_type: 'u64', value: 1 };
    const odd = { type, raw_type: 'u64', value: 2 };
    const last = { type: 'string', raw_type: 'Address', value: ADDRESS };

    // Dropping the row would move the later arguments up one place.
    expect(
      pickFormKeys('SmartContract', { arguments: [first, odd, last] }),
    ).toEqual({ arguments: [first, odd, last] });
  });

  it('drops the choices a link brings for an enum', () => {
    const item = { type: 'enum', raw_type: 'Kind', value: 1 };
    const options = [{ label: 'None', value: 1 }];

    expect(
      pickFormKeys('SmartContract', { arguments: [{ ...item, options }] }),
    ).toEqual({ arguments: [item] });
  });
});

describe('pickFormKeys on a value that has an input', () => {
  it('passes it as it is, a list or an object as well', () => {
    const value = { to: ADDRESS, amounts: [1, 2, { deep: null }] };

    expect(
      pickFormKeys('SmartContract', {
        function: 'send',
        arguments: [{ type: 'object', raw_type: 'Order', value }],
      }),
    ).toEqual({
      function: 'send',
      arguments: [{ type: 'object', raw_type: 'Order', value }],
    });
  });

  it('never passes a prototype name, however deep', () => {
    const value = JSON.parse(
      '{"ok":1,"__proto__":{"polluted":1},"list":[{"constructor":{"polluted":1},"prototype":2,"ok":3}]}',
    );

    const nested = pickFormKeys('SmartContract', {
      arguments: [{ type: 'object', raw_type: 'Order', value }],
    }) as { arguments: { value: Record<string, unknown> }[] };
    const top = pickFormKeys('FreezeContract', { amount: value });

    const expected = { ok: 1, list: [{ ok: 3 }] };
    expect(nested.arguments[0].value).toEqual(expected);
    expect(top).toEqual({ amount: expected });
    expect(JSON.stringify([nested, top])).not.toContain('polluted');
    expect(
      Object.prototype.hasOwnProperty.call(
        nested.arguments[0].value,
        '__proto__',
      ),
    ).toBe(false);
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
  });
});
