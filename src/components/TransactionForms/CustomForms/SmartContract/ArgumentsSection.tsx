import { ABIType, RUST_TYPES_WITH_OPTION } from '@/types/contracts';
import { getJSType } from '@klever/connect-contracts';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, useEffect, useRef, useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { ABIFunctionArguments, argumentFails, argumentKind } from '.';
import FormInput from '../../FormInput';
import RemoveButton from '../../RemoveButton';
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
  integerInputMin,
  isIntegerType,
  isWideIntegerArgument,
  validateIntegerArgument,
} from './integerArgument';
import {
  BOOL_CHOICES,
  drawnArgumentType,
  EMPTY_OPTION_HINT,
  isOptionalBool,
  isOptionalText,
  isVariadicArgument,
  validateAddressArgument,
} from './scalarArgument';
import {
  structArgumentName,
  validateEnumArgument,
  validateListArgument,
  validateStructArgument,
  validateStructListArgument,
  validateTokenTypeArgument,
  validateVariadicArgument,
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
  // A bool that can be left out starts as no value, not as false.
  if (!inner && isOptionalBool(rawType)) return '';
  if (type === 'number') {
    // A wide integer is drawn as text, which would show NaN.
    if (!inner && isWideIntegerArgument(rawType)) return '';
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

// What an untouched input holds: no text, no number, or the list it starts as.
const isUntouched = (value: unknown): boolean =>
  value === '' ||
  value === undefined ||
  value === null ||
  (typeof value === 'number' && isNaN(value)) ||
  (Array.isArray(value) && value.length === 0);

const rowsOf = (args: ABIFunctionArguments, types?: Record<string, ABIType>) =>
  Object.keys(args).map(key => {
    const rawType = args[key].raw_type;
    const type = getJSType(rawType || '');
    // An enum keeps its variants under one Option< as well.
    const enumName = rawType?.match(/^Option<(.*)>$/)?.[1] ?? rawType;
    return {
      name: key,
      type: args[key].type,
      raw_type: rawType,
      value: getInitialValue(rawType, types),
      // A variadic of no values, or an optional left out, is a call without.
      required:
        type !== 'checkbox' &&
        !isVariadicArgument(rawType) &&
        args[key].required,
      options: types?.[enumName]?.variants?.map(variant => {
        return {
          label: variant.name,
          value: variant.discriminant,
        };
      }),
    };
  });

export const ArgumentsSection: React.FC<PropsWithChildren<IArguments>> = ({
  arguments: args,
  types,
  handleInputChange,
  hasAbi = false,
}) => {
  const [variadic, setVariadic] = useState<object | null>(null);
  const shownRef = useRef<{ key?: string; hasAbi: boolean } | undefined>(
    undefined,
  );
  const { control, getValues, watch } = useFormContext<any>();
  const router = useRouter();
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'arguments',
  });

  useEffect(() => {
    const key = args && JSON.stringify([args, types]);
    const before = shownRef.current;
    shownRef.current = { key, hasAbi };
    if (!args) {
      // Rows added by hand or by a link stay: those of a function that left,
      // or from before an ABI came or went, do not.
      const stays =
        !before || (before.key === undefined && before.hasAbi === hasAbi);
      if (stays) return;
      setVariadic(null);
      replace([]);
      handleInputChange({} as any);
      return;
    }
    if (before?.key === key) return;

    const rows = rowsOf(args, types);
    setVariadic(
      rows.find(row => getJSType(row.raw_type || '') === 'variadic') ?? null,
    );
    replace(rows);
    handleInputChange({} as any);
  }, [args, types, hasAbi]);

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
        const kind = argumentKind(field.raw_type, types);
        const argType = drawnArgumentType(kind) ?? 'text';

        switch (argType) {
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
        const raw = field.raw_type;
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
              structName ? 'struct' : argType,
            )
          : undefined;

        // An enum without its choices (a link, no ABI) shows the number sent.
        const enumType = Array.isArray(field.options) ? 'dropdown' : 'number';
        // A number input rounds what a wide integer can hold: typed as text.
        const isWide = argType === 'number' && isWideIntegerArgument(raw);
        const isChoice = isOptionalBool(raw);
        const inputType = isChoice
          ? 'dropdown'
          : argType === 'enum'
            ? enumType
            : isWide
              ? 'text'
              : argType;

        const canDelete = !hasAbi || argType === 'variadic';
        // The raw type decides the encoding, so it is the one to show.
        const shownType =
          typeof field.raw_type === 'string' && field.raw_type
            ? field.raw_type
            : kind;

        return (
          <FormSection key={field.id} inner>
            <SectionTitle>
              {canDelete && (
                <RemoveButton
                  label={`Remove argument ${index + 1}`}
                  onClick={() =>
                    removeWrapper({ index, remove, getValues, router })
                  }
                />
              )}
              Argument {index + 1}
            </SectionTitle>
            <FormInput
              name={name}
              title={`${field.name || `Value ${index + 1}`} (${shownType})`}
              dynamicInitialValue={field.value}
              customOnChange={handleInputChange}
              type={inputType}
              placeholder={placeholder}
              tooltip={tooltip.arguments.value}
              required={field.required}
              toggleOptions={['False', 'True']}
              options={isChoice ? BOOL_CHOICES : field?.options}
              selectPlaceholder={isChoice ? BOOL_CHOICES[0].label : undefined}
              disableCustom={isChoice}
              canBeNaN
              min={integerInputMin(field.raw_type)}
              helperText={
                isBytes
                  ? BYTES_HINT
                  : nestedType
                    ? NESTED_BYTES_HINT
                    : (isOptionalText(raw) || isChoice) && EMPTY_OPTION_HINT
              }
              propsValidate={
                isBytes
                  ? () => validateBytes(getValues(name))
                  : () => {
                      const value = getValues(name);
                      // In this order: JSON, fields, encoding, bytes.
                      const problem = [
                        validateVariadicArgument(value, raw, argType),
                        validateAddressArgument(value, raw),
                        validateIntegerArgument(value, raw),
                        validateTokenTypeArgument(value, raw, types),
                        ...(hasAbi
                          ? [
                              validateEnumArgument(value, raw, types),
                              validateStructArgument(value, structName, types),
                              validateListArgument(value, raw, types, argType),
                              validateStructListArgument(
                                value,
                                raw,
                                types,
                                argType,
                              ),
                            ]
                          : []),
                        validateNestedBytes(value, nestedType, types),
                      ].find(result => result !== true);
                      if (problem) return problem;
                      // Without this a value the encoder rejects goes out as
                      // an empty argument.
                      const fails =
                        !isUntouched(value) &&
                        argumentFails(
                          value,
                          raw,
                          hasAbi ? { types } : null,
                          argType,
                        );
                      return !fails || `Could not encode this value as ${raw}`;
                    }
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
                  // A blank number would go out as an empty argument: a 0.
                  required: isIntegerType(newValue.value),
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
      {variadic && (
        <ButtonContainer type="button" onClick={() => append(variadic)}>
          Add Argument
        </ButtonContainer>
      )}
    </FormSection>
  );
};
