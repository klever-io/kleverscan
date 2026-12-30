import { IPackItem } from '@/types/contracts';
import { ICollectionList } from '@/types/index';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { getPrecision } from '@/utils/precisionFunctions';
import { TXType } from '@klever/connect';
import { useEffect, useState } from 'react';

interface ITransaction {
  RawData: Record<string, unknown>;
  Signature?: string[];
  [key: string]: unknown;
}

const getType = (rawType: string): number => {
  let type = rawType.substring(0, rawType.length - 8);

  switch (type) {
    case 'Smart':
      type = 'SmartContract';
      break;
  }
  return TXType[type as keyof typeof TXType];
};

// undefined when the lookup answers with anything but a precision.
const loadedPrecision = async (
  assetId: string,
): Promise<number | undefined> => {
  const precision: unknown = await getPrecision(assetId);
  return Number.isInteger(precision) && (precision as number) >= 0
    ? (precision as number)
    : undefined;
};

const knownPrecision = async (assetId: string): Promise<number> => {
  const precision = await loadedPrecision(assetId);
  if (precision === undefined) {
    throw new Error(`Could not load the precision of ${assetId}`);
  }
  return precision;
};

// The precision of an asset id typed into a form, once the typing pauses.
// undefined until it is known: sending is the guard for that case.
const useAssetPrecision = (assetId: unknown): number | undefined => {
  const id = typeof assetId === 'string' ? assetId : '';
  const [known, setKnown] = useState<{ id: string; precision: number }>();

  useEffect(() => {
    if (!id) return;
    let outdated = false;
    const timeout = setTimeout(async () => {
      try {
        const precision = await knownPrecision(id);
        if (!outdated) setKnown({ id, precision });
      } catch {
        // Not known: the field keeps its default and sending refuses.
      }
    }, 500);
    return () => {
      outdated = true;
      clearTimeout(timeout);
    };
  }, [id]);

  return known?.id === id ? known.precision : undefined;
};

const parsePackInfoPrecision = async (payload: any) => {
  if (payload.packInfo) {
    const blocks = Object.entries(payload.packInfo) as [string, any][];
    if (blocks.length === 0) return;

    // Every precision is known before a pack is scaled: an unscaled price
    // would be sent as smallest units, so the payload is refused as a whole.
    const packAmountPrecision = await knownPrecision(payload.kda);
    const packPricePrecisions: number[] = [];
    for (const [key] of blocks) {
      packPricePrecisions.push(await knownPrecision(key));
    }

    blocks.forEach(([key, { packs }], index) => {
      packs.forEach((pack: IPackItem) => {
        pack.price = addPackPrecision(
          'price',
          pack.price,
          key,
          packPricePrecisions[index],
        );
        pack.amount = addPackPrecision(
          'amount',
          pack.amount,
          payload.kda,
          packAmountPrecision,
        );
      });
    });
  }
};

const parseWhitelistInfoPrecision = async (payload: any) => {
  if (payload.whitelistInfo) {
    const assetPrecision = await loadedPrecision(payload.kda);
    const requests = Object.values(payload.whitelistInfo) as {
      limit: number;
    }[];

    // Every limit is checked before one is scaled.
    const limits = requests.map(request =>
      addAmountPrecision(
        'Whitelist limit',
        request.limit,
        payload.kda,
        assetPrecision,
      ),
    );
    requests.forEach((request, index) => {
      request.limit = limits[index];
    });
  }
};

const parseSplitRoyaltiesPrecision = (payload: any) => {
  if (payload.royalties?.splitRoyalties === undefined) {
    return;
  }

  Object.values(payload.royalties.splitRoyalties).forEach(
    (splitRoyaltiesInfo: any) => {
      Object.keys(splitRoyaltiesInfo).forEach(key => {
        splitRoyaltiesInfo[key] = addPrecision(splitRoyaltiesInfo[key], 2);
      });
    },
  );
};

const addPrecision = (value: number, precision: number) => {
  return Math.round(value * 10 ** precision);
};

// Counted on the text: 1.1 * 10 ** 6 is not whole in floating point. Fifteen
// digits drop the noise of a computed amount such as 0.36 + 1.
const countDecimals = (value: number): number => {
  const cleaned = Number(Number(value).toPrecision(15));
  if (!Number.isFinite(cleaned)) return 0;
  const [mantissa, exponent = '0'] = String(cleaned).split('e');
  const fraction = mantissa.split('.')[1] || '';
  return Math.max(0, fraction.length - Number(exponent));
};

const addPackPrecision = (
  field: 'price' | 'amount',
  value: number,
  assetId: string,
  precision: number,
) => {
  if (countDecimals(value) > precision) {
    throw new Error(
      `Pack ${field} ${value} has too many decimals, ${assetId} allows at most ${precision}`,
    );
  }
  return addPrecision(value, precision);
};

// As typed: the fifteen digit form only stands in when the difference is
// floating point noise (0.1 + 0.2), so a typed sixteenth digit still counts.
const amountDecimals = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  const [mantissa, exponent = '0'] = String(value).split('e');
  const fraction = mantissa.split('.')[1] || '';
  const typed = Math.max(0, fraction.length - Number(exponent));
  const cleaned = Number(value.toPrecision(15));
  const isNoise = Math.abs(value - cleaned) <= Math.abs(value) * Number.EPSILON;
  return isNoise ? Math.min(typed, countDecimals(value)) : typed;
};

// An asset amount is sent whole in its smallest unit or not at all: it is
// never rounded, and never scaled with a precision that did not load.
const addAmountPrecision = (
  label: string,
  value: number,
  assetId: string,
  precision: number | undefined,
) => {
  if (precision === undefined) {
    // Zero and an amount that is not there need no precision.
    if (Number(value)) {
      throw new Error(`Could not load the precision of ${assetId}`);
    }
    return addPrecision(value, 0);
  }
  if (amountDecimals(Number(value)) > precision) {
    throw new Error(
      `${label} ${value} has too many decimals, ${assetId} allows at most ${precision}`,
    );
  }
  return addPrecision(value, precision);
};

const precisionParse = async (
  payload: { [key: string]: any },
  contractType: string,
): Promise<any> => {
  let precision: number;
  let assetId = 'KLV';
  const percentagePrecision = 2;
  const addFieldPrecision = async (
    fieldName: string,
    precisionField: string,
    label: string,
  ) => {
    const field = payload[fieldName];
    if (!field) return;

    if (typeof field !== 'number') {
      return;
    }
    payload[fieldName] = addAmountPrecision(
      label,
      field,
      precisionField,
      await loadedPrecision(precisionField),
    );
  };

  const addRoyalitiesPrecision = (
    payload: any,
    assetPrecision: number | undefined,
    assetName: string,
  ) => {
    if (
      payload?.royalties === undefined ||
      Object.keys(payload?.royalties)?.length === 0
    ) {
      return;
    }

    payload.royalties.transferFixed = addAmountPrecision(
      'Transfer fixed royalty',
      payload.royalties.transferFixed,
      'KLV',
      KLV_PRECISION,
    );

    payload.royalties.marketFixed = addAmountPrecision(
      'Market fixed royalty',
      payload.royalties.marketFixed,
      'KLV',
      KLV_PRECISION,
    );

    payload.royalties.itoPercentage = addPrecision(
      payload.royalties.itoPercentage,
      percentagePrecision,
    );

    payload.royalties.marketPercentage = addPrecision(
      payload.royalties.marketPercentage,
      percentagePrecision,
    );

    payload.royalties.itoFixed = addAmountPrecision(
      'ITO fixed royalty',
      payload.royalties.itoFixed,
      'KLV',
      KLV_PRECISION,
    );

    if (payload.royalties.transferPercentage) {
      payload.royalties.transferPercentage.forEach((item: any) => {
        item.amount = addAmountPrecision(
          'Transfer royalty amount',
          item.amount,
          assetName,
          assetPrecision,
        );
        item.percentage = addPrecision(item.percentage, percentagePrecision);

        addPrecision(item.amount, payload?.precision || 0);
      });
    }
  };
  switch (contractType) {
    case 'TransferContract':
    case 'FreezeContract':
    case 'AssetTriggerContract':
      assetId = payload.assetId ? payload.assetId : payload.kda || 'KLV';
      await addFieldPrecision('amount', assetId, 'Amount');
      await addFieldPrecision('value', assetId, 'Max amount');
      if (payload?.staking?.apr)
        payload.staking.apr = addPrecision(
          payload.staking.apr,
          percentagePrecision,
        );
      parseSplitRoyaltiesPrecision(payload);
      addRoyalitiesPrecision(payload, await loadedPrecision(assetId), assetId);
      if (payload?.kdaPool?.fRatioKDA) {
        payload.kdaPool.fRatioKDA = addAmountPrecision(
          'KDA per KLV rate',
          payload.kdaPool.fRatioKDA,
          assetId,
          await loadedPrecision(assetId),
        );
      }
      if (payload?.kdaPool?.fRatioKLV) {
        payload.kdaPool.fRatioKLV = addAmountPrecision(
          'KLV ratio',
          payload.kdaPool.fRatioKLV,
          'KLV',
          KLV_PRECISION,
        );
      }
      break;
    case 'VoteContract':
      payload.amount = addAmountPrecision(
        'Amount',
        payload.amount,
        'KFI',
        KLV_PRECISION,
      );
      break;
    case 'CreateAssetContract': {
      precision = payload.precision || 0;
      // The asset has no id yet, so the refusal names its ticker.
      const newAsset =
        typeof payload.ticker === 'string' && payload.ticker
          ? payload.ticker
          : 'this asset';

      payload.initialSupply = addAmountPrecision(
        'Initial supply',
        payload.initialSupply,
        newAsset,
        precision,
      );

      payload.maxSupply = addAmountPrecision(
        'Max supply',
        payload.maxSupply,
        newAsset,
        precision,
      );

      if (payload?.staking?.apr)
        payload.staking.apr = addPrecision(
          payload.staking.apr,
          percentagePrecision,
        );

      addRoyalitiesPrecision(payload, precision, newAsset);

      parseSplitRoyaltiesPrecision(payload);
      break;
    }
    case 'CreateValidatorContract':
    case 'ValidatorConfigContract':
      payload.commission = addPrecision(
        payload.commission,
        percentagePrecision,
      );
      payload.maxDelegationAmount = addAmountPrecision(
        'Max delegation amount',
        payload.maxDelegationAmount,
        'KLV',
        KLV_PRECISION,
      );
      break;
    case 'ConfigITOContract':
      if (payload.maxAmount) {
        const assetId = payload.kda;
        precision = (await getPrecision(assetId)) as number;
      }
    case 'ITOTriggerContract':
      await parsePackInfoPrecision(payload);
      await parseWhitelistInfoPrecision(payload);

      await addFieldPrecision('maxAmount', payload.kda, 'Max amount');
      await addFieldPrecision(
        'defaultLimitPerAddress',
        payload.kda,
        'Default limit per address',
      );
      break;
    case 'BuyContract':
      if (payload.buyType === 0) {
        const assetId = payload.id;
        const assetIdPrecision = await loadedPrecision(assetId);
        const currencyId = payload.currencyId;
        const currencyIdPrecision = await loadedPrecision(currencyId);

        // Both are checked before one is scaled.
        const amount = addAmountPrecision(
          'Amount',
          payload.amount,
          assetId,
          assetIdPrecision,
        );
        const currencyAmount = addAmountPrecision(
          'Currency amount',
          payload.currencyAmount,
          currencyId,
          currencyIdPrecision,
        );
        payload.amount = amount;
        payload.currencyAmount = currencyAmount;
      } else {
        const currencyId = payload.currencyId;
        const itemPrice = payload.amount;
        const currencyIdPrecision = await loadedPrecision(currencyId);
        payload.amount = addAmountPrecision(
          'Price',
          itemPrice,
          currencyId,
          currencyIdPrecision,
        );
      }
      break;
    case 'SellContract':
      assetId = payload.currencyId;
      await addFieldPrecision('price', assetId, 'Price');
      await addFieldPrecision('reservePrice', assetId, 'Reserve price');
      break;
    case 'CreateMarketplaceContract':
    case 'ConfigMarketplaceContract':
      payload.referralPercentage = addPrecision(
        payload.referralPercentage,
        percentagePrecision,
      );
      break;
    case 'WithdrawContract':
      assetId = payload?.currencyId;
      await addFieldPrecision('amount', assetId, 'Amount');
      break;
    case 'DepositContract':
      assetId = payload?.currencyId;
      await addFieldPrecision('amount', assetId, 'Amount');
    case 'SmartContract':
      if (payload.callValue) {
        for (const assetId in payload.callValue) {
          payload.callValue[assetId] = addAmountPrecision(
            'Call value',
            payload.callValue[assetId],
            assetId,
            await loadedPrecision(assetId),
          );
        }
      }

      parseSplitRoyaltiesPrecision(payload);

      break;
  }

  return payload;
};

const contractHaveKDA = (
  contract: string,
  assetTriggerType?: number | null,
  itoTriggerType?: number | null,
): boolean => {
  const contracts = [
    'TransferContract',
    'FreezeContract',
    'UnfreezeContract',
    'WithdrawContract',
    'ConfigITOContract',
    'SetITOPricesContract',
    'SellContract',
    'ITOTriggerContract',
    'DepositContract',
  ];

  if (contract === 'AssetTriggerContract' && assetTriggerType !== null) {
    return true;
  }
  if (contract === 'ITOTriggerContract' && itoTriggerType !== null) {
    return true;
  }

  return contracts.includes(contract);
};

const contractHaveBucketId = (contract: string): boolean => {
  const contracts = [
    'UnfreezeContract',
    'DelegateContract',
    'UndelegateContract',
  ];

  return contracts.includes(contract);
};

const filterByProperties = (
  assets: ICollectionList[],
  typeAssetTrigger: number,
) => {
  switch (typeAssetTrigger) {
    case 0:
      return assets.filter(item => {
        return item.properties?.canMint;
      });

    case 1:
      return assets.filter(item => {
        return item.properties?.canBurn;
      });

    case 2:
      return assets.filter(item => {
        return item.properties?.canWipe;
      });

    case 3:
      return assets.filter(item => {
        return item.properties?.canPause && !item.attributes?.isPaused;
      });

    case 4:
      return assets.filter(item => {
        return item.attributes?.isPaused;
      });

    case 5:
      return assets.filter(item => {
        return item.properties?.canChangeOwner;
      });

    case 6:
      return assets.filter(item => {
        return item.properties?.canAddRoles;
      });

    default:
      return assets;
  }
};

const showAssetIdInput = (
  contractType: string,
  typeAssetTrigger: number | null,
  assetType: string | number,
): boolean => {
  if (
    contractType === 'AssetTriggerContract' &&
    typeAssetTrigger !== null &&
    !isNaN(typeAssetTrigger)
  ) {
    const singleNFTContracts = [1, 2, 8];
    if (assetType === 'SemiFungible') {
      singleNFTContracts.push(0);
    }
    return singleNFTContracts.includes(typeAssetTrigger);
  }

  return true;
};

const getAssetsList = (
  assets: ICollectionList[],
  contractType: string,
  assetTriggerType: number | null,
  withdrawType: number | null,
  ownerAddress: string,
  type?: 'token' | 'NFT' | 'SFT',
): any[] => {
  if (type === 'NFT') {
    return assets.filter((value: ICollectionList) => {
      return value.isNFT;
    });
  } else if (type === 'token') {
    return assets.filter((value: ICollectionList) => {
      return !value.isFungible;
    });
  } else if (type === 'SFT') {
    return assets.filter((value: ICollectionList) => {
      return !value.isNFT && !value.isFungible;
    });
  }

  if (contractType === 'AssetTriggerContract' && assetTriggerType !== null) {
    const bothCollectionNFT = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12];
    const shouldNotFungible = [8];
    const shouldBeFungible = [13];

    if (bothCollectionNFT.includes(assetTriggerType)) {
      return filterByProperties(assets, assetTriggerType);
    } else if (shouldNotFungible.includes(assetTriggerType)) {
      const newAssets = assets.filter((value: ICollectionList) => {
        return !value.isFungible;
      });
      return filterByProperties(newAssets, assetTriggerType);
    } else if (shouldBeFungible.includes(assetTriggerType)) {
      const newAssets = assets.filter((value: ICollectionList) => {
        return !value.isNFT;
      });
      return filterByProperties(newAssets, assetTriggerType);
    }
  } else if (
    contractType === 'FreezeContract' ||
    contractType === 'DepositContract'
  ) {
    return assets.filter((value: ICollectionList) => {
      return !value.isNFT;
    });
  } else if (contractType === 'UnfreezeContract') {
    return assets.filter((value: ICollectionList) => {
      return !value.isNFT && value.frozenBalance !== 0;
    });
  } else if (contractType === 'WithdrawContract' && withdrawType === 0) {
    return assets.filter((value: ICollectionList) => {
      let thereIsUnfreezedBucket = false;
      let passedMinEpochs = false;

      value.buckets?.forEach((bucket: any) => {
        if (bucket.unstakedEpoch !== 4294967295) {
          thereIsUnfreezedBucket = true;
        }

        if (
          value.minEpochsToWithdraw !== undefined &&
          bucket.stakedEpoch !== value.minEpochsToWithdraw
        ) {
          passedMinEpochs = true;
        }
      });

      return thereIsUnfreezedBucket && passedMinEpochs ? value : null;
    });
  } else if (contractType === 'ConfigITOContract') {
    return assets.filter(asset => asset.ownerAddress === ownerAddress);
  } else if (contractType === 'SellContract') {
    return assets.filter((value: ICollectionList) => value.isNFT);
  }

  return assets;
};

const parsePackInfo = (values: any) => {
  if (!values.pack) {
    return;
  }

  const packs = values.pack;

  delete values.pack;

  const packInfo: {
    [key: string]: any;
  } = {};
  packs.forEach((item: any) => {
    const itemContent = {
      packs: item.packItem,
    };
    if (item.packCurrencyId) {
      packInfo[item.packCurrencyId] = itemContent;
    } else {
      packInfo['KLV'] = itemContent;
    }
  });

  values.packInfo = packInfo;
};

const parseWhitelistInfo = (values: any, defaultValue = 0) => {
  if (!values.whitelistInfo) {
    return;
  }

  const whitelist = values.whitelistInfo;

  delete values.whitelistInfo;

  const whitelistInfo: {
    [key: string]: any;
  } = {};
  whitelist.forEach((item: any) => {
    whitelistInfo[item.address] = { limit: item.limit || defaultValue };
  });

  values.whitelistInfo = whitelistInfo;
};

const parseSplitRoyalties = (values: any) => {
  if (values.royalties?.splitRoyalties === undefined) {
    return;
  }

  const splitRoyaltiesReference = values.royalties.splitRoyalties;

  delete values.royalties.splitRoyalties;

  const splitRoyalties: {
    [key: string]: any;
  } = {};

  splitRoyaltiesReference.forEach((item: any) => {
    const address = item.address;
    delete item.address;
    splitRoyalties[address] = item.royalties.splitRoyalties.splitRoyaltyValues;
  });

  values.royalties.splitRoyalties = splitRoyalties;
};

const contractsDescription = {
  TransferContract: 'Transfer assets to another wallet.',
  CreateAssetContract:
    'Create a new Coin(Fungible Token) or an NFT Collection.',
  CreateValidatorContract: 'Generate a new validator.',
  ValidatorConfigContract: 'Edit the current settings for a validator.',
  FreezeContract: 'Freeze a chosen amount of an asset or collection.',
  UnfreezeContract: 'Unfreeze a bucket of an asset or collection.',
  DelegateContract: 'Delegate a bucket to a validator.',
  UndelegateContract: 'Undelegate a bucket.',
  WithdrawContract: 'Total withdraw of the chosen asset.',
  ClaimContract: 'Claim rewards or expired market orders.',
  UnjailContract:
    'Unjails your validator, be sure to use only if the cause of the jail is already fixed.',
  AssetTriggerContract:
    'A contract setting operations over a collection of assets or an NFT.',
  SetAccountNameContract: 'Set a new name for the current account.',
  ProposalContract: 'Create a proposal to change the blockchain parameters.',
  VoteContract: 'Vote in a proposal.',
  ConfigITOContract: 'Set up an Initial Token Offering.',
  SetITOPricesContract: 'Set the prices for the Initial Token Offering.',
  BuyContract: 'Buy tokens.',
  SellContract: 'Sell tokens.',
  CreateMarketplaceContract: 'Create a new Marketplace.',
  ConfigMarketplaceContract: 'Change the parameters of a existing Marketplace.',
  CancelMarketOrderContract: 'Cancel a sell order.',
  DepositContract: 'Deposit to a KDA Pool or FPR Pool.',
  ITOTriggerContract: 'Change the parameters of an ITO.',
  UpdateAccountPermissionContract: 'Change the permissions of an account.',
  SmartContract: 'Deploy or Invoke a smart contract.',
};

// SDK mock while extension doesn't update

interface IAccountNonce {
  data: {
    firstPendingNonce: number;
    nonce: number;
    txPending: number;
  };
  error: string;
  code: string;
}
interface ITxRequest {
  type: number;
  sender: string;
  nonce: number;
  contracts: Record<string, unknown>[];
  data?: string[];
  permID?: number;
  kdaFee?: string;
}

interface IContractRequest {
  type: number;
  payload: Record<string, unknown>;
}

interface ITxOptionsRequest {
  nonce?: number;
  permID?: number;
  kdaFee?: string;
}

const getNonce = async (): Promise<IAccountNonce> => {
  const req = await fetch(
    `${window?.kleverWeb?.provider?.node}/address/${window?.kleverWeb?.address}/nonce`,
  );

  return (await req.json()) as IAccountNonce;
};

// The node answers 0 for an account that never sent, and no number at all
// when it could not read the account: only the first is a nonce.
const ownNonce = async (): Promise<number> => {
  const res = await getNonce().catch(() => null);
  const nonce: unknown = res?.data?.nonce;
  if (
    res?.error ||
    typeof nonce !== 'number' ||
    !Number.isSafeInteger(nonce) ||
    nonce < 0
  ) {
    throw new Error('Could not load the nonce of your account');
  }
  return nonce;
};

export interface ITransactionResult {
  result: ITransaction;
  txHash: string;
}

interface ITxOptionsWithSender extends ITxOptionsRequest {
  sender?: string | null;
}

const buildTransaction = async (
  contracts: IContractRequest[],
  txData?: string[],
  options?: ITxOptionsWithSender,
): Promise<ITransactionResult> => {
  if (contracts?.length === 0) {
    throw 'empty contracts';
  }

  const fistContractType = contracts[0]?.type;
  const payloads = contracts.map(contract => {
    return { ...contract.payload, contractType: contract.type };
  });

  // 0 is a real nonce (an account that never sent); only undefined means unset.
  const nonce = options?.nonce !== undefined ? options.nonce : await ownNonce();

  const permID = options?.permID || 0;

  const kdaFee = options?.kdaFee || '';

  const txBody: ITxRequest = {
    type: fistContractType,
    nonce,
    sender: options?.sender ?? window?.kleverWeb?.address ?? '',
    data: txData || [],
    permID,
    contracts: payloads,
    kdaFee,
  };

  const req = await fetch(
    `${window?.kleverWeb?.provider?.node}/transaction/send`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(txBody),
    },
  );

  const res = await req.json();
  if (res?.error) throw res?.error;

  if (!res?.data && !res?.data?.result) {
    throw 'failed to generate transaction';
  }

  return res.data;
};

export {
  buildTransaction,
  contractHaveBucketId,
  contractHaveKDA,
  contractsDescription,
  getAssetsList,
  getType,
  precisionParse,
  showAssetIdInput,
  useAssetPrecision,
};
