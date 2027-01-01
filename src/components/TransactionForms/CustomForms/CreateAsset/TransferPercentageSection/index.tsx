import FormInput from '@/components/TransactionForms/FormInput';
import {
  FormSection,
  SectionTitle,
} from '@/components/TransactionForms/styles';
import { useRouter } from 'next/router';
import { PropsWithChildren, useEffect } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import RemoveButton from '../../../RemoveButton';
import {
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../../../FormInput/styles';
import { ButtonContainer } from '../../../styles';
import { percentageProps, removeWrapper } from '../../utils';
import { assetsTooltip as tooltip } from '../../utils/tooltips';

interface IPrecisionProps {
  precision: number;
}

export const TransferPercentageSection: React.FC<
  PropsWithChildren<IPrecisionProps>
> = ({ precision }) => {
  const { control, trigger, getValues, setValue, watch } =
    useFormContext<any>();
  const router = useRouter();
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'transferPercentage',
  });

  // A reset of the host form drops the list under these rows and leaves the
  // rows on screen: put back, Add and Remove start from what is shown.
  const list = watch('transferPercentage');
  useEffect(() => {
    if (!Array.isArray(list) && fields.length > 0) {
      setValue(
        'transferPercentage',
        fields.map(() => ({})),
      );
    }
  }, [list, fields.length]);

  useEffect(() => {
    trigger('royalties.transferPercentage');
  }, [precision, trigger]);

  return (
    <FormSection inner>
      <SectionTitle>
        <span>Transfer Percentage</span>
        <TooltipContainer>
          <InfoIcon size={13} />
          <TooltipContent>
            <span>{tooltip.royalties.transferPercentage.title}</span>
          </TooltipContent>
        </TooltipContainer>
      </SectionTitle>
      {fields.map((field, index) => (
        <FormSection key={field.id} inner>
          <SectionTitle>
            <RemoveButton
              label={`Remove Transfer percentage ${index + 1}`}
              onClick={() => {
                // The values live under royalties, apart from the rows: left
                // alone they stay in place and the last row goes instead.
                const rows = getValues('royalties.transferPercentage');
                if (Array.isArray(rows)) {
                  setValue(
                    'royalties.transferPercentage',
                    rows.filter((_, row) => row !== index),
                  );
                }
                removeWrapper({ index, remove, getValues, router });
              }}
            />
            Transfer Percentage {index + 1}
          </SectionTitle>
          <FormInput
            name={`royalties.transferPercentage[${index}].amount`}
            title={`Amount`}
            type="number"
            tooltip={tooltip.royalties.transferPercentage.amount}
            precision={precision}
            required
          />
          <FormInput
            name={`royalties.transferPercentage[${index}].percentage`}
            title={`Percentage`}
            type="number"
            tooltip={tooltip.royalties.transferPercentage.percentage}
            {...percentageProps}
            required
          />
        </FormSection>
      ))}
      <ButtonContainer type="button" onClick={() => append({})}>
        Add
      </ButtonContainer>
    </FormSection>
  );
};
