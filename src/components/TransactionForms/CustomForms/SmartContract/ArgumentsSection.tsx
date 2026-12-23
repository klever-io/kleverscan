import { ABIType, RUST_TYPES_WITH_OPTION } from '@/types/contracts';
import { getJSType } from '@klever/connect-contracts';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, useEffect, useRef, useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { HiTrash } from 'react-icons/hi';
import { ABIFunctionArguments } from '.';
import FormInput from '../../FormInput';
import {
  InfoIcon,
  TooltipContainer,
  TooltipContent,
} from '../../FormInput/styles';
import {
  ButtonContainer,
  FormSection,
  SectionTitle,
  SelectContainer,
} from '../../styles';
import { removeWrapper } from '../utils';
import {
  BYTES_HINT,
  BYTES_PLACEHOLDER,
  isBytesArgument,
  NESTED_BYTES_HINT,
  nestedBytesType,
  validateBytes,
  validateNestedBytes,
} from './bytesArgument';
import {
  structArgumentName,
  structListName,
  validateStructArgument,
  validateStructListArgument,
} from './structArgument';
import { smartContractTooltips as tooltip } from '../utils/tooltips';

const ReactSelect = dynamic(() => import('react-select'), {
  ssr: false,
  loading: () => null,
});

interface IArguments {
  arguments?: ABIFunctionArguments;
  types?: Record<string, ABIType>;
  handleInputChange: (e: React.FocusEvent<HTMLInputElement>) => void;
  hasAbi?: boolean;
}

const getInitialValue = (
  rawType: string,
  types?: Record<string, ABIType>,
  inner = false,
) => {
  const type = getJSType(rawType);
  if (type === 'number') {
    return inner ? 0 : NaN;
  }
  if (type === 'checkbox') {
    return false;
  }
  if (type === 'array' || type === 'variadic') {
    return [];
  }

  if (type === 'object') {
    if (!types) {
      return '';
    }
    const struct = types[rawType];
    const initialObjectValue: Record<string, any> = {};

    Object.entries(struct?.fields || []).forEach(([key, v]) => {
      const initialValue = getInitialValue(v.type, types, true);
      initialObjectValue[v.name] = initialValue;
    });

    return JSON.stringify(initialObjectValue, null, 2);
  }
  return '';
};

export const ArgumentsSection: React.FC<PropsWithChildren<IArguments>> = ({
  arguments: args,
  types,
  handleInputChange,
  hasAbi = false,
}) => {
  const [isVariadic, setIsVariadic] = useState(false);
  const [argument, setArgument] = useState({});
  const prevArgsRef = useRef<string | undefined>(undefined);
  const { control, getValues, watch } = useFormContext<any>();
  const router = useRouter();
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'arguments',
  });

  useEffect(() => {
    if (!args) return;
    const argsKey = JSON.stringify(args);
    if (argsKey === prevArgsRef.current) return;
    prevArgsRef.current = argsKey;

    const replaceArguments = Object.keys(args).map(key => {
      const rawType = args[key].raw_type;
      const type = getJSType(rawType || '');
      const arg = {
        name: key,
        type: args[key].type,
        raw_type: args[key].raw_type,
        value: getInitialValue(args[key].raw_type, types),
        required: type !== 'checkbox' && args[key].required,
        options: types?.[args[key].raw_type]?.variants?.map(variant => {
          return {
            label: variant.name,
            value: variant.discriminant,
          };
        }),
      };
      if (type === 'variadic') {
        setIsVariadic(true);
        setArgument(arg);
      }
      return arg;
    });
    replace(replaceArguments);
    handleInputChange({} as any);
  }, [args]);

  return (
    <FormSection inner>
      <SectionTitle>
        <span>Arguments</span>
        <TooltipContainer>
          <InfoIcon size={13} />
          <TooltipContent>
            <span>{tooltip.arguments.title}</span>
          </TooltipContent>
        </TooltipContainer>
      </SectionTitle>
      {fields.map((field: any, index) => {
        let placeholder = '';

        switch (field.type) {
          case 'text':
            placeholder = 'E.g. some text';
            break;
          case 'number':
            placeholder = 'E.g. 01';
            break;
          case 'variadic':
          case 'array':
            placeholder = 'E.g. ["value1", "value2"]';
            break;
          case 'object':
            break;
        }

        const name = `arguments[${index}].value`;
        const isBytes = isBytesArgument(field.raw_type);
        if (isBytes) placeholder = BYTES_PLACEHOLDER;
        // Without an ABI the encoder reads no list or struct, so no rule.
        const structName = hasAbi
          ? structArgumentName(field.raw_type, types)
          : undefined;
        const nestedType = hasAbi
          ? nestedBytesType(
              structName ?? field.raw_type,
              types,
              structName ? 'struct' : field.type,
            )
          : undefined;
        const listName = hasAbi
          ? structListName(field.raw_type, types, field.type)
          : undefined;

        const inputType = field.type === 'enum' ? 'dropdown' : field.type;

        const canDelete = !hasAbi || field.type === 'variadic';

        return (
          <FormSection key={field.id} inner>
            <SectionTitle>
              {canDelete && (
                <HiTrash
                  onClick={() =>
                    removeWrapper({ index, remove, getValues, router })
                  }
                />
              )}
              Argument {index + 1}
            </SectionTitle>
            <FormInput
              name={name}
              title={
                field.name
                  ? `${field.name} (${field.type})`
                  : `Value ${index + 1} (${field.type})`
              }
              dynamicInitialValue={field.value}
              customOnChange={handleInputChange}
              type={inputType}
              placeholder={placeholder}
              tooltip={tooltip.arguments.value}
              required={field.required}
              toggleOptions={['False', 'True']}
              options={field?.options}
              canBeNaN
              helperText={
                isBytes ? BYTES_HINT : nestedType && NESTED_BYTES_HINT
              }
              propsValidate={
                isBytes
                  ? () => validateBytes(getValues(name))
                  : structName || nestedType || listName
                    ? () => {
                        const value = getValues(name);
                        // In this order: JSON object, fields, encoding, bytes.
                        const problem = [
                          validateStructArgument(value, structName, types),
                          validateStructListArgument(
                            value,
                            field.raw_type,
                            types,
                            field.type,
                          ),
                        ].find(result => result !== true);
                        return (
                          problem ??
                          validateNestedBytes(value, nestedType, types)
                        );
                      }
                    : undefined
              }
            />
          </FormSection>
        );
      })}
      {args === undefined && (
        <SelectContainer>
          <ReactSelect
            classNamePrefix="react-select"
            onChange={(newValue: any) => {
              if (newValue?.value) {
                append({
                  type: getJSType(newValue.value),
                  raw_type: newValue.value,
                  value: getInitialValue(newValue.value, types),
                });
              }
            }}
            value={null}
            options={RUST_TYPES_WITH_OPTION.map(type => ({
              label: `${type} (${getJSType(type)})`,
              value: type,
            }))}
            placeholder="Add Argument"
          />
        </SelectContainer>
      )}
      {isVariadic && (
        <ButtonContainer type="button" onClick={() => append(argument || {})}>
          Add Argument
        </ButtonContainer>
      )}
    </FormSection>
  );
};
