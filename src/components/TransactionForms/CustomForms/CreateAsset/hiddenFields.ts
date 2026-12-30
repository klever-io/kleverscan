import { isKVMAvailable } from '@/utils/kvm';
import { getNetwork } from '@/utils/networkFunctions';

interface IAssetKind {
  isFungible?: boolean;
  isNFT?: boolean;
  isSFT?: boolean;
}

export const assetKind = (type: unknown): Required<IAssetKind> => ({
  isFungible: type === 0,
  isNFT: type === 1,
  isSFT: type === 2,
});

// What the sections show for an asset type. Submit asks the same questions,
// so the value of an input that is not shown is not sent.
export const showsPrecision = ({ isNFT }: IAssetKind): boolean => !isNFT;

export const showsInitialSupply = ({ isFungible }: IAssetKind): boolean =>
  !!isFungible;

export const showsStaking = ({ isFungible }: IAssetKind): boolean =>
  !!isFungible;

export const showsApr = (
  interestType: unknown,
  isFPRAsset?: boolean,
): boolean => !interestType && !isFPRAsset;

export const showsTransferPercentage = ({ isFungible }: IAssetKind): boolean =>
  !!isFungible;

export const showsMarketRoyalties = ({ isFungible }: IAssetKind): boolean =>
  !isFungible;

export const showsRoleTransfer = (): boolean => isKVMAvailable(getNetwork());

// For the Create Asset form only: it reads the asset type from the form.
export const dropHiddenFields = (data: Record<string, any>): void => {
  const kind = assetKind(data.type);
  const royalties = data.royalties;
  const splits: any[] = Array.isArray(royalties?.splitRoyalties)
    ? royalties.splitRoyalties
    : [];

  if (!showsPrecision(kind)) delete data.precision;
  if (!showsInitialSupply(kind)) delete data.initialSupply;
  if (!showsStaking(kind)) {
    delete data.staking;
  } else if (!showsApr(data.staking?.interestType)) {
    delete data.staking?.apr;
  }
  if (!showsTransferPercentage(kind)) {
    delete data.transferPercentage;
    delete royalties?.transferPercentage;
    splits.forEach(split => delete split?.percentTransferPercentage);
  }
  if (!showsMarketRoyalties(kind)) {
    delete royalties?.marketPercentage;
    delete royalties?.marketFixed;
    splits.forEach(split => {
      delete split?.percentTransferFixed;
      delete split?.percentMarketPercentage;
      delete split?.percentMarketFixed;
    });
  }
  if (!showsRoleTransfer() && Array.isArray(data.roles)) {
    data.roles.forEach((role: any) => delete role?.hasRoleTransfer);
  }
};
