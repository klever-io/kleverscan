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
  AssetTriggerContract: [
    ...asset,
    'triggerType',
    'receiver',
    'amount',
    'value',
    'mime',
    'name',
    'metadata',
    'logo',
    'uris',
    'role',
    'staking',
    'royalties',
    'transferPercentage',
    'kdaPool',
  ],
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
  ITOTriggerContract: [...ito, 'triggerType'],
  UpdateAccountPermissionContract: ['permissions'],
  SmartContract: ['scType', 'address', 'function', 'arguments', 'callValue'],
};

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

  const allowed = contractFormKeys[contractType];

  return Object.fromEntries(
    Object.entries(details).filter(([key]) => allowed.includes(key)),
  );
};
