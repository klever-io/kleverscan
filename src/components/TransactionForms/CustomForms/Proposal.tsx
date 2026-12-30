import { PropsWithChildren } from 'react';
import { getParamsList } from '@/services/requests/proposals';
import { IParamList } from '@/types';
import { useRouter } from 'next/router';
import React, { useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import RemoveButton from '../RemoveButton';
import { useQuery } from '@tanstack/react-query';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import {
  ErrorMessage,
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../FormInput/styles';
import {
  ButtonContainer,
  FormBody,
  FormSection,
  SectionTitle,
} from '../styles';
import { removeWrapper } from './utils';
import { PARAMETER_TAKEN, useUniqueRowKeys } from './utils/uniqueRows';

export const PARAMETER_MISSING = 'Add at least one parameter';

type FormData = {
  description: string;
  epochsDuration: number;
  parameters: { [key: number]: string };
};

const parseProposal = (data: any): void => {
  if (data.parameters === undefined) {
    return;
  }

  const parametersReference = data.parameters;

  delete data.parameters;

  if (parametersReference.length === 0) return;

  const parameters: {
    [key: string]: string;
  } = {};

  parametersReference.forEach((item: any) => {
    const label = item.label;
    parameters[label] = item.value;
  });

  data.parameters = parameters;
};

const Proposal: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit } = useFormContext<FormData>();

  const { data: paramsList } = useQuery({
    queryKey: ['paramsList'],
    queryFn: getParamsList,
  });

  const [refused, setRefused] = useState(false);

  const onSubmit = async (data: FormData) => {
    // Still the list of rows here. Without one the proposal changes nothing.
    if (!Array.isArray(data.parameters) || data.parameters.length === 0) {
      setRefused(true);
      return;
    }
    parseProposal(data);
    await handleFormSubmit(data);
  };

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <FormSection>
        <FormInput
          name="description"
          title="Description"
          type="textarea"
          span={2}
          tooltip="Outline of the proposal"
        />
        <FormInput
          name="epochsDuration"
          title="Epochs Duration"
          type="number"
          span={2}
          max={paramsList?.[34]?.currentValue || 40}
          tooltip={`Number of epochs the proposal will be active, each epoch lasts 6 hours. Maximum ${
            paramsList?.[34]?.currentValue || 40
          } epochs`}
          required
        />
      </FormSection>
      <ParametersSection paramsList={paramsList} missing={refused} />
    </FormBody>
  );
};

interface IParametersProps {
  paramsList?: IParamList[];
  missing?: boolean;
}

export const ParametersSection: React.FC<
  PropsWithChildren<IParametersProps>
> = ({ paramsList = [], missing }) => {
  const { control, getValues } = useFormContext<any>();
  const router = useRouter();

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'parameters',
  });
  const parameterRule = useUniqueRowKeys(
    'parameters',
    'label',
    PARAMETER_TAKEN,
  );
  return (
    <FormSection>
      <SectionTitle>
        <span>Parameters</span>
        <TooltipContainer>
          <InfoIcon size={13} />
          <TooltipContent>
            <span>
              Which network parameters the proposal is aiming to change
            </span>
          </TooltipContent>
        </TooltipContainer>
      </SectionTitle>
      {fields.map((field, index) => (
        <FormSection key={field.id} inner>
          <SectionTitle>
            <RemoveButton
              label={`Remove Parameter ${index + 1}`}
              onClick={() =>
                removeWrapper({ index, remove, getValues, router })
              }
            />
            Parameter {index + 1}
          </SectionTitle>
          <FormInput
            name={`parameters[${index}].label`}
            title={`Parameter`}
            type="dropdown"
            options={paramsList}
            propsValidate={() => parameterRule(index)}
            required
          />
          <FormInput
            name={`parameters[${index}].value`}
            title={`Proposed Value`}
          />
        </FormSection>
      ))}
      {missing && fields.length === 0 && (
        <ErrorMessage role="alert">{PARAMETER_MISSING}</ErrorMessage>
      )}
      <ButtonContainer type="button" onClick={() => append({})}>
        Add Parameter
      </ButtonContainer>
    </FormSection>
  );
};

export default Proposal;
