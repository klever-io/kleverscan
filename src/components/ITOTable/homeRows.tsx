// The home page's ITO section still renders through ITOTable and these row
// builders; the /ito page itself moved to components/ItoList.
import Copy from '@/components/Copy';
import AssetLogo from '@/components/Logo/AssetLogo';
import { requestITOs } from '@/services/requests/ito';
import { CenteredRow, DoubleRow } from '@/styles/common';
import { IITOResponse, IParsedITO, IRowSection } from '@/types';
import { IPackInfo } from '@/types/contracts';
import { formatAmount } from '@/utils/formatFunctions';
import { parseITOs } from '@/utils/parseValues';
import { ContainerAssetId } from '@/views/assets';
import { ProjectName } from '@/views/ito/style';
import { ParticipateButton } from '@/views/launchpad';
import Link from 'next/link';
import { NextRouter, useRouter } from 'next/router';
import { ReactNode } from 'react';
import { IoIosInfinite } from 'react-icons/io';
import { useExtension } from '@/contexts/extension';

export function getBestKLVRate(packData: IPackInfo[]): number | undefined {
  let bestKLVRate: number | undefined = undefined;
  if (packData) {
    packData.forEach(pack => {
      if (pack.key === 'KLV') {
        pack.packs.forEach(p => {
          const rate = p.price;
          if (!bestKLVRate || rate < bestKLVRate) {
            bestKLVRate = rate;
          }
        });
      }
    });
  }
  return bestKLVRate;
}

export const requestITOSQuery = async (
  page: number,
  limit: number,
  router: NextRouter,
): Promise<IITOResponse> => {
  const dataITOs = await requestITOs(router, page, limit);
  await parseITOs(dataITOs.data.itos);
  return dataITOs;
};

interface ViewAssetButtonProps {
  assetId: string;
  reference?: string;
}

export const ViewAssetButton: React.FC<ViewAssetButtonProps> = ({
  assetId,
  reference,
}) => {
  const router = useRouter();
  return (
    <ParticipateButton
      onClick={() =>
        router.push(
          `/asset/${assetId}${reference ? `?reference=${reference}` : ''}`,
        )
      }
      secondary={true}
    >
      View Asset
    </ParticipateButton>
  );
};

interface ParticipateCellProps {
  asset: IParsedITO;
  reference?: string;
  setITO: (asset: IParsedITO) => void;
  setOpenParticipateModal: (open: boolean) => void;
}

/**
 * A real component rather than logic in the row closure: it reads the wallet
 * context, and the tables call `element` as a plain function, where a hook
 * would break the rules of hooks.
 */
const ParticipateCell: React.FC<ParticipateCellProps> = ({
  asset,
  reference,
  setITO,
  setOpenParticipateModal,
}) => {
  const { walletAddress } = useExtension();
  const { assetId, whitelistInfo } = asset;
  const isParticipateEnabled =
    !whitelistInfo ||
    (walletAddress &&
      whitelistInfo.some(info => info.address === walletAddress));
  return isParticipateEnabled ? (
    <ParticipateButton
      onClick={() => {
        setITO(asset);
        setOpenParticipateModal(true);
      }}
    >
      Participate
    </ParticipateButton>
  ) : (
    <ViewAssetButton assetId={assetId} reference={reference} />
  );
};

export const getITOrowSections =
  (
    setITO: (asset: IParsedITO) => void,
    setOpenParticipateModal: (open: boolean) => void,
    reference?: string,
  ) =>
  (asset: IParsedITO): IRowSection[] => {
    const {
      ticker,
      name,
      logo,
      assetId,
      assetType,
      precision,
      verified,
      maxAmount,
      mintedAmount,
      packData,
      startTime,
      endTime,
      whitelistStartTime,
      whitelistEndTime,
    } = asset;

    const bestKLVRate = getBestKLVRate(packData);

    const access = Date.now() < whitelistEndTime ? 'Whitelist Only' : 'Public';

    const renderTotalAmount = (): ReactNode => {
      return (
        <strong>
          {!(maxAmount === 0 || Number.isNaN(maxAmount)) ? (
            formatAmount(maxAmount)
          ) : (
            <IoIosInfinite />
          )}
        </strong>
      );
    };
    const renderSoldAmount = (): ReactNode => {
      return (
        <strong>
          {mintedAmount && mintedAmount !== 0 ? formatAmount(mintedAmount) : 0}
        </strong>
      );
    };

    const sections: IRowSection[] = [
      {
        element: props => (
          <Link
            href={`/asset/${assetId}${reference ? `?reference=${reference}` : ''}`}
          >
            <AssetLogo
              logo={logo}
              ticker={ticker}
              name={name}
              verified={verified}
            />
          </Link>
        ),
        span: 1,
      },
      {
        element: props => (
          <Link
            href={`/asset/${assetId}${reference ? `?reference=${reference}` : ''}`}
            style={{ overflow: 'hidden' }}
          >
            {name}
          </Link>
        ),
        span: 1,
      },
      {
        element: props => (
          <ContainerAssetId>
            <Link
              href={`/asset/${assetId}${reference ? `?reference=${reference}` : ''}`}
              legacyBehavior
            >
              {assetId}
            </Link>
            <Copy info="Asset ID" data={assetId} svgSize={18} />
          </ContainerAssetId>
        ),
        span: 1,
      },
      {
        element: props => (
          <span>
            {bestKLVRate || '- -'}
            {bestKLVRate && ' KLV'}
          </span>
        ),
        span: 1,
      },
      { element: props => <span>{assetType}</span>, span: 1 },
      {
        element: props => (
          <strong>
            {renderSoldAmount()} {ticker}
          </strong>
        ),
        span: 1,
      },
      {
        element: props => (
          <strong>
            {renderTotalAmount()} {ticker}
          </strong>
        ),
        span: 1,
      },
      {
        element: props => <span>{access}</span>,
        span: 1,
      },
      {
        element: () => (
          <ParticipateCell
            asset={asset}
            reference={reference}
            setITO={setITO}
            setOpenParticipateModal={setOpenParticipateModal}
          />
        ),
        span: 2,
      },
    ];

    return sections;
  };

export const getITOTabletRowSections =
  (
    setITO: (asset: IParsedITO) => void,
    setOpenParticipateModal: (open: boolean) => void,
    reference?: string,
  ) =>
  (asset: IParsedITO): IRowSection[] => {
    const {
      ticker,
      name,
      logo,
      assetId,
      assetType,
      precision,
      verified,
      maxAmount,
      mintedAmount,
      packData,
      startTime,
      endTime,
      whitelistStartTime,
      whitelistEndTime,
    } = asset;

    const bestKLVRate = getBestKLVRate(packData);

    const access = Date.now() < whitelistEndTime ? 'Whitelist Only' : 'Public';

    const renderTotalAmount = (): ReactNode => {
      return (
        <strong>
          {!(maxAmount === 0 || Number.isNaN(maxAmount)) ? (
            formatAmount(maxAmount)
          ) : (
            <IoIosInfinite />
          )}
        </strong>
      );
    };
    const renderSoldAmount = (): ReactNode => {
      return (
        <strong>
          {mintedAmount && mintedAmount !== 0 ? formatAmount(mintedAmount) : 0}
        </strong>
      );
    };

    const sections: IRowSection[] = [
      {
        element: props => (
          <CenteredRow>
            <Link
              href={`/asset/${assetId}${reference ? `?reference=${reference}` : ''}`}
            >
              <AssetLogo
                logo={logo}
                ticker={ticker}
                name={name}
                verified={verified}
                size={36}
              />
            </Link>
            <DoubleRow>
              <Link
                href={`/asset/${assetId}${reference ? `?reference=${reference}` : ''}`}
                legacyBehavior
              >
                <ProjectName style={{ overflow: 'hidden' }}>{name}</ProjectName>
              </Link>
              <ContainerAssetId>
                <Link
                  href={`/asset/${assetId}${reference ? `?reference=${reference}` : ''}`}
                  legacyBehavior
                >
                  {assetId}
                </Link>
                <Copy info="Asset ID" data={assetId} svgSize={18} />
              </ContainerAssetId>
            </DoubleRow>
          </CenteredRow>
        ),
        span: 2,
      },
      { element: props => <span>{assetType}</span>, span: 1 },
      {
        element: props => <span>{access}</span>,
        span: 1,
      },
      {
        element: props => (
          <DoubleRow>
            <span>
              {bestKLVRate || '- -'}
              {bestKLVRate && ' KLV'}
            </span>
            <br />
          </DoubleRow>
        ),
        span: 1,
      },
      {
        element: props => (
          <DoubleRow>
            <strong>
              {renderSoldAmount()} {ticker}
            </strong>
            <strong>
              {renderTotalAmount()} {ticker}
            </strong>
          </DoubleRow>
        ),
        span: 1,
      },
      {
        element: () => (
          <ParticipateCell
            asset={asset}
            reference={reference}
            setITO={setITO}
            setOpenParticipateModal={setOpenParticipateModal}
          />
        ),
        span: 2,
      },
    ];

    return sections;
  };

export const ITOheaders = [
  '',
  'Project Name',
  'ID',
  'Best KLV Rate',
  'Type',
  'Sold',
  'Total',
  'Access',
  '',
];
export const ITOTabletheaders = [
  '',
  'Type',
  'Access',
  'Best KLV Rate',
  'Sold/Total',
  '',
];
