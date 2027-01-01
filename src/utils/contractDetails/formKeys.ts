const asset = ['collection', 'collectionAssetId'];

const marketplace = ['name', 'referralAddress', 'referralPercentage'];

const validator = [
  'name',
  'blsPublicKey',
  'rewardAddress',
  'canDelegate',
  'commission',
  'maxDelegationAmount',
  'logo',
  'uris',
];

const ito = [
  ...asset,
  'receiverAddress',
  'startTime',
  'endTime',
  'maxAmount',
  'status',
  'whitelistStartTime',
  'whitelistEndTime',
  'defaultLimitPerAddress',
  'whitelistStatus',
  'whitelistInfo',
  'packInfo',
];

// The fields each trigger type shows next to the asset and the type, read
// from getAssetTriggerForm and getITOTriggerForm: a new field goes here.
const assetTriggerKeys: Record<number, readonly string[]> = {
  0: ['receiver', 'amount', 'value'],
  1: ['amount'],
  2: ['receiver', 'amount'],
  3: [],
  4: [],
  5: ['receiver'],
  6: ['role'],
  7: ['receiver'],
  8: ['mime', 'receiver', 'name', 'metadata'],
  9: [],
  10: ['logo'],
  11: ['uris'],
  12: ['receiver'],
  13: ['staking'],
  // Update Royalties replaces every royalty and starts from those of its
  // asset: a link, or the form as it was typed in for another asset, fills none.
  14: [],
  15: ['kdaPool'],
  16: [],
  17: [],
};

const itoTriggerKeys: Record<number, readonly string[]> = {
  0: ['packInfo'],
  1: ['status'],
  2: ['receiverAddress'],
  3: ['maxAmount'],
  4: ['defaultLimitPerAddress'],
  5: ['startTime', 'endTime'],
  6: ['whitelistStatus'],
  7: ['whitelistInfo'],
  8: ['whitelistInfo'],
  9: ['whitelistStartTime', 'whitelistEndTime'],
};

const triggerFormKeys: Record<string, Record<number, readonly string[]>> = {
  AssetTriggerContract: assetTriggerKeys,
  ITOTriggerContract: itoTriggerKeys,
};

const allOf = (subForms: Record<number, readonly string[]>): string[] =>
  Array.from(new Set(Object.values(subForms).flat()));

// The top-level names each form keeps in its values, read from the forms in
// TransactionForms/CustomForms: a new field of a form needs its name here.
// What sits under a name that holds an object or a list: nestedFormKeys.
export const contractFormKeys: Record<string, readonly string[]> = {
  TransferContract: [...asset, 'amount', 'receiver'],
  CreateAssetContract: [
    'type',
    'name',
    'ticker',
    'ownerAddress',
    'precision',
    'initialSupply',
    'maxSupply',
    'logo',
    'uris',
    'royalties',
    'transferPercentage',
    'staking',
    'roles',
    'properties',
  ],
  CreateValidatorContract: [...validator, 'ownerAddress'],
  ValidatorConfigContract: validator,
  FreezeContract: [...asset, 'amount'],
  UnfreezeContract: [...asset, 'bucketId'],
  DelegateContract: ['bucketId', 'receiver'],
  UndelegateContract: ['bucketId'],
  WithdrawContract: [...asset, 'withdrawType', 'amount', 'currencyId'],
  ClaimContract: ['claimType', 'id'],
  UnjailContract: [],
  AssetTriggerContract: [...asset, 'triggerType', ...allOf(assetTriggerKeys)],
  SetAccountNameContract: ['name'],
  ProposalContract: ['description', 'epochsDuration', 'parameters'],
  VoteContract: ['proposalId', 'amount', 'type'],
  ConfigITOContract: ito,
  BuyContract: ['buyType', 'id', 'currencyId', 'amount', 'currencyAmount'],
  SellContract: [
    ...asset,
    'marketType',
    'marketplaceId',
    'currencyId',
    'price',
    'reservePrice',
    'endTime',
  ],
  CancelMarketOrderContract: ['orderId'],
  CreateMarketplaceContract: marketplace,
  ConfigMarketplaceContract: [...marketplace, 'marketplaceId'],
  DepositContract: [...asset, 'depositType', 'amount', 'currencyId'],
  ITOTriggerContract: [...asset, 'triggerType', ...allOf(itoTriggerKeys)],
  UpdateAccountPermissionContract: ['permissions'],
  SmartContract: ['scType', 'address', 'function', 'arguments', 'callValue'],
};

// A trigger form shows the fields of one trigger type; a link key of another
// would reach the payload unseen. An unknown type shows none: the asset stays.
const triggerKeys = (
  subForms: Record<number, readonly string[]>,
  triggerType: unknown,
): readonly string[] =>
  typeof triggerType === 'number' &&
  Object.prototype.hasOwnProperty.call(subForms, triggerType)
    ? [...asset, 'triggerType', ...subForms[triggerType]]
    : asset;

// What a key holds: true is a value as it is, a shape names the keys of an
// object, or of each object of a list.
type Field = true | Shape;
interface Shape {
  readonly keys: Readonly<Record<string, Field>>;
  readonly list?: true;
}

const leaves = (...names: string[]): Record<string, Field> =>
  Object.fromEntries(names.map(name => [name, true]));
const object = (keys: Record<string, Field>): Shape => ({ keys });
const list = (keys: Record<string, Field>): Shape => ({ keys, list: true });

const roleKeys = leaves(
  'address',
  'hasRoleMint',
  'hasRoleSetITOPrices',
  'hasRoleDeposit',
  'hasRoleTransfer',
);

// The inner names of each key that holds an object or a list, read from the
// `name` of the inputs: a new nested input needs its name here, same case.
export const nestedFormKeys: Record<string, Shape> = {
  uris: list(leaves('label', 'value')),
  royalties: object({
    ...leaves(
      'address',
      'transferFixed',
      'marketPercentage',
      'marketFixed',
      'itoPercentage',
      'itoFixed',
    ),
    transferPercentage: list(leaves('amount', 'percentage')),
    splitRoyalties: list(
      leaves(
        'address',
        'percentTransferPercentage',
        'percentTransferFixed',
        'percentMarketPercentage',
        'percentMarketFixed',
        'percentITOPercentage',
        'percentITOFixed',
      ),
    ),
  }),
  // One row of royalties.transferPercentage per item: the item holds nothing.
  transferPercentage: list({}),
  staking: object(
    leaves(
      'interestType',
      'apr',
      'minEpochsToClaim',
      'minEpochsToUnstake',
      'minEpochsToWithdraw',
    ),
  ),
  roles: list(roleKeys),
  role: object(roleKeys),
  properties: object(
    leaves(
      'canFreeze',
      'canWipe',
      'canPause',
      'canMint',
      'canBurn',
      'canChangeOwner',
      'canAddRoles',
    ),
  ),
  kdaPool: object(leaves('adminAddress', 'quotient', 'active')),
  whitelistInfo: list(leaves('address', 'limit')),
  packInfo: list({
    ...leaves('currencyId', 'packType'),
    packs: list(leaves('amount', 'price')),
  }),
  parameters: list(leaves('label', 'value')),
  permissions: list({
    ...leaves('permissionName', 'threshold', 'type', 'binaryOperations'),
    signers: list(leaves('address', 'weight')),
  }),
  // No `options`: the choices of an enum come from the ABI, never a link.
  arguments: list(leaves('name', 'type', 'raw_type', 'value', 'required')),
  callValue: list(leaves('label', 'amount')),
};

const has = (target: object, key: string) =>
  Object.prototype.hasOwnProperty.call(target, key);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const unsafeKeys = ['__proto__', 'constructor', 'prototype'];
const DROPPED = Symbol('dropped');

// A value that has an input passes as it is, less the names of a prototype.
const clean = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(clean);
  if (!isRecord(value)) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !unsafeKeys.includes(key))
      .map(([key, inner]) => [key, clean(inner)]),
  );
};

const pickObject = (
  keys: Shape['keys'],
  value: Record<string, unknown>,
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => has(keys, key) && !unsafeKeys.includes(key))
      .map(([key, inner]) => [key, pickField(keys[key], inner)])
      .filter(([, inner]) => inner !== DROPPED),
  );

// A value of another kind than its key holds has no input: it is dropped.
const pickField = (field: Field, value: unknown): unknown => {
  if (field === true) return clean(value);
  if (!field.list)
    return isRecord(value) ? pickObject(field.keys, value) : DROPPED;
  if (!Array.isArray(value)) return DROPPED;

  return value.filter(isRecord).map(item => pickObject(field.keys, item));
};

// A shared link is outside input: of its keys only those the form of that
// type has an input for reach the form, and so the payload, at any depth.
export const pickFormKeys = (
  contractType: unknown,
  details: Record<string, unknown>,
): Record<string, unknown> => {
  if (typeof contractType !== 'string' || !has(contractFormKeys, contractType))
    return {};

  const subForms = triggerFormKeys[contractType];
  const allowed = subForms
    ? triggerKeys(subForms, details.triggerType)
    : contractFormKeys[contractType];

  const picked = Object.fromEntries(
    Object.entries(details)
      .filter(([key]) => allowed.includes(key))
      .map(([key, value]) => [
        key,
        pickField(has(nestedFormKeys, key) ? nestedFormKeys[key] : true, value),
      ])
      .filter(([, value]) => value !== DROPPED),
  );

  // The form draws a row of royalties.transferPercentage per item of the
  // top-level transferPercentage: a value beyond those rows has no input.
  const { royalties, transferPercentage: rows } = picked;
  if (isRecord(royalties) && Array.isArray(royalties.transferPercentage))
    royalties.transferPercentage = royalties.transferPercentage.slice(
      0,
      Array.isArray(rows) ? rows.length : 0,
    );

  return picked;
};
