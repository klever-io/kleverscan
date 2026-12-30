import { useMulticontract } from '@/contexts/contract/multicontract';
import { ABI, ABIType } from '@/types/contracts';
import { useDidUpdateEffect } from '@/utils/hooks';
import { getNetwork } from '@/utils/networkFunctions';
import { encodeByType, bytesToHex, getJSType } from '@klever/connect-contracts';
import type { ContractABI } from '@klever/connect-contracts';
import React, { PropsWithChildren, useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import { toast } from 'react-toastify';
import FormInput from '../../FormInput';
import { FormBody, FormSection } from '../../styles';
import { IContractProps } from '../index';
import { smartContractTooltips as tooltip } from '../utils/tooltips';
import { ArgumentsSection } from './ArgumentsSection';
import { isBytesType, nestedBytesType, withBytes } from './bytesArgument';
import { DUPLICATE_TOKEN_ERROR, hasDuplicateToken } from './callValue';
import { CallValueSection } from './CallValueSection';
import {
  integerProblem,
  isIntegerType,
  longJsonNumber,
} from './integerArgument';
import { PropertiesSection } from './PropertiesSection';
import {
  boolValue,
  drawnArgumentType,
  isBoolArgument,
  isVariadicArgument,
  optionLeaf,
} from './scalarArgument';
import {
  enumProblem,
  hasNestedTokenType,
  listItemType,
  structArgumentName,
  validateVariadicArgument,
} from './structArgument';

const emptyABI = { types: {} } as ContractABI;

// Set where a value, or a part of it, was left out instead of encoded.
type Track = { failed: boolean };

const encodeABIValue = (
  value: unknown,
  type: string,
  isNested = true,
  abi: ContractABI = emptyABI,
  track?: Track,
): string => {
  try {
    return bytesToHex(encodeByType(value, type, abi, isNested));
  } catch {
    if (track) track.failed = true;
    return '';
  }
};

const encodeLengthPlusData = (
  value: string | unknown[],
  innerType: string,
  isNested = true,
  abi: ContractABI = emptyABI,
  track?: Track,
): string => {
  if (typeof value !== 'string') {
    const data = value
      .map(v => encodeABIValue(v, innerType, true, abi, track))
      .join('');
    if (!isNested) return data;
    const length = value.length.toString(16).padStart(8, '0');
    return length + data;
  } else {
    const byteArr = new TextEncoder().encode(value);
    const dataHex = bytesToHex(byteArr);
    if (!isNested) return dataHex;
    const length = byteArr.length.toString(16).padStart(8, '0');
    return length + dataHex;
  }
};

interface Argument {
  value: string | number | any[] | Record<string, any>;
  type: 'string' | 'number' | 'array' | string;
  raw_type: string;
  required: boolean;
}

type FormData = {
  scType: number;
  address: string;
  function?: string;
  arguments?: Argument[];
  callValue: {
    [coin: string]: number;
  };
};

export interface ABIMap {
  functions?: ABIFunctionMap;
  construct?: ABIFunction;
  upgradeConstruct?: ABIFunction;
  types?: Record<string, ABIType>;
}

interface ABIFunctionMap {
  [functionName: string]: ABIFunction;
}

type ABIFunction = {
  allowedAssets?: string[];
  arguments: ABIFunctionArguments;
};

export interface ABIFunctionArguments {
  [argumentName: string]: {
    type: string;
    raw_type: string;
    required: boolean;
  };
}

const BINARY_ERROR = 'Choose the contract binary, a .wasm file';
const ABI_ERROR = 'Invalid ABI file';
const DEFAULT_PROPERTIES = (0x506).toString(2);

const INVOKE = 0;
const DEPLOY = 1;
const UPGRADE = 2;

// The operation the form holds, which a link or the DOM can hand over as
// text. Anything else than these three is no operation chosen.
const operationOf = (scType: unknown): number | undefined =>
  [INVOKE, DEPLOY, UPGRADE].find(
    operation => operation === scType || String(operation) === scType,
  );

// The data of the form, for a live write and for the submit alike. A Deploy
// is code@0500@properties, an Upgrade upgradeContract@code@properties.
const buildData = (
  values: FormData,
  abi: ABIMap | null,
  scType: number | undefined,
  binary: string,
  propertiesString: string,
): string | undefined => {
  // The number of arguments decides: one that encodes to nothing is still one.
  const parsedArgs = getParsedArguments(values.arguments, abi);
  if (scType !== DEPLOY && scType !== UPGRADE) {
    return parsedArgs.length > 0
      ? `${values.function}@${parsedArgs.join('@')}`
      : values.function;
  }
  if (!binary) return '';
  const properties = parseInt(propertiesString, 2)
    .toString(16)
    .padStart(4, '0');
  const code =
    scType === DEPLOY
      ? `${binary}@0500@${properties}`
      : `upgradeContract@${binary}@${properties}`;
  return [code, ...parsedArgs].join('@');
};

const parseAbiStructs = (abi: string): Record<string, ABIType> => {
  const parsedAbi: ABI = JSON.parse(abi);

  const result = {} as Record<string, ABIType>;
  Object.keys(parsedAbi?.types || {}).forEach(typeItem => {
    const struct = typeItem;
    const structFields = parsedAbi?.types[typeItem];

    result[struct] = structFields;
  });

  return result;
};

// The input an argument is drawn with: an enum under one Option< as well. A
// token type the ABI has no enum for is drawn as text, and refused with a value.
const argumentInputType = (
  rawType: string,
  types: Record<string, ABIType>,
): string => {
  const type = getJSType(rawType);
  const leaf = rawType.match(/^Option<(.*)>$/)?.[1] ?? rawType;
  if (type === leaf && types[leaf]?.type === 'enum') return 'enum';
  if (type !== rawType) return type;
  if (rawType === 'KdaTokenType') return 'string';
  return types[rawType]?.type || 'object';
};

// The kind a row is read, drawn and labelled as: from its raw type, never
// from the `type` a link hands over. A raw type nothing knows is plain text.
export const argumentKind = (
  rawType: unknown,
  types?: Record<string, ABIType>,
): string => {
  if (typeof rawType !== 'string' || rawType === '') return 'text';
  const kind = argumentInputType(rawType, types ?? {});
  return kind === 'object' ? 'text' : kind;
};

const parseConstructorInputs = (
  inputs: { name: string; type: string }[],
  payableInTokens: string[] | undefined,
  types: Record<string, ABIType>,
): ABIFunction => {
  if (!inputs?.length) return { arguments: {}, allowedAssets: payableInTokens };
  return {
    arguments: inputs.reduce((acc, input) => {
      const isOptional = input.type.toLowerCase().startsWith('option');
      const type = argumentInputType(input.type, types);
      acc[input.name] = { type, required: !isOptional, raw_type: input.type };
      return acc;
    }, {} as ABIFunctionArguments),
    allowedAssets: payableInTokens,
  };
};

const parseAbiFunctions = (
  abi: string,
): {
  functions: ABIFunctionMap;
  constructor: ABIFunction;
  upgradeConstructor: ABIFunction;
} => {
  const parsedAbi: ABI = JSON.parse(abi);
  const types: Record<string, ABIType> = parsedAbi.types || {};

  const functions: ABIFunctionMap = {};
  parsedAbi.endpoints.forEach(endpoint => {
    if (endpoint.mutability === 'readonly') return;

    const funcName = endpoint.name;
    const inputs = endpoint.inputs.reduce((acc, input) => {
      const isOptional = input.type.startsWith('Option');
      const type = argumentInputType(input.type, types);
      acc[input.name] = {
        type,
        required: !isOptional,
        raw_type: input.type,
      };
      return acc;
    }, {} as ABIFunctionArguments);

    functions[funcName] = { arguments: {} };

    functions[funcName].arguments = inputs;
    functions[funcName].allowedAssets = endpoint.payableInTokens;
  });

  const constructor = parseConstructorInputs(
    parsedAbi.constructor.inputs,
    parsedAbi.constructor.payableInTokens,
    types,
  );

  const upgradeConstructor = parseConstructorInputs(
    parsedAbi.upgradeConstructor?.inputs ?? [],
    parsedAbi.upgradeConstructor?.payableInTokens,
    types,
  );

  return { functions, constructor, upgradeConstructor };
};

const parseCallValue = (data: FormData) => {
  const { callValue } = data;
  const newCallValue: { [coin: string]: number } = {};

  ((callValue as unknown as any[]) || []).forEach(value => {
    const { label, amount } = value;
    newCallValue[label] = amount;
  });

  data.callValue = newCallValue;
};

const getParsedArguments = (
  args: Argument[] | undefined,
  abi: ABIMap | null,
): string[] =>
  // A variadic or an optional row adds no argument: with values it is
  // refused, without them it is none, not an empty one.
  (args || [])
    .filter(value => !isVariadicArgument(value.raw_type))
    .map(value => {
      return parseArgument(
        value.value,
        value.raw_type,
        abi,
        drawnArgumentType(argumentKind(value.raw_type, abi?.types)),
      );
    });

const encodeArgument = (
  value: any,
  raw_type: string,
  abi: ABIMap | null,
  jsType: string | undefined,
  track: Track,
): string => {
  let parsedValue = '';
  const fail = () => {
    track.failed = true;
    return '';
  };

  // The encoder reads a variadic as one value of its item type.
  if (isVariadicArgument(raw_type, jsType)) {
    return validateVariadicArgument(value, raw_type, jsType) === true
      ? ''
      : fail();
  }

  // A link can hand over a raw type that is no text: nothing to encode by.
  if (raw_type != null && typeof raw_type !== 'string') return fail();

  const required = !raw_type?.startsWith('Option');
  // A blank under an Option is no value, never a value that is empty.
  if (!required && value === '') return '';
  let type = jsType || getJSType(raw_type || '');
  if (type === 'struct') type = 'object';
  // An Option<Struct> is encoded as its struct, behind the 01 of a value.
  const optionStruct = raw_type?.startsWith('Option<')
    ? structArgumentName(raw_type, abi?.types)
    : undefined;
  if (optionStruct) type = 'object';

  // An enum goes out as its number, under an Option< behind the 01 of a value.
  const enumName = raw_type?.match(/^Option<(.*)>$/)?.[1] ?? raw_type;
  const enumType = abi?.types?.[enumName];
  if ((type === enumName || type === 'enum') && enumType?.type === 'enum') {
    if (value === '') return '';
    // The encoder reads a variant by its name as well: sent as its number.
    const variant =
      typeof value === 'string' && isNaN(Number(value))
        ? enumType.variants?.find(({ name }) => name === value.trim())
        : undefined;
    if (variant?.discriminant !== undefined) value = variant.discriminant;
    if (enumProblem(value, enumName, enumType)) return fail();
    raw_type = required ? 'u64' : 'Option<u8>';
  }

  if (typeof value === 'number' && isNaN(value)) {
    return '';
  }
  if (value === null || value === undefined) {
    return '';
  }

  // Not rewritten above: the encoder would write the name as text, where a
  // contract reads the number of the variant.
  if (raw_type === 'KdaTokenType' && value !== '') return fail();

  const contractABI = abi
    ? ({ types: abi.types || {} } as ContractABI)
    : emptyABI;

  if (type === 'object' && abi !== null) {
    let argument: Record<string, any> = {};
    try {
      argument = JSON.parse(value as string);
    } catch (error) {
      return fail();
    }
    // A long bare number has lost its digits by now.
    if (longJsonNumber(value)) return fail();
    const structName = optionStruct ?? raw_type;
    const struct = abi.types?.[structName];
    // Under an Option only a JSON object is a value: the rest stays empty.
    const isValue =
      !optionStruct ||
      (typeof argument === 'object' && !Array.isArray(argument));
    if (struct && argument !== null && isValue) {
      argument = withBytes(argument, structName, abi.types);
      const structFields: string[] = Object.entries(struct?.fields || []).map(
        ([key, v]) => {
          const objectValue = argument[v.name];
          const objectType = v.type;
          const parsedValue = encodeABIValue(
            objectValue,
            objectType,
            true,
            contractABI,
            track,
          );
          return parsedValue;
        },
      );
      parsedValue = structFields.join('');
    } else {
      track.failed = true;
    }
  } else if (type === 'array' && abi !== null) {
    let argument = [];
    try {
      argument = JSON.parse(value as string);
    } catch (error) {
      return fail();
    }

    if (!Array.isArray(argument) || longJsonNumber(value)) return fail();
    const isOptional = raw_type.toLowerCase().startsWith('option');
    // An empty list under an Option is a value, the Option left empty is not.
    if (argument.length === 0 && !isOptional) return '';
    const nonOptionalType = isOptional
      ? (raw_type.match(/<(.*)>/) || [])[1]
      : raw_type;
    const innerType = nonOptionalType?.split('<')[1]?.split('>')[0];
    // An item that is a list, a Vec or an Option of its own is not read.
    if (!innerType || listItemType(raw_type)?.includes('<')) return fail();

    // The type the form's rule reads: undefined for a tuple or an array.
    const bytesType = nestedBytesType(raw_type, abi.types, 'array');
    // A contract reads a top-level list without a count, one under an Option
    // with it. What is no list is refused by its rule: left as it was.
    parsedValue = encodeLengthPlusData(
      bytesType ? withBytes(argument, bytesType, abi.types) : argument,
      innerType,
      isOptional || listItemType(raw_type) === undefined,
      contractABI,
      track,
    ) as string;
  } else {
    const valueType = required
      ? raw_type
      : (raw_type.match(/<(.*)>/) || [])[1] || raw_type;
    // Without an ABI a list is not read, and the encoder would put a count
    // in front of it: only an untouched row goes out, as no items.
    const isList = /^(List|Vec)</.test(valueType) && !isBytesType(valueType);
    if (type === 'array' || isList) {
      return Array.isArray(value) && value.length === 0 ? '' : fail();
    }
    let argument = withBytes(value, valueType);
    if (isBoolArgument(valueType)) {
      if (value === '') return '';
      // The encoder sends any text as true, "false" and "0" as well.
      const bool = boolValue(value);
      if (bool === undefined) return fail();
      argument = bool;
    }
    const integerType = optionLeaf(valueType);
    if (isIntegerType(integerType)) {
      if (value === '') return '';
      // The encoder wraps and truncates a number its type cannot hold.
      if (integerProblem(value, integerType, undefined, !required)) {
        return fail();
      }
    }
    parsedValue = encodeABIValue(
      argument,
      valueType,
      !required,
      emptyABI,
      track,
    );
    // Only an empty text and zero bytes encode to nothing.
    if (parsedValue === '' && !/^(0x)?$/i.test(String(value))) {
      track.failed = true;
    }
  }

  if (parsedValue === '') {
    return '';
  }

  if (hasNestedTokenType(raw_type, abi?.types, value)) return fail();

  if (!required) parsedValue = `01${parsedValue}`;

  return parsedValue;
};

export const parseArgument = (
  value: any,
  raw_type: string,
  abi: ABIMap | null,
  jsType?: string,
) => encodeArgument(value, raw_type, abi, jsType, { failed: false });

// Whether parseArgument left the value, or a part of it, out of what it gives.
export const argumentFails = (
  value: any,
  raw_type: string,
  abi: ABIMap | null,
  jsType?: string,
): boolean => {
  const track = { failed: false };
  encodeArgument(value, raw_type, abi, jsType, track);
  return track.failed;
};

const SmartContract: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch, getValues } = useFormContext<FormData>();
  const { setMetadata: setItemMetadata } = useMulticontract();
  // Every queue form stays mounted: a hidden one works on its own item.
  const setMetadata = (value?: string) =>
    setItemMetadata(value as string, formKey);

  const [fileData, setFileData] = React.useState<string>('');
  const [binaryError, setBinaryError] = React.useState(false);
  const [abi, setAbi] = React.useState<ABIMap | null>(null);
  const [abiName, setAbiName] = React.useState('');
  const [propertiesString, setPropertiesString] =
    React.useState<string>(DEFAULT_PROPERTIES);
  const network = getNetwork();

  const scType = operationOf(watch('scType'));

  // The item can be emptied under a mounted form, so nothing is read back
  // from it: the data comes from what the form holds.
  const dataOf = (
    values: FormData,
    binary = fileData,
    properties = propertiesString,
    operation = scType,
  ) => buildData(values, abi, operation, binary, properties);

  useDidUpdateEffect(() => {
    // The file input leaves with an Invoke, so its binary goes as well.
    const binary = scType === DEPLOY || scType === UPGRADE ? fileData : '';
    setFileData(binary);
    setBinaryError(false);
    // Clear form leaves no operation: the form starts over.
    if (scType === undefined) {
      setAbi(null);
      setAbiName('');
      setPropertiesString(DEFAULT_PROPERTIES);
    }
    setMetadata(binary ? dataOf(getValues(), binary) : '');
  }, [scType]);

  const functions = useMemo(() => abi?.functions || undefined, [abi]);

  const func: ABIFunction | undefined =
    scType === DEPLOY
      ? abi?.construct || { arguments: {} }
      : scType === UPGRADE
        ? abi?.upgradeConstruct || { arguments: {} }
        : functions?.[watch('function') || ''];

  const hasFunctions = functions && Object.keys(functions)?.length > 0;

  const onSubmit = async (dataRef: FormData) => {
    const data = JSON.parse(JSON.stringify(dataRef));

    // What is sent is read from what is submitted, not from the last render.
    const operation = operationOf(dataRef.scType);
    if (operation === undefined) return;

    if ((operation === DEPLOY || operation === UPGRADE) && !fileData) {
      setBinaryError(true);
      return;
    }

    // Only the last amount of a token used twice would be sent.
    if (hasDuplicateToken(dataRef.callValue)) {
      toast.error(DUPLICATE_TOKEN_ERROR);
      return;
    }

    // An Upgrade goes out as an invoke: its data names the upgrade.
    data.scType = operation === UPGRADE ? INVOKE : operation;

    setMetadata(dataOf(data, fileData, propertiesString, operation));
    delete data.arguments;
    delete data.function;
    parseCallValue(data);
    await handleFormSubmit(data);
  };

  const handleImportAbi = async (e: any) => {
    const input = e.target;
    const file: File | undefined = input.files?.[0];
    // A cancelled dialog hands over no file: the loaded ABI stays.
    if (!file) return;

    try {
      const text = await file.text();
      const data = {} as ABIMap;
      const { functions, constructor, upgradeConstructor } =
        parseAbiFunctions(text);

      if (Object.keys(functions)?.length > 0) {
        data['functions'] = functions;
      }

      data['construct'] = constructor;
      data['upgradeConstruct'] = upgradeConstructor;

      const types = parseAbiStructs(text);
      if (Object.keys(types)?.length > 0) {
        data['types'] = types;
      }

      setAbi(data);
      setAbiName(file.name);
    } catch (error) {
      toast.error(ABI_ERROR);
      console.error(error);
      input.value = '';
    }
  };

  const handleInputChange = (e: React.FocusEvent<HTMLInputElement>) => {
    setMetadata(dataOf(getValues()));
  };

  const showAddressCondition = scType !== DEPLOY;
  const showAbiAndArgumentsCondition =
    scType === INVOKE || (scType !== INVOKE && fileData?.length > 0);

  const callValuesCondition =
    (scType === INVOKE && hasFunctions && func?.allowedAssets) ||
    !hasFunctions ||
    (scType !== INVOKE && fileData?.length > 0);

  const formInputProps: any = {
    name: 'function',
    title: 'Function',
    type: hasFunctions ? 'dropdown' : 'text',
    span: 2,
    tooltip: tooltip.arguments.function,
    required: true,
  };

  const hasSCType = scType !== undefined;

  if (hasFunctions)
    formInputProps['options'] =
      functions &&
      Object.keys(functions).map(func => ({
        label: func,
        value: func,
      }));
  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <FormSection>
        <FormInput
          name="scType"
          title="Operation"
          type="dropdown"
          tooltip="Deploy a new contract or call an existing contract."
          options={[
            { label: 'Deploy', value: DEPLOY },
            { label: 'Invoke', value: INVOKE },
            { label: 'Upgrade', value: UPGRADE },
          ]}
          required
          disableCustom
          propsValidate={() =>
            operationOf(getValues('scType')) !== undefined ||
            'This field is required'
          }
        />
        {hasSCType && (
          <>
            {showAddressCondition && (
              <FormInput
                name="address"
                span={2}
                title={
                  scType !== DEPLOY
                    ? 'Contract Address'
                    : 'Contract Owner Address'
                }
                tooltip={
                  scType !== DEPLOY ? tooltip.address : tooltip.deployAddress
                }
                required
              />
            )}

            {scType !== INVOKE && (
              <FormInput
                title="Contract Binary"
                type="file"
                accept=".wasm"
                onChange={(e: any) => {
                  const reader = new FileReader();
                  reader.onload = (e: any) => {
                    const hex = Buffer.from(e.target.result).toString('hex');
                    setFileData(hex);
                    setMetadata(dataOf(getValues(), hex));
                  };
                  reader.readAsArrayBuffer(e.target.files[0]);
                }}
                onClick={(e: any) => {
                  e.target.value = '';
                }}
                required
                span={2}
                tooltip={tooltip.data}
                apiError={binaryError && !fileData ? BINARY_ERROR : null}
              />
            )}
            {scType !== INVOKE && fileData?.length > 0 && (
              <PropertiesSection
                propertiesString={propertiesString}
                setPropertiesString={properties => {
                  setPropertiesString(properties);
                  setMetadata(dataOf(getValues(), fileData, properties));
                }}
              />
            )}
            {showAbiAndArgumentsCondition && (
              <FormInput
                title="Contract ABI"
                type="file"
                accept=".json"
                span={2}
                tooltip={tooltip.abi}
                onChange={handleImportAbi}
                // Emptied so the same file can be chosen again: the loaded
                // ABI stays until another one has been read.
                onClick={(e: any) => {
                  e.target.value = '';
                }}
                helperText={abiName ? `Loaded: ${abiName}` : undefined}
              />
            )}
            {scType === INVOKE && <FormInput {...formInputProps} />}
            {showAbiAndArgumentsCondition && (
              <ArgumentsSection
                arguments={
                  scType === DEPLOY
                    ? abi?.construct?.arguments || undefined
                    : scType === UPGRADE
                      ? abi?.upgradeConstruct?.arguments || undefined
                      : func?.arguments || undefined
                }
                types={abi?.types}
                handleInputChange={handleInputChange}
                hasAbi={abi !== null}
              />
            )}
            {callValuesCondition && (
              <CallValueSection
                allowedAssets={
                  scType === DEPLOY
                    ? abi?.construct?.allowedAssets
                    : func?.allowedAssets
                }
              />
            )}
          </>
        )}
      </FormSection>
    </FormBody>
  );
};

export default SmartContract;
