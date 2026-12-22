import { PropsWithChildren } from 'react';
import {
  InfoIcon,
  StyledTextArea,
  TooltipContainer,
  TooltipContent,
} from '@/components/TransactionForms/FormInput/styles';
import { useFees } from '@/contexts/contract/fees';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { useState } from 'react';
import {
  Chevron,
  DisclosureBody,
  DisclosureCard,
  DisclosureHeader,
} from '../AdvancedOptions/styles';
import { FieldContainer, HiddenText, InputLabel } from './styles';

const AdvancedOptionsContent: React.FC<PropsWithChildren> = () => {
  const { metadata, setMetadata } = useMulticontract();
  const { bandwidthFeeMultiplier } = useFees();
  const tooltip = `You can add metadata to your transaction. This metadata will be stored on-chain and will be publicly visible. Each byte costs ${bandwidthFeeMultiplier} KLV`;

  return (
    <DisclosureBody>
      <FieldContainer>
        <InputLabel>
          <HiddenText>Metadata</HiddenText>
          <TooltipContainer>
            <InfoIcon />
            <TooltipContent>
              <span>{tooltip}</span>
            </TooltipContent>
          </TooltipContainer>
        </InputLabel>
        <StyledTextArea
          value={metadata}
          placeholder="Optional text stored with the transaction"
          onChange={e => {
            e.preventDefault();
            setMetadata(e.target.value);
            return;
          }}
        />
      </FieldContainer>
    </DisclosureBody>
  );
};

const MetadataOptions: React.FC<PropsWithChildren> = () => {
  const [showMetadata, setShowMetadata] = useState(false);

  return (
    <DisclosureCard>
      <DisclosureHeader
        type="button"
        aria-expanded={showMetadata}
        onClick={() => setShowMetadata(!showMetadata)}
      >
        <span>Metadata</span>
        <Chevron $open={showMetadata} aria-hidden="true" />
      </DisclosureHeader>

      {showMetadata ? <AdvancedOptionsContent /> : null}
    </DisclosureCard>
  );
};

export default MetadataOptions;
