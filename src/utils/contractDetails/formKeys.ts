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
  14: ['royalties', 'transferPercentage'],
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

// A shared link is outside input: of its keys only those the form of that
// type has reach the form, and so the payload. An unknown type has none.
export const pickFormKeys = (
  contractType: unknown,
  details: Record<string, unknown>,
): Record<string, unknown> => {
  if (
    typeof contractType !== 'string' ||
    !Object.prototype.hasOwnProperty.call(contractFormKeys, contractType)
  )
    return {};

  const subForms = triggerFormKeys[contractType];
  const allowed = subForms
    ? triggerKeys(subForms, details.triggerType)
    : contractFormKeys[contractType];

  return Object.fromEntries(
    Object.entries(details).filter(([key]) => allowed.includes(key)),
  );
};
