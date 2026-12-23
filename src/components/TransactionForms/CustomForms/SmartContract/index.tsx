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
import { nestedBytesType, withBytes } from './bytesArgument';
import { CallValueSection } from './CallValueSection';
import { PropertiesSection } from './PropertiesSection';
import { structArgumentName } from './structArgument';

const emptyABI = { types: {} } as ContractABI;

const encodeABIValue = (
  value: unknown,
  type: string,
  isNested = true,
  abi: ContractABI = emptyABI,
): string => {
  try {
    return bytesToHex(encodeByType(value, type, abi, isNested));
  } catch {
    return '';
  }
};

const encodeLengthPlusData = (
  value: string | unknown[],
  innerType: string,
  isNested = true,
  abi: ContractABI = emptyABI,
): string => {
  if (typeof value !== 'string') {
    const data = value
      .map(v => encodeABIValue(v, innerType, true, abi))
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
  const parsedArgs = getParsedArgumentsString(values.arguments, abi);
  if (scType !== DEPLOY && scType !== UPGRADE) {
    return parsedArgs ? `${values.function}@${parsedArgs}` : values.function;
  }
  if (!binary) return '';
  const properties = parseInt(propertiesString, 2)
    .toString(16)
    .padStart(4, '0');
  const code =
    scType === DEPLOY
      ? `${binary}@0500@${properties}`
      : `upgradeContract@${binary}@${properties}`;
  return parsedArgs ? `${code}@${parsedArgs}` : code;
};

const parseAbiStructs = (abi: string): Record<string, ABIType> => {
  const parsedAbi: ABI = JSON.parse(abi);

  const result = {} as Record<string, ABIType>;
  Object.keys(parsedAbi?.types).forEach(typeItem => {
    const struct = typeItem;
    const structFields = parsedAbi?.types[typeItem];

    result[struct] = structFields;
  });

  return result;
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
      let type = getJSType(input.type);
      if (type === input.type) {
        type = types[input.type]?.type || 'object';
      }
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
      let type = getJSType(input.type);
      if (type === input.type) {
        type = types[input.type]?.type || 'object';
      }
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

const getParsedArgumentsString = (
  args: Argument[] | undefined,
  abi: ABIMap | null,
): string => {
  const parsedArgs = (args || []).map(value => {
    return parseArgument(value.value, value.raw_type, abi, value.type);
  });

  return parsedArgs.join('@');
};

export const parseArgument = (
  value: any,
  raw_type: string,
  abi: ABIMap | null,
  jsType?: string,
) => {
  let parsedValue = '';

  const required = !raw_type?.startsWith('Option');
  let type = jsType || getJSType(raw_type || '');
  if (type === 'struct') type = 'object';
  // An Option<Struct> is encoded as its struct, behind the 01 of a value.
  const optionStruct = raw_type?.startsWith('Option<')
    ? structArgumentName(raw_type, abi?.types)
    : undefined;
  if (optionStruct) type = 'object';

  if (type === raw_type && abi?.types?.[raw_type]?.type === 'enum') {
    raw_type = 'u64';
  }

  if (typeof value === 'number' && isNaN(value)) {
    return '';
  }
  if (value === null || value === undefined) {
    return '';
  }

  const contractABI = abi
    ? ({ types: abi.types || {} } as ContractABI)
    : emptyABI;

  if (type === 'object' && abi !== null) {
    let argument: Record<string, any> = {};
    try {
      argument = JSON.parse(value as string);
    } catch (error) {
      return '';
    }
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
          );
          return parsedValue;
        },
      );
      parsedValue = structFields.join('');
    }
  } else if (type === 'array' && abi !== null) {
    let argument = [];
    try {
      argument = JSON.parse(value as string);
    } catch (error) {
      return '';
    }

    if (!Array.isArray(argument) || argument?.length === 0) {
      return '';
    }
    const isOptional = raw_type.toLowerCase().startsWith('option');
    const nonOptionalType = isOptional
      ? (raw_type.match(/<(.*)>/) || [])[1]
      : raw_type;
    const innerType = nonOptionalType.split('<')[1].split('>')[0];

    // The type the form's rule reads: undefined for a tuple or an array.
    const bytesType = nestedBytesType(raw_type, abi.types, 'array');
    parsedValue = encodeLengthPlusData(
      bytesType ? withBytes(argument, bytesType, abi.types) : argument,
      innerType,
      true,
      contractABI,
    ) as string;
  } else if (type === 'variadic' && abi !== null) {
    let argument = [];
    try {
      argument = JSON.parse(value as string);
    } catch (error) {
      return '';
    }

    if (!Array.isArray(argument) || argument?.length === 0) {
      return '';
    }
    parsedValue = encodeABIValue([argument], raw_type);
  } else {
    const valueType = required
      ? raw_type
      : (raw_type.match(/<(.*)>/) || [])[1] || raw_type;
    parsedValue = encodeABIValue(
      withBytes(value, valueType),
      valueType,
      !required,
    );
  }

  if (parsedValue === '') {
    return '';
  }

  if (!required) parsedValue = `01${parsedValue}`;

  return parsedValue;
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
  const [propertiesString, setPropertiesString] = React.useState<string>(
    (0x506).toString(2),
  );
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

    // An Upgrade goes out as an invoke: its data names the upgrade.
    data.scType = operation === UPGRADE ? INVOKE : operation;

    setMetadata(dataOf(data, fileData, propertiesString, operation));
    delete data.arguments;
    delete data.function;
    parseCallValue(data);
    await handleFormSubmit(data);
  };

  const handleImportAbi = async (e: any) => {
    const abi = await (e.target.files[0] as File).text();

    const data = {} as ABIMap;
    const { functions, constructor, upgradeConstructor } =
      parseAbiFunctions(abi);

    if (Object.keys(functions)?.length > 0) {
      data['functions'] = functions;
    }

    data['construct'] = constructor;
    data['upgradeConstruct'] = upgradeConstructor;

    const types = parseAbiStructs(abi);
    if (Object.keys(types)?.length > 0) {
      data['types'] = types;
    }

    try {
      setAbi(data);
    } catch (error) {
      toast.error('Invalid ABI file');
      console.error(error);
      e.target.value = '';
      return;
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
                onClick={(e: any) => {
                  setAbi(null);
                  e.target.value = '';
                }}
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
