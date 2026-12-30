import { useMulticontract } from '@/contexts/contract/multicontract';
import { useExtension } from '@/contexts/extension';
import { IAsset, ICollectionList } from '@/types';
import {
  useDebounce,
  useDidUpdateEffect,
  useFetchPartial,
} from '@/utils/hooks';
import { getPrecision } from '@/utils/precisionFunctions';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, useEffect, useRef, useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { toast } from 'react-toastify';
import { IContractProps } from '.';
import FormInput from '../FormInput';
import RemoveButton from '../RemoveButton';
import { KDASelect } from '../KDASelect';
import {
  ButtonContainer,
  FormBody,
  FormSection,
  PackRange,
  SectionTitle,
} from '../styles';
import {
  PACK_CURRENCY_DUPLICATE,
  parseDates,
  parsePackInfo,
  parseWhitelistInfo,
  removeWrapper,
} from './utils';
import { ADDRESS_TAKEN, useUniqueRowKeys } from './utils/uniqueRows';
import { ITOTooltips as tooltip } from './utils/tooltips';
import { Pack, PackInfo, WhitelistInfo } from './utils/types';

export type ConfigITOData = {
  receiverAddress: string;
  kda: string;
  maxAmount: number;
  status: number;
  packInfo: PackInfo;
  defaultLimitPerAddress: number;
  whitelistStatus: number;
  whitelistInfo: WhitelistInfo;
  whitelistStartTime: number;
  whitelistEndTime: number;
  startTime?: number;
  endTime: number;
  startTimeStartNow?: boolean;
};

interface ISectionProps {
  walletAddress?: string;
  collection?: ICollectionList;
}

type PackCurrency = Pick<IAsset, 'assetId' | 'precision'>;

const CURRENCY_LOADING = 'Loading this currency';
const CURRENCY_FAILED = 'Could not load this currency';
const CURRENCY_MESSAGES = [
  PACK_CURRENCY_DUPLICATE,
  CURRENCY_LOADING,
  CURRENCY_FAILED,
];

// parsePackInfo sends the id in upper case, so that is the one looked up.
const currencyKey = (currencyId: unknown): string =>
  typeof currencyId === 'string' ? currencyId.toUpperCase() : '';

export const statusOptions = [
  {
    label: 'ActiveITO (1)',
    value: 1,
  },
  {
    label: 'PausedITO (2)',
    value: 2,
  },
];

export const parseConfigITO = (data: ConfigITOData, isNFT?: boolean): void => {
  parsePackInfo(data, isNFT);
  parseWhitelistInfo(data);
  parseDates(data);
};

const ConfigITO: React.FC<PropsWithChildren<IContractProps>> = ({
  formKey,
  handleFormSubmit,
}) => {
  const { handleSubmit, watch } = useFormContext<ConfigITOData>();

  const { walletAddress } = useExtension();

  const { queue } = useMulticontract();

  const collection = queue.find(item => item.elementId === formKey)?.collection;

  const onSubmit = async (data: ConfigITOData) => {
    const dataCopy = JSON.parse(JSON.stringify(data));
    try {
      parseConfigITO(dataCopy, collection?.isNFT);
      await handleFormSubmit(dataCopy);
    } catch (e: any) {
      toast.error(e.message);
      console.error(e);
      return;
    }
  };

  const sectionProps = { walletAddress, collection };

  return (
    <FormBody onSubmit={handleSubmit(onSubmit)} key={formKey}>
      <KDASelect
        required
        validateFields={['maxAmount', 'defaultLimitPerAddress']}
      />
      {collection && (
        <>
          <MainSection {...sectionProps} />
          <WhitelistConfigSection {...sectionProps} />
          <WhitelistSection
            precision={collection.isNFT ? 0 : collection.precision}
          />
          <PackInfoSection collection={collection} />
        </>
      )}
    </FormBody>
  );
};

const MainSection: React.FC<PropsWithChildren<ISectionProps>> = ({
  walletAddress,
  collection,
}) => {
  return (
    <FormSection>
      <FormInput
        name="receiverAddress"
        title="Receiver Address"
        span={2}
        dynamicInitialValue={walletAddress}
        tooltip={tooltip.receiverAddress}
        required
      />
      <FormInput
        name="startTime"
        title="Start Time"
        type="datetime-local"
        tooltip={tooltip.startTime}
      />
      <FormInput
        name="endTime"
        title="End Time"
        type="datetime-local"
        tooltip={tooltip.endTime}
      />
      <FormInput
        name="maxAmount"
        title="Max Amount"
        type="number"
        tooltip={tooltip.maxAmount}
        precision={collection?.isNFT ? 0 : collection?.precision}
      />
      <FormInput
        name="status"
        title="Status"
        type="dropdown"
        options={statusOptions}
        tooltip={tooltip.status}
        required
      />
    </FormSection>
  );
};

const WhitelistConfigSection: React.FC<PropsWithChildren<ISectionProps>> = ({
  walletAddress,
  collection,
}) => {
  return (
    <FormSection>
      <SectionTitle>
        <span>Whitelist Settings</span>
      </SectionTitle>
      <FormInput
        name="whitelistStartTime"
        title="Whitelist Start Time"
        type="datetime-local"
        tooltip={tooltip.whitelistStartTime}
      />
      <FormInput
        name="whitelistEndTime"
        title="Whitelist End Time"
        type="datetime-local"
        tooltip={tooltip.whitelistEndTime}
      />
      <FormInput
        name="defaultLimitPerAddress"
        title="Default Limit Per Address"
        type="number"
        tooltip={tooltip.defaultLimitPerAddress}
        precision={collection?.isNFT ? 0 : collection?.precision}
      />
      <FormInput
        name="whitelistStatus"
        title="Whitelist Status"
        type="dropdown"
        options={statusOptions}
        dynamicInitialValue={2}
        tooltip={tooltip.whitelistStatus}
      />
    </FormSection>
  );
};

export const WhitelistSection: React.FC<
  PropsWithChildren<{ top?: number; precision?: number }>
> = ({ top, precision }) => {
  const { control, getValues } = useFormContext<any>();
  const router = useRouter();
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'whitelistInfo',
  });
  const addressRule = useUniqueRowKeys(
    'whitelistInfo',
    'address',
    ADDRESS_TAKEN,
  );
  return (
    <FormSection>
      <SectionTitle>
        <span>Whitelist</span>
      </SectionTitle>
      {fields.map((field, index) => (
        <FormSection key={field.id} inner top={top}>
          <SectionTitle>
            <RemoveButton
              label={`Remove whitelisted address ${index + 1}`}
              onClick={() =>
                removeWrapper({ index, remove, getValues, router })
              }
            />
            Whitelisted Address {index + 1}
          </SectionTitle>
          <FormInput
            name={`whitelistInfo[${index}].address`}
            title={`Address`}
            span={2}
            tooltip={tooltip.whitelistInfo.address}
            propsValidate={() => addressRule(index)}
          />
          <FormInput
            name={`whitelistInfo[${index}].limit`}
            title={`Limit`}
            type="number"
            precision={precision}
            span={2}
            tooltip={tooltip.whitelistInfo.limit}
          />
        </FormSection>
      ))}
      <ButtonContainer type="button" onClick={() => append({})}>
        Add Address
      </ButtonContainer>
    </FormSection>
  );
};

export const PackInfoSection: React.FC<
  PropsWithChildren<{ top?: number; collection?: ICollectionList }>
> = ({ top, collection }) => {
  const { control, watch, trigger, getValues, getFieldState, formState } =
    useFormContext<any>();
  const {
    fields,
    append: appendPackInfo,
    remove: removePackInfo,
  } = useFieldArray({
    control,
    name: 'packInfo',
  });

  const getOrder = (num: number) => {
    switch (num) {
      case 1:
        return '1st';
      case 2:
        return '2nd';
      case 3:
        return '3rd';
      default:
        return `${num}th`;
    }
  };

  const [filterAssets, fetchPartialAsset, loading, setLoading] =
    useFetchPartial<IAsset>('assets', 'assets/list', 'assetId', {
      type: 'Fungible',
    });
  const [assetInput, setAssetInput] = useState<string>('');
  // Keyed by asset id, so a block keeps its currency when blocks move or go.
  // Refs, not state: the currency rule can run before the next render.
  const currencies = useRef<Record<string, PackCurrency>>({});
  const failedCurrencies = useRef<Record<string, boolean>>({});
  const lookups = useRef(new Set<string>());
  const [settled, setSettled] = useState(0);
  const debouncedAssetInput = useDebounce(assetInput, 500);

  const currencyName = (index: number) => `packInfo[${index}].currencyId`;
  const currencyKeys = fields.map((_, index) =>
    currencyKey(watch(currencyName(index))),
  );
  const debouncedKeys = useDebounce(JSON.stringify(currencyKeys), 500);

  // Packs of an unknown currency are not shown, so they must not be sent.
  // Two blocks in one currency reach the node as one: the last would win.
  const checkCurrency = (currencyId: unknown, index: number): true | string => {
    const key = currencyKey(currencyId);
    const blocks: { currencyId?: unknown }[] = getValues('packInfo') || [];
    const shared = blocks.some(
      (block, other) =>
        other !== index && currencyKey(block?.currencyId) === key,
    );
    if (key && shared) return PACK_CURRENCY_DUPLICATE;
    if (currencies.current[key]) return true;
    return key && !failedCurrencies.current[key]
      ? CURRENCY_LOADING
      : CURRENCY_FAILED;
  };

  // Answers are stored by id, so a late one cannot land on another currency.
  const lookUpCurrency = async (key: string) => {
    lookups.current.add(key);
    try {
      const precision = await getPrecision(key);
      if (!Number.isInteger(precision) || precision < 0) {
        throw new Error(CURRENCY_FAILED);
      }
      currencies.current[key] = { assetId: key, precision };
    } catch {
      failedCurrencies.current[key] = true;
      // Shown at once, not only on the next submit.
      const blocks: { currencyId?: unknown }[] = getValues('packInfo') || [];
      const names = blocks
        .map((block, index) =>
          currencyKey(block?.currencyId) === key ? currencyName(index) : '',
        )
        .filter(Boolean);
      if (names.length) trigger(names);
    }
    lookups.current.delete(key);
    setSettled(count => count + 1);
  };

  useEffect(() => {
    if (debouncedAssetInput) {
      setLoading(true);
      fetchPartialAsset(debouncedAssetInput);
    }
  }, [debouncedAssetInput]);

  // A block from a link or a typed id was never picked from the list.
  useEffect(() => {
    (JSON.parse(debouncedKeys || '[]') as string[]).forEach(key => {
      if (key && !currencies.current[key] && !lookups.current.has(key)) {
        lookUpCurrency(key);
      }
    });
  }, [debouncedKeys]);

  // A check that ran before the answer came leaves its message behind.
  useEffect(() => {
    const stale = currencyKeys
      .map((_, index) => currencyName(index))
      .filter((name, index) => {
        const message = getFieldState(name, formState).error?.message;
        return (
          CURRENCY_MESSAGES.includes(message as string) &&
          message !== checkCurrency(currencyKeys[index], index)
        );
      });
    if (stale.length) trigger(stale);
  });

  // The block that had the currency first was not checked when another one
  // took it. Once per change: a check per render could go on without end.
  const sharedNames = currencyKeys
    .map((key, index) =>
      key && currencyKeys.indexOf(key) !== currencyKeys.lastIndexOf(key)
        ? currencyName(index)
        : '',
    )
    .filter(Boolean);
  useEffect(() => {
    if (sharedNames.length) trigger(sharedNames);
  }, [sharedNames.join(), settled]);

  return (
    <FormSection>
      <SectionTitle>
        <span>Pack Info</span>
      </SectionTitle>
      {fields.map((field, index) => {
        const currencyId = watch(currencyName(index));
        const currency = currencies.current[currencyKeys[index]];

        return (
          <FormSection key={field.id} inner top={top}>
            <SectionTitle>
              <RemoveButton
                label={`Remove pack info ${index + 1}`}
                onClick={() => removePackInfo(index)}
              />
              Pack Info for {getOrder(index + 1)} Currency{' '}
              {currencyId ? `(${currencyId})` : ''}
            </SectionTitle>
            <FormInput
              name={currencyName(index)}
              title="Pack Currency ID"
              span={2}
              tooltip={tooltip.packInfo.packCurrency}
              type="dropdown"
              options={filterAssets.map(asset => ({
                value: asset.assetId,
                label: asset.assetId,
                asset: asset,
              }))}
              onInputChange={value => {
                setAssetInput(value);
              }}
              customOnChange={value => {
                const asset: IAsset | undefined = value?.asset;
                if (asset) {
                  currencies.current[currencyKey(asset.assetId)] = asset;
                  setSettled(count => count + 1);
                }
              }}
              loading={loading}
              propsValidate={() =>
                checkCurrency(getValues(currencyName(index)), index)
              }
              required
            />
            {currency && (
              <PackSection
                packInfoIndex={index}
                asset={collection}
                currency={currency}
              />
            )}
          </FormSection>
        );
      })}
      <ButtonContainer type="button" onClick={() => appendPackInfo({})}>
        {fields.length > 0 ? 'Add Packs in another currency' : 'Add Pack Info'}
      </ButtonContainer>
    </FormSection>
  );
};

const PackSection = ({
  packInfoIndex,
  asset,
  currency,
}: {
  packInfoIndex: number;
  asset?: ICollectionList;
  currency?: PackCurrency;
}) => {
  const { control, getValues, setValue, watch, trigger } =
    useFormContext<any>();

  const fieldArray = useFieldArray({
    control,
    name: `packInfo[${packInfoIndex}].packs`,
  });

  // Only the filled prices of this block: an empty field must not turn red
  // because a currency was picked.
  useDidUpdateEffect(() => {
    const packs: Pack[] = getValues(`packInfo[${packInfoIndex}].packs`) || [];
    const filled = packs
      .map((pack, index) =>
        pack?.price ? `packInfo[${packInfoIndex}].packs[${index}].price` : '',
      )
      .filter(Boolean);
    if (filled.length) trigger(filled);
  }, [currency?.assetId]);

  const { fields, replace, update, append: appendPack } = fieldArray;

  // The NFT packs seed themselves from a pack that is drawn: with none drawn
  // the list stayed empty and no amount was asked.
  useEffect(() => {
    if (asset?.isNFT && fields.length === 0) {
      replace([
        { amount: 1, price: 0 },
        { amount: 10, price: 0 },
      ]);
    }
  }, [asset?.isNFT]);

  const packType = watch(`packInfo[${packInfoIndex}].packType`);
  const isSinglePack = packType === 0;
  const lastPack = (fields &&
    fields?.length &&
    fields[fields?.length - 2]) as unknown as Pack;

  const renderPackItems = () => {
    if (asset?.isNFT) {
      return fields.map((field, index) => (
        <NFTPackItems
          key={field.id}
          packInfoIndex={packInfoIndex}
          packIndex={index}
          fieldArray={fieldArray}
          currency={currency}
        />
      ));
    } else {
      return (
        <>
          <FormInput
            title="Pack Value"
            name={`packInfo[${packInfoIndex}].packType`}
            type="dropdown"
            options={[
              { label: 'Fixed', value: 0 },
              { label: 'Variable', value: 1 },
            ]}
            dynamicInitialValue={packType === undefined ? 1 : undefined}
            span={2}
          />

          {isSinglePack ? (
            <SinglePackItem
              packInfoIndex={packInfoIndex}
              fieldArray={fieldArray}
              currency={currency}
              asset={asset}
            />
          ) : (
            <FungibleMultiPackItems
              packInfoIndex={packInfoIndex}
              fieldArray={fieldArray}
              currency={currency}
              asset={asset}
            />
          )}
        </>
      );
    }
  };

  return (
    <FormSection inner>
      <SectionTitle>
        <span>Packs</span>
      </SectionTitle>

      {renderPackItems()}

      <ButtonContainer
        type="button"
        onClick={() => {
          // An NFT pack is a fixed amount: a new one leaves the others alone.
          if (asset?.isNFT) {
            const packs: Pack[] =
              getValues(`packInfo[${packInfoIndex}].packs`) || [];
            const last = Number(packs[packs.length - 1]?.amount) || 1;
            appendPack({ amount: last * 10, price: 0 });
            return;
          }
          const updatedFields = (
            getValues(`packInfo[${packInfoIndex}].packs`) as unknown as Pack[]
          ).map((field, index) => {
            if (index === fields.length - 1) {
              return { amount: (lastPack?.amount || 0) * 10, price: 0 };
            }
            return {
              amount: field.amount,
              price: field.price,
            };
          });

          const newFields = [
            ...updatedFields,
            { amount: (lastPack?.amount || 0) * 10, price: 0 },
          ];

          replace(JSON.parse(JSON.stringify(newFields)));
        }}
      >
        Add Pack
      </ButtonContainer>
    </FormSection>
  );
};

const NFTPackItems = ({
  packInfoIndex,
  packIndex,
  fieldArray,
  currency,
  asset,
}: any) => {
  const { control, setValue } = useFormContext<any>();
  const { fields, remove: removePack, replace } = fieldArray;

  const lastPack = packIndex === fields?.length - 1;

  useEffect(() => {
    if (fields.length < 2) {
      replace([
        { amount: 1, price: 0 },
        { amount: 10, price: 0 },
      ]);
    }
  }, []);

  return (
    <FormSection inner>
      <SectionTitle>
        {fields.length > 2 && (
          <RemoveButton
            label={`Remove pack ${packIndex + 1}`}
            onClick={() => removePack(packIndex)}
          />
        )}
        Pack {packIndex + 1}
      </SectionTitle>
      <FormInput
        name={`packInfo[${packInfoIndex}].packs[${packIndex}].amount`}
        title={`Amount`}
        type="number"
        tooltip={tooltip.packInfo.packItem.amount}
        precision={0}
        required
      />
      <FormInput
        name={`packInfo[${packInfoIndex}].packs[${packIndex}].price`}
        title={`Price`}
        type="number"
        tooltip={tooltip.packInfo.packItem.price}
        precision={currency?.precision}
        required
      />
    </FormSection>
  );
};

const FungibleMultiPackItems = ({
  packInfoIndex,
  fieldArray,
  currency,
  asset,
}: any) => {
  const { control, setValue, trigger } = useFormContext<any>();
  const { fields, remove: removePack, replace } = fieldArray;

  useEffect(() => {
    if (fields.length < 2) {
      replace([
        { amount: 100, price: 0 },
        { amount: 0, price: 0 },
      ]);
    }
  }, []);

  return fields.map((field: any, index: number) => {
    const lastPack = index === fields?.length - 1;

    return (
      <FormSection inner key={field.id}>
        <SectionTitle>
          {fields.length > 2 && (
            <RemoveButton
              label={`Remove pack ${index + 1}`}
              onClick={() => removePack(index)}
            />
          )}
          Pack {index + 1}
        </SectionTitle>
        <PackRange>
          <FormInput
            name={
              index === 0
                ? `packInfo[${packInfoIndex}].firstAmount`
                : `packInfo[${packInfoIndex}].packs[${index - 1}].amount`
            }
            title={`From`}
            type="number"
            tooltip={tooltip.packInfo.packItem.amount}
            value={index === 0 ? 0 : undefined}
            precision={asset?.precision}
            disabled={index === 0}
            required={index !== 0}
          />
          <span>to</span>
          <FormInput
            name={`packInfo[${packInfoIndex}].packs[${index}].amount`}
            title={`To`}
            type={index === fields.length - 1 ? 'text' : 'number'}
            tooltip={tooltip.packInfo.packItem.amount}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const target = e.target;
              const value = Number(target.value);

              if (!value || isNaN(value)) {
                return;
              }

              setValue(
                `packInfo[${packInfoIndex}].packs[${index}].amount`,
                value,
              );

              trigger('packInfo');
            }}
            dynamicInitialValue={lastPack ? 'Infinity' : fields[index].amount}
            required={!lastPack}
            precision={asset?.precision}
            disabled={lastPack}
          />
        </PackRange>
        <FormInput
          name={`packInfo[${packInfoIndex}].packs[${index}].price`}
          title={`Price`}
          type="number"
          tooltip={tooltip.packInfo.packItem.price}
          precision={currency?.precision}
          required
        />
      </FormSection>
    );
  });
};

const SinglePackItem = ({
  packInfoIndex,
  fieldArray,
  currency,
  asset,
}: any) => {
  const { control, setValue } = useFormContext<any>();
  const { fields, remove: removePack, replace } = fieldArray;

  // One pack is what a link or a restored form brings: it keeps its values.
  useEffect(() => {
    if (fields.length !== 1) replace([{ amount: 100, price: 0 }]);
  }, []);

  return (
    <FormSection inner>
      <SectionTitle>Pack {1}</SectionTitle>
      <FormInput
        name={`packInfo[${packInfoIndex}].packs[0].amount`}
        title={`Amount`}
        type="number"
        tooltip={tooltip.packInfo.packItem.amount}
        precision={asset?.precision}
        required
      />
      <FormInput
        name={`packInfo[${packInfoIndex}].packs[0].price`}
        title={`Price`}
        type="number"
        tooltip={tooltip.packInfo.packItem.price}
        precision={currency?.precision}
        required
      />
    </FormSection>
  );
};

export default ConfigITO;
