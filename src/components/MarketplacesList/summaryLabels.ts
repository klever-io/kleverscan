import { useTranslation } from 'next-i18next';

export const useSummaryLabels = () => {
  const { t } = useTranslation(['marketPlaces']);
  return {
    aria: t('marketPlaces:List.SummaryAria', {
      defaultValue: 'Marketplace statistics',
    }),
    marketplaces: t('marketPlaces:List.Marketplaces', {
      defaultValue: 'Marketplaces',
    }),
    marketplacesSub: t('marketPlaces:List.MarketplacesSub', {
      defaultValue: 'registered on KleverChain',
    }),
    activeListings: t('marketPlaces:List.ActiveListings', {
      defaultValue: 'Active listings',
    }),
    activeListingsSub: t('marketPlaces:List.ActiveListingsSub', {
      defaultValue: 'open orders across all marketplaces',
    }),
  };
};
