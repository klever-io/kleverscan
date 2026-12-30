import {
  argumentFails,
  parseArgument,
} from '@/components/TransactionForms/CustomForms/SmartContract';
import {
  BYTES_ERROR,
  BYTES_HINT,
  BYTES_PLACEHOLDER,
  isBytesArgument,
  NESTED_BYTES_ERROR,
  NESTED_BYTES_HINT,
  nestedBytesType,
  validateBytes,
  validateNestedBytes,
} from '@/components/TransactionForms/CustomForms/SmartContract/bytesArgument';
import { validateIntegerArgument } from '@/components/TransactionForms/CustomForms/SmartContract/integerArgument';
import {
  isVariadicArgument,
  validateAddressArgument,
  validateBoolArgument,
} from '@/components/TransactionForms/CustomForms/SmartContract/scalarArgument';
import {
  STRUCT_ERROR,
  structArgumentName,
  validateEnumArgument,
  validateListArgument,
  validateStructArgument,
  validateStructListArgument,
  validateTokenTypeArgument,
  validateVariadicArgument,
} from '@/components/TransactionForms/CustomForms/SmartContract/structArgument';
import {
  broadcastOnce,
  MAY_HAVE_BEEN_SENT,
} from '@/contexts/contract/broadcastError';
import { useExtension } from '@/contexts/extension';
import { ABI, ABIType } from '@/types/contracts';
import { ContractInfo } from '@/types/smart-contract';
import { mapTransactionError } from '@/utils/transactionError';
import { toastIfMultisigPending } from '@/utils/multisign/toast';
import { getPrecision } from '@/utils/precisionFunctions';

import { buildTransaction } from '@/components/Contract/utils';
import WriteResult from './WriteResult';
import { Transaction } from '@klever/connect';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { toast } from 'react-toastify';
import {
  CallValueRow,
  CallValueSection,
  ConnectWalletMessage,
  EmptyState,
  EndpointBody,
  EndpointCard,
  EndpointHeader,
  InputField,
  InputGroup,
  InputLabel,
  InteractionSection,
  OutputRow,
  ResultBox,
  ResultLabel,
  Spinner,
  WriteButton,
} from './styles';

interface EndpointInput {
  name: string;
  type: string;
}

interface Endpoint {
  name: string;
  mutability: 'mutable' | 'readonly';
  inputs: EndpointInput[];
  outputs: EndpointInput[];
  payableInTokens?: string[];
}

const parseAbi = (
  abiString: string,
): {
  endpoints: Endpoint[];
  types: Record<string, ABIType>;
} | null => {
  try {
    const parsed: ABI = JSON.parse(abiString);
    return {
      endpoints: parsed.endpoints as Endpoint[],
      types: parsed.types || {},
    };
  } catch {
    return null;
  }
};

// As the Create Transaction form reads a struct, also under one Option<. Every
// other type keeps the type the encoder derives itself.
const structType = (
  input: EndpointInput,
  abiTypes: Record<string, ABIType>,
): 'struct' | undefined =>
  structArgumentName(input.type, abiTypes) ? 'struct' : undefined;

const structPlaceholder = (fields?: ABIType['fields']): string =>
  `{${(Array.isArray(fields) ? fields : [])
    .map(field => `"${field?.name}": ${field?.type}`)
    .join(', ')}}`;

const isJsonObject = (text: string): boolean => {
  try {
    const value = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
};

const NUMBER_ERROR = 'Only numbers allowed';

interface TypedAmount {
  digits: string;
  power: number;
}

// The amount as typed, its digits and the power of ten of the last one.
// Nothing for zero and for an amount that is not there.
const typedAmount = (typed: string): TypedAmount | undefined => {
  if (typed === '') return undefined;
  const match = typed.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/);
  if (!match || !(match[2] || match[3])) throw new Error(NUMBER_ERROR);
  const [, sign, whole, fraction = '', exponent = '0'] = match;
  const digits = (whole + fraction).replace(/^0+/, '');
  if (digits === '') return undefined;
  if (sign === '-') throw new Error('Minimum value is 0');
  return { digits, power: Number(exponent) - fraction.length };
};

// Twin of addAmountPrecision in @/components/Contract/utils, which is not
// exported: its refusals, counted on the typed text instead of a float.
const smallestUnits = (
  amount: TypedAmount,
  typed: string,
  assetId: string,
  precision: unknown,
): number => {
  const isLoaded =
    typeof precision === 'number' &&
    Number.isInteger(precision) &&
    precision >= 0;
  if (!isLoaded) {
    throw new Error(`Could not load the precision of ${assetId}`);
  }
  let digits = amount.digits;
  let power = amount.power + precision;
  while (power < 0 && digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    power++;
  }
  if (power < 0) {
    throw new Error(
      `Call value ${typed} has too many decimals, ${assetId} allows at most ${precision}`,
    );
  }
  const units =
    digits.length + power > 16 ? NaN : Number(digits + '0'.repeat(power));
  if (!Number.isSafeInteger(units)) {
    throw new Error(`Call value ${typed} is too large to send exactly`);
  }
  return units;
};

const buildEncodedArgs = (
  inputs: EndpointInput[],
  args: Record<string, string>,
  abiTypes: Record<string, ABIType>,
): string[] => {
  const abi = { types: abiTypes };
  // A variadic input adds no argument: with values it is refused, without
  // them it is none, not an empty one.
  return inputs
    .filter(input => !isVariadicArgument(input.type))
    .map(input =>
      parseArgument(
        args[input.name],
        input.type,
        abi,
        structType(input, abiTypes),
      ),
    );
};

export function ContractWriteTab({
  contractAddress,
  contractInfo,
}: {
  contractAddress: string;
  contractInfo: ContractInfo;
}) {
  const { t } = useTranslation('smartContracts');
  const { walletAddress, wallet } = useExtension();
  const versions = contractInfo.contractVersions ?? [];
  const latestVersion = versions[versions.length - 1];

  const abi = useMemo(() => {
    if (!latestVersion?.abi) return null;
    return parseAbi(latestVersion.abi);
  }, [latestVersion]);

  const mutableEndpoints = useMemo(() => {
    if (!abi) return [];
    return abi.endpoints.filter(e => e.mutability === 'mutable');
  }, [abi]);

  if (!abi || mutableEndpoints.length === 0) {
    return (
      <EmptyState>
        {t(
          'ContractInteraction.noWritable',
          'No writable functions available for this contract.',
        )}
      </EmptyState>
    );
  }

  if (!walletAddress) {
    return (
      <ConnectWalletMessage>
        {t(
          'ContractInteraction.connectWallet',
          'Connect your wallet to interact with contract functions.',
        )}
      </ConnectWalletMessage>
    );
  }

  return (
    <InteractionSection>
      {mutableEndpoints.map(endpoint => (
        <WriteEndpointCard
          key={endpoint.name}
          contractAddress={contractAddress}
          endpoint={endpoint}
          abiTypes={abi.types}
        />
      ))}
    </InteractionSection>
  );
}

function WriteEndpointCard({
  contractAddress,
  endpoint,
  abiTypes,
}: {
  contractAddress: string;
  endpoint: Endpoint;
  abiTypes: Record<string, ABIType>;
}) {
  const { t } = useTranslation('smartContracts');
  const { wallet } = useExtension();
  const [open, setOpen] = useState(false);
  const [args, setArgs] = useState<Record<string, string>>({});
  const [callValue, setCallValue] = useState<{
    assetId: string;
    amount: string;
  }>({
    assetId: 'KLV',
    amount: '',
  });
  const amountRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasPayable =
    endpoint.payableInTokens && endpoint.payableInTokens.length > 0;

  const hasBytesError = (input: EndpointInput): boolean =>
    isBytesArgument(input.type) && validateBytes(args[input.name]) !== true;

  const nestedType = (input: EndpointInput) =>
    nestedBytesType(
      structArgumentName(input.type, abiTypes) ?? input.type,
      abiTypes,
      structType(input, abiTypes),
    );

  // A list that is no JSON list is named by the list rule, not this one.
  const hasNestedBytesError = (input: EndpointInput): boolean =>
    validateListArgument(args[input.name], input.type, abiTypes) === true &&
    validateNestedBytes(args[input.name], nestedType(input), abiTypes) !== true;

  const handleWrite = async () => {
    setLoading(true);
    setTxHash(null);
    setError(null);

    try {
      if (!wallet) {
        throw new Error(
          t('ContractInteraction.walletNotConnected', 'Wallet not connected'),
        );
      }

      // A variadic left empty is a call without its values.
      const missingInputs = endpoint.inputs.filter(
        input => !isVariadicArgument(input.type) && !args[input.name]?.trim(),
      );
      if (missingInputs.length > 0) {
        throw new Error(
          t('ContractInteraction.missingArguments', {
            args: missingInputs.map(i => i.name).join(', '),
            defaultValue: 'Missing required arguments: {{args}}',
          }),
        );
      }

      const badBytes = endpoint.inputs.filter(hasBytesError);
      if (badBytes.length > 0) {
        // Names last: the error mapper capitalises the first letter.
        throw new Error(
          `${BYTES_ERROR} (${badBytes.map(i => i.name).join(', ')})`,
        );
      }

      // Without this a struct that is not JSON goes out as an empty argument.
      const badStructs = endpoint.inputs.filter(
        input => structType(input, abiTypes) && !isJsonObject(args[input.name]),
      );
      if (badStructs.length > 0) {
        throw new Error(
          `${STRUCT_ERROR} (${badStructs.map(i => i.name).join(', ')})`,
        );
      }

      // Without this a missing or mistyped key shifts every field after it,
      // and a value the encoder throws on leaves its field or list item out.
      for (const input of endpoint.inputs) {
        const problem = [
          validateVariadicArgument(args[input.name]?.trim(), input.type),
          validateStructArgument(
            args[input.name],
            structArgumentName(input.type, abiTypes),
            abiTypes,
          ),
          validateListArgument(args[input.name], input.type, abiTypes),
          validateStructListArgument(args[input.name], input.type, abiTypes),
        ].find(result => result !== true);
        if (problem) throw new Error(`${problem} (${input.name})`);
      }

      const badNested = endpoint.inputs.filter(hasNestedBytesError);
      if (badNested.length > 0) {
        throw new Error(
          `${NESTED_BYTES_ERROR} (${badNested.map(i => i.name).join(', ')})`,
        );
      }

      // Without this a value the encoder rejects goes out as an empty
      // argument, any text in a bool as true and an integer out of range wrapped.
      for (const input of endpoint.inputs) {
        const text = args[input.name];
        const problem = [
          validateBoolArgument(text, input.type),
          validateAddressArgument(text, input.type),
          validateIntegerArgument(text, input.type),
          validateTokenTypeArgument(text, input.type, abiTypes),
          validateEnumArgument(text, input.type, abiTypes),
          !argumentFails(
            text,
            input.type,
            { types: abiTypes },
            structType(input, abiTypes),
          ) || `Could not encode this value as ${input.type}`,
        ].find(result => result !== true);
        if (problem) throw new Error(`${problem} (${input.name})`);
      }

      const encodedArgs = buildEncodedArgs(endpoint.inputs, args, abiTypes);

      const metadata =
        encodedArgs.length > 0
          ? `${endpoint.name}@${encodedArgs.join('@')}`
          : endpoint.name;

      const parsedCallValue: Record<string, number> = {};
      if (hasPayable) {
        // A number input hands over an empty text for what it cannot read.
        if (amountRef.current?.validity?.badInput) {
          throw new Error(NUMBER_ERROR);
        }
        const typed = callValue.amount.trim();
        const amount = typedAmount(typed);
        // Zero and an amount that is not there need no precision.
        if (amount) {
          const assetId = callValue.assetId || 'KLV';
          const precision: unknown = await getPrecision(assetId);
          parsedCallValue[assetId] = smallestUnits(
            amount,
            typed,
            assetId,
            precision,
          );
        }
      }

      const encodedMetadata = Buffer.from(metadata, 'utf-8').toString('base64');

      const unsignedTx = await buildTransaction(
        [
          {
            type: 63, // SmartContract
            payload: {
              scType: 0, // Invoke
              address: contractAddress,
              callValue: parsedCallValue,
            },
          },
        ],
        [encodedMetadata],
      );

      const signedTx = await wallet.signTransaction(
        Transaction.fromTransaction(unsignedTx.result as any),
      );
      const txHashes = await broadcastOnce(
        () => wallet.broadcastTransactions([signedTx]),
        unsignedTx.txHash,
      );
      if (!txHashes) {
        toast.error(MAY_HAVE_BEEN_SENT);
        return;
      }

      const hash = txHashes[0] || unsignedTx.txHash;
      setTxHash(hash);
      toast.success(
        t(
          'ContractInteraction.transactionSent',
          'Transaction sent successfully',
        ),
      );
    } catch (err: any) {
      if (toastIfMultisigPending(err)) return;
      const failed = t(
        'ContractInteraction.status.failed',
        'Transaction failed',
      );
      const msg = err
        ? mapTransactionError(err, undefined, undefined, failed)
        : failed;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <EndpointCard>
      <EndpointHeader open={open} onClick={() => setOpen(o => !o)}>
        {endpoint.name}
      </EndpointHeader>
      {open && (
        <EndpointBody>
          {txHash && (
            <WriteResult
              hash={txHash}
              setHash={setTxHash}
              outputTypes={endpoint.outputs?.map(o => o.type)}
            />
          )}

          {endpoint.inputs.map(input => {
            const isBytes = isBytesArgument(input.type);
            const struct = structArgumentName(input.type, abiTypes);
            const placeholder = struct
              ? structPlaceholder(abiTypes[struct]?.fields)
              : input.type;
            return (
              <InputGroup key={input.name}>
                <InputLabel>
                  {input.name} <span>({input.type})</span>
                </InputLabel>
                <InputField
                  placeholder={isBytes ? BYTES_PLACEHOLDER : placeholder}
                  value={args[input.name] || ''}
                  onChange={e =>
                    setArgs(prev => ({ ...prev, [input.name]: e.target.value }))
                  }
                />
                {isBytes && !hasBytesError(input) && (
                  <ResultLabel>{BYTES_HINT}</ResultLabel>
                )}
                {hasBytesError(input) && (
                  <ResultBox isError>{BYTES_ERROR}</ResultBox>
                )}
                {nestedType(input) && !hasNestedBytesError(input) && (
                  <ResultLabel>{NESTED_BYTES_HINT}</ResultLabel>
                )}
                {hasNestedBytesError(input) && (
                  <ResultBox isError>{NESTED_BYTES_ERROR}</ResultBox>
                )}
              </InputGroup>
            );
          })}

          {hasPayable && (
            <CallValueSection>
              <InputLabel>
                {t('ContractInteraction.callValue', 'Call Value')}
              </InputLabel>
              <CallValueRow>
                <InputGroup>
                  <InputLabel>
                    {t('ContractInteraction.assetId', 'Asset ID')}{' '}
                    <span>
                      {t('ContractInteraction.assetIdHint', '(token to send)')}
                    </span>
                  </InputLabel>
                  <InputField
                    placeholder="KLV"
                    value={callValue.assetId}
                    onChange={e =>
                      setCallValue(prev => ({
                        ...prev,
                        assetId: e.target.value,
                      }))
                    }
                  />
                </InputGroup>
                <InputGroup>
                  <InputLabel>
                    {t('ContractInteraction.amount', 'Amount')}
                  </InputLabel>
                  <InputField
                    ref={amountRef}
                    placeholder="0"
                    type="number"
                    value={callValue.amount}
                    onChange={e =>
                      setCallValue(prev => ({
                        ...prev,
                        amount: e.target.value,
                      }))
                    }
                  />
                </InputGroup>
              </CallValueRow>
            </CallValueSection>
          )}

          <WriteButton onClick={handleWrite} disabled={loading}>
            {loading && <Spinner />}
            {loading
              ? t('ContractInteraction.sending', 'Sending...')
              : t('ContractInteraction.write', 'Write')}
          </WriteButton>

          {error && (
            <OutputRow>
              <ResultLabel>
                {t('ContractInteraction.error', 'Error')}
              </ResultLabel>
              <ResultBox isError>{error}</ResultBox>
            </OutputRow>
          )}
        </EndpointBody>
      )}
    </EndpointCard>
  );
}
