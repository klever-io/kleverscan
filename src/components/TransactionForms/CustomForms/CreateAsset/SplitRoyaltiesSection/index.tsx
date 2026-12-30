import FormInput from '@/components/TransactionForms/FormInput';
import {
  FormSection,
  SectionTitle,
} from '@/components/TransactionForms/styles';
import { useRouter } from 'next/router';
import { PropsWithChildren } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import RemoveButton from '../../../RemoveButton';
import { ISectionProps } from '..';
import {
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../../../FormInput/styles';
import { ButtonContainer } from '../../../styles';
import { percentageProps, removeWrapper } from '../../utils';
import { ADDRESS_TAKEN, useUniqueRowKeys } from '../../utils/uniqueRows';
import { assetsTooltip as tooltip } from '../../utils/tooltips';
import { showsMarketRoyalties, showsTransferPercentage } from '../hiddenFields';

// For the percentages that are text inputs: "4,5" is no number to the node,
// and guessing 4.5 would send what was not typed.
const plainNumber = (value: unknown): true | string => {
  if (value === undefined || value === null || value === '') return true;
  const text = String(value).trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return 'Only numbers allowed';
  if ((text.split('.')[1] || '').length > 2)
    return 'Maximum 2 decimals allowed';
  return Number(text) <= 100 ? true : 'Maximum value is 100';
};

export const SplitRoyaltiesSection: React.FC<
  PropsWithChildren<ISectionProps>
> = ({ isFungible }) => {
  const { control, getValues } = useFormContext<any>();
  const router = useRouter();
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'royalties.splitRoyalties',
  });
  const addressRule = useUniqueRowKeys(
    'royalties.splitRoyalties',
    'address',
    ADDRESS_TAKEN,
  );
  const numberRule = (name: string) => () => plainNumber(getValues(name));
  return (
    <FormSection inner>
      <SectionTitle>
        <span>Split Royalties</span>
        <TooltipContainer>
          <InfoIcon size={13} />
          <TooltipContent>
            <span>{tooltip.royalties.splitRoyalties.title}</span>
          </TooltipContent>
        </TooltipContainer>
      </SectionTitle>
      {fields.map((field, index) => (
        <FormSection key={field.id} inner>
          <SectionTitle>
            <RemoveButton
              label={`Remove split royalty ${index + 1}`}
              onClick={() => {
                removeWrapper({ index, remove, getValues, router });
              }}
            />
            Split Royalties {index + 1}
          </SectionTitle>
          <FormInput
            name={`royalties.splitRoyalties[${index}].address`}
            title={`Address`}
            span={2}
            tooltip={tooltip.royalties.splitRoyalties.address}
            propsValidate={() => addressRule(index)}
            required
          />
          {showsTransferPercentage({ isFungible }) && (
            <FormInput
              name={`royalties.splitRoyalties[${index}].percentTransferPercentage`}
              title={`Percentage over Transfer Percentage`}
              type="number"
              tooltip={
                tooltip.royalties.splitRoyalties.percentTransferPercentage
              }
              {...percentageProps}
            />
          )}
          {showsMarketRoyalties({ isFungible }) && (
            <FormInput
              name={`royalties.splitRoyalties[${index}].percentTransferFixed`}
              title={`Percentage over Transfer Fixed`}
              type="number"
              tooltip={tooltip.royalties.splitRoyalties.percentTransferFixed}
              {...percentageProps}
            />
          )}
          {showsMarketRoyalties({ isFungible }) && (
            <FormInput
              name={`royalties.splitRoyalties[${index}].percentMarketPercentage`}
              propsValidate={numberRule(
                `royalties.splitRoyalties[${index}].percentMarketPercentage`,
              )}
              title={`Percentage over Market Percentage`}
              tooltip={tooltip.royalties.splitRoyalties.percentMarketPercentage}
              {...percentageProps}
            />
          )}
          {showsMarketRoyalties({ isFungible }) && (
            <FormInput
              name={`royalties.splitRoyalties[${index}].percentMarketFixed`}
              propsValidate={numberRule(
                `royalties.splitRoyalties[${index}].percentMarketFixed`,
              )}
              title={`Percentage over Market Fixed`}
              tooltip={tooltip.royalties.splitRoyalties.percentMarketFixed}
              {...percentageProps}
            />
          )}
          <FormInput
            name={`royalties.splitRoyalties[${index}].percentITOPercentage`}
            propsValidate={numberRule(
              `royalties.splitRoyalties[${index}].percentITOPercentage`,
            )}
            title={`Percentage over ITO Percentage`}
            tooltip={tooltip.royalties.splitRoyalties.percentITOPercentage}
            {...percentageProps}
          />
          <FormInput
            name={`royalties.splitRoyalties[${index}].percentITOFixed`}
            propsValidate={numberRule(
              `royalties.splitRoyalties[${index}].percentITOFixed`,
            )}
            title={`Percentage over ITO Fixed`}
            tooltip={tooltip.royalties.splitRoyalties.percentItoFixed}
            {...percentageProps}
          />
        </FormSection>
      ))}
      <ButtonContainer type="button" onClick={() => append({})}>
        Add
      </ButtonContainer>
    </FormSection>
  );
};
