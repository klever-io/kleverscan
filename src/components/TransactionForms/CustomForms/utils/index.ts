import { IRoyalties } from '@/types';
import { setQueryAndRouter } from '@/utils';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { NextParsedUrlQuery } from 'next/dist/server/request-meta';
import { cleanEmptyValues } from '../../FormInput';
import { Pack, PackInfo, WhitelistInfo } from './types';

export const parseSplitRoyalties = (data: any): void => {
  if (!data.royalties) {
    return;
  }

  if (data?.splitRoyalties) {
    delete data.splitRoyalties;
  }
  if (data?.transferPercentage) {
    delete data.transferPercentage;
  }

  if (!Array.isArray(data.royalties?.splitRoyalties)) {
    return;
  }
  if (data.royalties.splitRoyalties.length === 0) {
    data.royalties.splitRoyalties = {};
    return;
  }
  const splitRoyaltiesReference = data.royalties.splitRoyalties;

  delete data.royalties.splitRoyalties;

  const splitRoyalties: { [key: string]: any } = {};

  splitRoyaltiesReference.forEach((item: any) => {
    const address = item?.address;
    delete item?.address;
    splitRoyalties[address] = item;
  });

  data.royalties.splitRoyalties = splitRoyalties;
};

export const parseTickerName = (data: any) => {
  data.ticker = data.ticker.toUpperCase();
  return;
};
export const parseURIs = (data: any) => {
  if (data.uris === undefined) {
    return;
  }

  const urisReference = data.uris;
  if (urisReference.length === 0) {
    delete data.uris;
    return;
  }

  const uris: { [key: string]: string } = {};
  urisReference.forEach((item: any) => {
    const label = item?.label;
    uris[label] = item?.uri || item?.value;
  });
  data.uris = uris;
  return uris;
};

export const parseStaking = (data: any): void => {
  if (data.staking === undefined) {
    return;
  }

  if (data.staking.interestType !== undefined) {
    data.staking.interestType = data.staking.interestType ? 1 : 0;
  }
};

export const parseProperties = (data: any): void => {
  if (data.properties === undefined) {
    return;
  }

  const propertiesReference = data.properties;

  delete data.properties;

  if (Object.keys(propertiesReference).length === 0) return;

  const properties: {
    [key: string]: boolean;
  } = {};

  Object.keys(propertiesReference).forEach(key => {
    const label = key;
    properties[label] = Boolean(propertiesReference[key]);
  });

  data.properties = properties;
};

export const parseKDAFeePool = (data: any): void => {
  if (data.kdaPool === undefined) {
    return;
  }

  const quotient = data.kdaPool.quotient;

  delete data.kdaPool.quotient;

  data.kdaPool.fRatioKDA = quotient;
  data.kdaPool.fRatioKLV = 1;
};

export const PACK_CURRENCY_DUPLICATE =
  'This currency is already used in another block';

export const parsePackInfo = (data: any, isNFT?: boolean): void => {
  if (data.packInfo === undefined) {
    return;
  }

  const packInfoReference = data.packInfo;

  // The node keeps one block per currency: a second one would replace the
  // first without a word. Checked first, so a refusal leaves data as it was.
  const labels: string[] = packInfoReference.map((item: any) =>
    item.currencyId.toUpperCase(),
  );
  const duplicate = labels.find(
    (label, index) => labels.indexOf(label) !== index,
  );
  if (duplicate !== undefined) {
    throw new Error(`${PACK_CURRENCY_DUPLICATE}: ${duplicate}`);
  }

  delete data.packInfo;

  if (packInfoReference.length === 0) return;

  const packInfo: PackInfo = {};

  packInfoReference.forEach((item: any, index: number) => {
    const label = labels[index];
    const parsedPacks = item.packs.map((pack: Pack, index: number) => {
      if (item.packs.length > 1 && index === item.packs.length - 1 && !isNFT) {
        return {
          amount: item.packs[index - 1]?.amount + 1,
          price: pack.price,
        };
      }
      return pack;
    });
    packInfo[label] = {
      packs: parsedPacks,
    };
  });

  data.packInfo = packInfo;
};

export const parseWhitelistInfo = (data: any): void => {
  if (data.whitelistInfo === undefined) {
    return;
  }

  const whitelistInfoReference = data.whitelistInfo;

  delete data.whitelistInfo;

  if (whitelistInfoReference.length === 0) return;

  const whitelistInfo: WhitelistInfo = {};

  whitelistInfoReference.forEach((item: any) => {
    const address = item.address;
    whitelistInfo[address] = {
      limit: item.limit,
    };
  });

  data.whitelistInfo = whitelistInfo;
};

export const parseDates = (data: any): void => {
  if (
    data.startTime === undefined &&
    data.endTime === undefined &&
    data.whitelistStartTime === undefined &&
    data.whitelistEndTime === undefined
  ) {
    return;
  }

  if (data.startTime !== undefined) {
    data.startTime = new Date(data.startTime).getTime() / 1000;
  }

  if (data.endTime !== undefined) {
    data.endTime = new Date(data.endTime).getTime() / 1000;
  }

  if (data.whitelistStartTime !== undefined) {
    data.whitelistStartTime =
      new Date(data.whitelistStartTime).getTime() / 1000;
  }

  if (data.whitelistEndTime !== undefined) {
    data.whitelistEndTime = new Date(data.whitelistEndTime).getTime() / 1000;
  }

  if (data.startTime !== undefined && data.endTime !== undefined) {
    if (data.startTime > data.endTime) {
      throw new Error('Start date must be before end date');
    }

    if (data.startTime < new Date().getTime() / 1000) {
      throw new Error(
        'Start date must be in the future, if you want to start now, leave the field blank',
      );
    }
  }

  if (
    data.whitelistStartTime !== undefined &&
    data.whitelistEndTime !== undefined
  ) {
    if (data.whitelistStartTime > data.whitelistEndTime) {
      throw new Error('Whitelist start time must be before whitelist end time');
    }

    if (data.whitelistStartTime < new Date().getTime() / 1000) {
      throw new Error(
        'Whitelist start time must be in the future, if you want to start now, leave the field blank',
      );
    }
  }
};

export const parseKda = (contractValues: any, contractType: string) => {
  const parsedValues = { ...contractValues };
  if (parsedValues.collection) {
    parsedValues['kda'] = parsedValues.collection;
    delete parsedValues.collection;
  }
  if (parsedValues.collectionAssetID) {
    parsedValues['kda'] += `/${parsedValues.collectionAssetID}`;
  }
  if ('collectionAssetID' in parsedValues) {
    delete parsedValues.collectionAssetID;
  }

  if (
    contractType === 'AssetTriggerContract' ||
    contractType === 'SellContract'
  ) {
    parsedValues['assetId'] = parsedValues['kda'];

    delete parsedValues.kda;
  }
  return parsedValues;
};

export const parseUndefinedValues = (contractValues: any) => {
  if (!contractValues.startTime) {
    delete contractValues.startTime;
  }
  if (!contractValues.endTime) {
    delete contractValues.endTime;
  }
};

export const percentageProps = {
  min: 0,
  max: 100,
  precision: 2,
};

export const parseStringToNumberSupply = (data: any): void => {
  if (data.maxSupply && data.maxSupply !== '') {
    const maxSupply = parseFloat(
      data?.maxSupply?.toString()?.replace(/,/g, ''),
    );
    data.maxSupply = maxSupply;
  }
  if (data.initialSupply && data.initialSupply !== '') {
    const initialSupply = parseFloat(
      data?.initialSupply?.toString()?.replace(/,/g, ''),
    );
    data.initialSupply = initialSupply;
  }
  if (data.maxAmount && data.maxAmount !== '') {
    const maxAmount = parseInt(
      data?.maxAmount?.toString()?.replace(/,/g, ''),
      10,
    );
    data.maxAmount = maxAmount;
  }
};

const SPLIT_KEYS = [
  'percentTransferPercentage',
  'percentTransferFixed',
  'percentMarketPercentage',
  'percentMarketFixed',
  'percentITOPercentage',
  'percentITOFixed',
] as const;

export type ISplitRoyaltyForm = { address: string } & Record<
  (typeof SPLIT_KEYS)[number],
  number
>;

export interface IRoyaltiesForm {
  address: string;
  transferFixed: number;
  marketPercentage: number;
  marketFixed: number;
  itoPercentage: number;
  itoFixed: number;
  transferPercentage: { amount: number; percentage: number }[];
  splitRoyalties: ISplitRoyaltyForm[];
}

// The royalties an asset has on chain, in the units the inputs show: the
// reverse of precisionParse. The API leaves out a value that is 0.
export const royaltiesFormValues = (
  royalties: IRoyalties | undefined,
  precision: number | undefined,
): IRoyaltiesForm | undefined => {
  if (!royalties) return undefined;

  const rows: { amount?: number; percentage?: number }[] =
    royalties.transferPercentage ?? [];
  // An amount cannot be shown without the precision of its asset.
  if (precision === undefined && rows.some(row => row?.amount)) {
    return undefined;
  }

  const klv = (value?: number) => (value || 0) / 10 ** KLV_PRECISION;
  const percent = (value?: number) =>
    (value || 0) / 10 ** percentageProps.precision;

  return {
    address: royalties.address ?? '',
    transferFixed: klv(royalties.transferFixed),
    marketPercentage: percent(royalties.marketPercentage),
    marketFixed: klv(royalties.marketFixed),
    itoPercentage: percent(royalties.itoPercentage),
    itoFixed: klv(royalties.itoFixed),
    transferPercentage: rows.map(row => ({
      amount: (row?.amount || 0) / 10 ** (precision ?? 0),
      percentage: percent(row?.percentage),
    })),
    splitRoyalties: (royalties.splitRoyalties ?? []).map(split => ({
      address: split.address,
      ...(Object.fromEntries(
        SPLIT_KEYS.map(key => [key, percent(split[key])]),
      ) as Record<(typeof SPLIT_KEYS)[number], number>),
    })),
  };
};

// What the royalties inputs and their two row lists read from the form.
export const royaltiesFill = (current: IRoyaltiesForm) => ({
  royalties: current,
  transferPercentage: current.transferPercentage.map(() => ({})),
});

// An input holds a number or its text; an emptied one equals no number.
const sameInput = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  const blank = (value: unknown) =>
    value === '' || value === null || value === undefined;
  if (blank(a) || blank(b)) return blank(a) && blank(b);
  return Number(a) === Number(b);
};

type RoyaltyRow = Record<string, unknown>;
export type RoyaltyList = 'transferPercentage' | 'splitRoyalties';

// What `typed` holds for a list the user added a row to or removed one from.
export const rowsChanged = (list: string) => `royalties.${list}[]`;

export interface IRoyaltiesRefill {
  writes: [string, unknown][];
  // Lists left as the user has them while the asset now has other rows.
  kept: RoyaltyList[];
  // Lists the asset now has as they stand on screen, on other rows than they
  // were filled with: what was typed in them is the asset's own from here.
  settled: RoyaltyList[];
}

// The royalties of the asset changed under an open form: an input the user
// left alone takes the new value. `typed` names the inputs changed by hand.
export const royaltiesRefill = (
  filled: IRoyaltiesForm,
  form: Partial<Record<keyof IRoyaltiesForm, unknown>> | undefined,
  next: IRoyaltiesForm,
  typed: ReadonlySet<string>,
): IRoyaltiesRefill => {
  const writes: [string, unknown][] = [];
  const kept: RoyaltyList[] = [];
  const settled: RoyaltyList[] = [];
  // A value typed back to what was filled in is still the user's. A cell the
  // form holds nothing for has no input on screen: nobody typed it away.
  const touched = (name: string, was: unknown, shown: unknown) =>
    typed.has(name) || (shown !== undefined && !sameInput(was, shown));
  const cell = (name: string, was: unknown, shown: unknown, now: unknown) => {
    if (!touched(name, was, shown) && !sameInput(shown, now)) {
      writes.push([name, now]);
    }
  };

  const { transferPercentage, splitRoyalties, ...fields } = next;
  (Object.keys(fields) as (keyof typeof fields)[]).forEach(key =>
    cell(`royalties.${key}`, filled[key], form?.[key], fields[key]),
  );

  const lists = { transferPercentage, splitRoyalties };
  (Object.keys(lists) as RoyaltyList[]).forEach(list => {
    const was: RoyaltyRow[] = filled[list];
    const now: RoyaltyRow[] = lists[list];
    const rows = form?.[list];
    const shown: RoyaltyRow[] = Array.isArray(rows) ? rows : [];
    // What is on screen is what the asset has now, cell by cell. An empty
    // number input ('' or NaN) goes out as nothing, which the asset holds as 0.
    const asSent = (value: unknown) =>
      value === '' || Number.isNaN(value) ? 0 : value;
    const inStep =
      shown.length === now.length &&
      now.every((row, index) =>
        Object.keys(row).every(
          key =>
            shown[index]?.[key] === undefined ||
            sameInput(asSent(shown[index]?.[key]), row[key]),
        ),
      );
    // The user's rows stay as they are; noted when the asset has other ones.
    const keep = () => {
      if (JSON.stringify(now) === JSON.stringify(was)) return;
      (inStep ? settled : kept).push(list);
    };
    // Rows were added or removed by hand: which row is which is not known.
    if (typed.has(rowsChanged(list))) return keep();
    const rowsMatch = (other: RoyaltyRow[]) =>
      other.length === was.length &&
      other.every((row, index) => row?.address === was[index].address);
    const name = (index: number, key: string) =>
      `royalties.${list}[${index}].${key}`;

    // The same rows before, after and on screen: cell by cell.
    if (rowsMatch(shown) && rowsMatch(now)) {
      // Transfer rows are told apart by their amount alone: with another
      // amount at a place, a cell typed there may belong to another row.
      const otherAmounts =
        list === 'transferPercentage' &&
        now.some((row, index) => !sameInput(row.amount, was[index].amount));
      const edited = was.some((row, index) =>
        Object.keys(row).some(key =>
          touched(name(index, key), row[key], shown[index]?.[key]),
        ),
      );
      if (otherAmounts && edited) return keep();
      now.forEach((row, index) =>
        Object.keys(row).forEach(key =>
          cell(
            name(index, key),
            was[index][key],
            shown[index]?.[key],
            row[key],
          ),
        ),
      );
      return;
    }

    // Other rows: taken whole, unless a row was edited, added or removed.
    const untouched =
      rowsMatch(shown) &&
      !Array.from(typed).some(typedName =>
        typedName.startsWith(`royalties.${list}[`),
      ) &&
      was.every((row, index) =>
        Object.keys(row).every(
          key => !touched(name(index, key), row[key], shown[index]?.[key]),
        ),
      );
    if (!untouched) return keep();
    writes.push([`royalties.${list}`, now]);
    if (list === 'transferPercentage') {
      writes.push(['transferPercentage', now.map(() => ({}))]);
    }
  });

  return { writes, kept, settled };
};

// A trigger type change empties the form, while the picker goes on showing
// the asset: the form keeps the asset it holds, in the shape a pick writes.
export const heldAsset = (
  values: Record<string, any>,
): Record<string, unknown> => {
  if (!values.collection) return {};
  const id = values.collectionAssetId;
  return id === undefined || id === null || id === ''
    ? { collection: values.collection }
    : { collection: values.collection, collectionAssetId: id };
};

// RemoveButton sets this for the length of its click: a queue and a hidden
// form write no link, and a plain function cannot ask which one it is in.
let linkWrites = true;

export const withLinkWrites = (allowed: boolean, run: () => void): void => {
  const before = linkWrites;
  linkWrites = allowed;
  try {
    run();
  } finally {
    linkWrites = before;
  }
};

interface RemoveWrapperParams {
  index: number;
  remove: (index: number) => void;
  getValues: () => any;
  router: any;
}

export const removeWrapper = ({
  index,
  remove,
  getValues,
  router,
}: RemoveWrapperParams) => {
  remove(index);

  // The link is read by the visible form: another form's values in it would
  // become that form's asset.
  if (!linkWrites) return;

  const nonEmptyValues = cleanEmptyValues(getValues());

  let newQuery: NextParsedUrlQuery = router.query?.contract
    ? { contract: router.query?.contract }
    : {};

  newQuery = {
    ...newQuery,
    ...router.query,
    contractDetails: JSON.stringify(nonEmptyValues),
  };

  setQueryAndRouter(newQuery, router);
};

export function toByteArray(str: string) {
  const byteArray = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    byteArray.push(code & 0xff);
  }
  return byteArray;
}
