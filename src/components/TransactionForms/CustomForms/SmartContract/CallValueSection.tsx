import { useRouter } from 'next/router';
import React, { PropsWithChildren, useEffect } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import RemoveButton from '../../RemoveButton';
import FormInput from '../../FormInput';
import {
  ErrorMessage,
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../../FormInput/styles';
import { NamedKDASelect } from '../../KDASelect/Named';
import {
  ButtonContainer,
  FlatPicker,
  FormSection,
  SectionTitle,
} from '../../styles';
import { removeWrapper } from '../utils';
import { smartContractTooltips as tooltip } from '../utils/tooltips';
import { DUPLICATE_TOKEN_ERROR, isDuplicateToken } from './callValue';

interface IAllowedAssets {
  allowedAssets?: string[];
}

export const CallValueSection: React.FC<PropsWithChildren<IAllowedAssets>> = ({
  allowedAssets,
}) => {
  const { control, getValues } = useFormContext<any>();
  const router = useRouter();
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'callValue',
  });
  // watch() misses a change under a name written with brackets.
  const rows: unknown = useWatch({ control, name: 'callValue' });

  useEffect(() => {
    if (allowedAssets) {
      replace([{}]);
    }
  }, [allowedAssets]);

  return (
    <FormSection inner>
      <SectionTitle>
        <span>Tokens to Send</span>
        <TooltipContainer>
          <InfoIcon size={13} />
          <TooltipContent>
            <span>{tooltip.callValue.title}</span>
          </TooltipContent>
        </TooltipContainer>
      </SectionTitle>
      {fields.map((field, index) => (
        <FormSection key={field.id} inner>
          <SectionTitle>
            <RemoveButton
              label={`Remove Token ${index + 1}`}
              onClick={() =>
                removeWrapper({ index, remove, getValues, router })
              }
            />
            Token {index + 1}
          </SectionTitle>

          <FlatPicker>
            <NamedKDASelect
              name={`callValue[${index}].label`}
              allowedAssets={allowedAssets}
            />
          </FlatPicker>
          {isDuplicateToken(rows, index) && (
            <ErrorMessage>{DUPLICATE_TOKEN_ERROR}</ErrorMessage>
          )}
          <FormInput
            name={`callValue[${index}].amount`}
            title={`Amount`}
            type="number"
            tooltip={tooltip.callValue.value}
            required
          />
        </FormSection>
      ))}
      <ButtonContainer type="button" onClick={() => append({})}>
        Add Token
      </ButtonContainer>
    </FormSection>
  );
};
