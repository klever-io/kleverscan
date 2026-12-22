import { useTranslation } from 'next-i18next';
import React, { useState } from 'react';
import { FiMinus, FiPlus } from 'react-icons/fi';
import {
  ActionPillLink,
  FaqAnswer,
  FaqCard,
  FaqItem,
  FaqQuestion,
  FaqToggle,
  InfoActions,
  InfoBand,
  InfoBandText,
  InfoCard,
  InfoCardTitle,
  InfoGrid,
  InfoHeading,
  InfoLead,
  InfoLink,
  InfoSection,
  InfoText,
} from './styles';

const GUIDES = [
  {
    key: 'WhatIs',
    href: 'https://forum.klever.org/t/understanding-initial-token-offerings-itos-a-comprehensive-guide/1049',
  },
  {
    key: 'Why',
    href: 'https://forum.klever.org/t/unleash-your-potential-launch-your-ito-on-kleverchain/1050',
  },
  {
    key: 'How',
    href: 'https://forum.klever.org/t/how-to-create-your-initial-token-offering-ito-on-kleverchain-using-kleverscan/36',
  },
];

const STORES = [
  {
    key: 'AppStore',
    href: 'https://apps.apple.com/tt/app/klever-wallet/id1615064243',
  },
  {
    key: 'GooglePlay',
    href: 'https://play.google.com/store/apps/details?id=finance.klever.bitcoin.wallet',
  },
  {
    key: 'WebStore',
    href: 'https://chromewebstore.google.com/detail/klever-wallet/ifclboecfhkjbpmhgehodcjpciihhmif',
  },
];

const FAQ_KEYS = ['WhatIs', 'Why', 'Types', 'Risks', 'Prepare'];

const ItoInfoBlocks: React.FC = () => {
  const { t } = useTranslation(['itos']);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <InfoSection aria-labelledby="ito-launch-heading">
        <div>
          <InfoHeading id="ito-launch-heading">
            {t('itos:Info.LaunchTitle')}
          </InfoHeading>
          <InfoLead>{t('itos:Info.LaunchLead')}</InfoLead>
        </div>
        <InfoGrid>
          {GUIDES.map(guide => (
            <InfoCard as="div" key={guide.key}>
              <InfoCardTitle>
                {t(`itos:Info.Guides.${guide.key}.Title`)}
              </InfoCardTitle>
              <InfoText>{t(`itos:Info.Guides.${guide.key}.Text`)}</InfoText>
              <InfoLink
                href={guide.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t(`itos:Info.Guides.${guide.key}.Link`)} ›
              </InfoLink>
            </InfoCard>
          ))}
        </InfoGrid>
        <InfoBand as="div">
          <InfoBandText>
            <InfoCardTitle>{t('itos:Info.StartTitle')}</InfoCardTitle>
            <InfoText>{t('itos:Info.StartText')}</InfoText>
          </InfoBandText>
          <InfoActions>
            <ActionPillLink
              href="/create-transaction?contract=ConfigITOContract"
              data-testid="ito-configure"
            >
              {t('itos:Info.Configure')}
            </ActionPillLink>
            <ActionPillLink
              href="/create-transaction?contract=CreateAssetContract"
              $secondary
            >
              {t('itos:Info.CreateAsset')}
            </ActionPillLink>
          </InfoActions>
        </InfoBand>
      </InfoSection>

      <InfoSection aria-labelledby="ito-faq-heading">
        <InfoHeading id="ito-faq-heading">{t('itos:Faq.Title')}</InfoHeading>
        <FaqCard as="div">
          {FAQ_KEYS.map(key => {
            const expanded = open === key;
            return (
              <FaqItem key={key}>
                <FaqQuestion>
                  <FaqToggle
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={`ito-faq-${key}`}
                    onClick={() => setOpen(expanded ? null : key)}
                  >
                    {t(`itos:Faq.${key}.Question`)}
                    {expanded ? (
                      <FiMinus size={18} aria-hidden="true" />
                    ) : (
                      <FiPlus size={18} aria-hidden="true" />
                    )}
                  </FaqToggle>
                </FaqQuestion>
                {expanded && (
                  <FaqAnswer id={`ito-faq-${key}`}>
                    <InfoText>{t(`itos:Faq.${key}.Answer`)}</InfoText>
                  </FaqAnswer>
                )}
              </FaqItem>
            );
          })}
        </FaqCard>
        <InfoBand as="div">
          <InfoBandText>
            <InfoCardTitle>{t('itos:Info.WalletTitle')}</InfoCardTitle>
            <InfoText>{t('itos:Info.WalletText')}</InfoText>
          </InfoBandText>
          <InfoActions>
            {STORES.map(store => (
              <ActionPillLink
                key={store.key}
                href={store.href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                $secondary
              >
                {t(`itos:Info.Stores.${store.key}`)}
              </ActionPillLink>
            ))}
          </InfoActions>
        </InfoBand>
      </InfoSection>
    </>
  );
};

export default ItoInfoBlocks;
