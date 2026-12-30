import { mapTransactionError } from '@/utils/transactionError';
import { TXType } from '@klever/connect';
import { buildTransaction, getType, precisionParse } from '../utils';

const mockPrecisions: Record<string, number> = {
  KLV: 6,
  KFI: 6,
  TKN: 2,
  NFT: 0,
  OCT: 8,
};

jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(async (id: string) => mockPrecisions[id]),
}));

describe('getType', () => {
  it('strips the Contract suffix and maps to TXType', () => {
    expect(getType('TransferContract')).toBe(TXType.Transfer);
    expect(getType('CreateAssetContract')).toBe(TXType.CreateAsset);
  });

  it('maps Smart to SmartContract', () => {
    expect(getType('SmartContract')).toBe(TXType.SmartContract);
  });

  it('returns undefined for an unknown type', () => {
    expect(getType('NopeContract')).toBeUndefined();
  });
});

describe('precisionParse amounts', () => {
  it.each([['TransferContract'], ['FreezeContract'], ['AssetTriggerContract']])(
    '%s scales amount and value with the asset precision',
    async type => {
      const out = await precisionParse(
        { kda: 'TKN', amount: 0.01, value: 1.5 },
        type,
      );
      expect(out.amount).toBe(1);
      expect(out.value).toBe(150);
    },
  );

  it('prefers assetId over kda and defaults to KLV', async () => {
    const a = await precisionParse(
      { assetId: 'TKN', kda: 'OCT', amount: 1 },
      'TransferContract',
    );
    const b = await precisionParse({ amount: 1 }, 'TransferContract');
    expect(a.amount).toBe(100);
    expect(b.amount).toBe(1000000);
  });

  it('keeps zero, and non numbers, untouched', async () => {
    const out = await precisionParse(
      { kda: 'KLV', amount: 0, value: '5' },
      'TransferContract',
    );
    expect(out.amount).toBe(0);
    expect(out.value).toBe('5');
  });

  it('handles a fraction at full precision and a large value', async () => {
    const klv = await precisionParse(
      { kda: 'KLV', amount: 1.123456 },
      'TransferContract',
    );
    const big = await precisionParse(
      { kda: 'KLV', amount: 123456789.123456 },
      'TransferContract',
    );
    const oct = await precisionParse(
      { kda: 'OCT', amount: 0.12345678 },
      'TransferContract',
    );
    expect(klv.amount).toBe(1123456);
    expect(big.amount).toBe(123456789123456);
    expect(oct.amount).toBe(12345678);
  });

  it('sends an inexact float product as the exact integer', async () => {
    const run = async (amount: number) =>
      (await precisionParse({ kda: 'TKN', amount }, 'TransferContract')).amount;
    expect(await run(0.07)).toBe(7); // 0.07 * 100 = 7.000000000000001
    expect(await run(4.35)).toBe(435); // 434.99999999999994
    expect(await run(1.15)).toBe(115); // 114.99999999999999
  });

  it('refuses a third decimal instead of rounding it away', async () => {
    // 1.005 * 100 = 100.49999999999999, which used to be sent as 100.
    await expect(
      precisionParse({ kda: 'TKN', amount: 1.005 }, 'TransferContract'),
    ).rejects.toThrow(
      'Amount 1.005 has too many decimals, TKN allows at most 2',
    );
  });

  it('scales staking apr and kdaPool ratios on transfer-like contracts', async () => {
    const out = await precisionParse(
      {
        kda: 'TKN',
        staking: { apr: 12.34 },
        kdaPool: { fRatioKDA: 1.5, fRatioKLV: 2.5 },
      },
      'AssetTriggerContract',
    );
    expect(out.staking.apr).toBe(1234);
    expect(out.kdaPool.fRatioKDA).toBe(150);
    expect(out.kdaPool.fRatioKLV).toBe(2500000);
  });

  it('multiplies split royalties by 100 on transfer-like contracts', async () => {
    const out = await precisionParse(
      {
        kda: 'KLV',
        royalties: {
          splitRoyalties: { klv1a: { percentTransferPercentage: 1.5 } },
        },
      },
      'TransferContract',
    );
    expect(out.royalties.splitRoyalties.klv1a.percentTransferPercentage).toBe(
      150,
    );
  });

  const splitOf = async (value: unknown, type: string) => {
    const out = await precisionParse(
      {
        kda: 'KLV',
        royalties: { splitRoyalties: { klv1a: { percentITOFixed: value } } },
      },
      type,
    );
    return out.royalties.splitRoyalties.klv1a.percentITOFixed;
  };

  it.each([
    [4.35, 435], // 4.35 * 100 = 434.99999999999994
    [1.15, 115],
    [0.29, 29],
    [1.005, 100], // 100.49999999999999; the form allows two decimals
  ])('sends split royalty %s as the integer %s', async (value, expected) => {
    expect(await splitOf(value, 'CreateAssetContract')).toBe(expected);
    expect(await splitOf(value, 'AssetTriggerContract')).toBe(expected);
  });

  it.each([
    [1.5, 150],
    [100, 10000],
    [0, 0],
  ])(
    'leaves an exact split royalty product alone: %s',
    async (value, expected) => {
      expect(await splitOf(value, 'CreateAssetContract')).toBe(expected);
    },
  );

  it.each([
    [undefined, NaN],
    [NaN, NaN],
    [null, 0],
    ['', 0],
  ])(
    'keeps the outcome of an empty split royalty: %s',
    async (value, expected) => {
      expect(await splitOf(value, 'CreateAssetContract')).toBe(expected);
    },
  );

  it('fails the parse on a broken split royalty entry', async () => {
    await expect(
      precisionParse(
        { kda: 'KLV', royalties: { splitRoyalties: { klv1a: null } } },
        'AssetTriggerContract',
      ),
    ).rejects.toThrow(TypeError);
  });

  it('ignores an empty royalties object', async () => {
    const out = await precisionParse(
      { kda: 'KLV', royalties: {} },
      'TransferContract',
    );
    expect(out.royalties).toEqual({});
  });
});

describe('precisionParse other contracts', () => {
  it('VoteContract uses KLV precision', async () => {
    const out = await precisionParse({ amount: 2.5 }, 'VoteContract');
    expect(out.amount).toBe(2500000);
  });

  it('CreateAssetContract scales supplies, apr and royalties', async () => {
    const out = await precisionParse(
      {
        precision: 2,
        initialSupply: 10.5,
        maxSupply: 1000,
        staking: { apr: 3.25 },
        royalties: {
          transferFixed: 1.5,
          marketFixed: 0.5,
          itoFixed: 2,
          itoPercentage: 1.25,
          marketPercentage: 0.07,
          transferPercentage: [{ amount: 3, percentage: 4.35 }],
          splitRoyalties: { klv1a: { percentTransferPercentage: 2 } },
        },
      },
      'CreateAssetContract',
    );
    expect(out.initialSupply).toBe(1050);
    expect(out.maxSupply).toBe(100000);
    expect(out.staking.apr).toBe(325);
    expect(out.royalties.transferFixed).toBe(1500000);
    expect(out.royalties.marketFixed).toBe(500000);
    expect(out.royalties.itoFixed).toBe(2000000);
    expect(out.royalties.itoPercentage).toBe(125);
    expect(out.royalties.marketPercentage).toBe(7);
    expect(out.royalties.transferPercentage[0]).toEqual({
      amount: 300,
      percentage: 435,
    });
    expect(out.royalties.splitRoyalties.klv1a.percentTransferPercentage).toBe(
      200,
    );
  });

  it('CreateAssetContract defaults precision to 0', async () => {
    const out = await precisionParse(
      { initialSupply: 5, maxSupply: 9 },
      'CreateAssetContract',
    );
    expect(out.initialSupply).toBe(5);
    expect(out.maxSupply).toBe(9);
  });

  it.each([['CreateValidatorContract'], ['ValidatorConfigContract']])(
    '%s scales commission by 2 and max delegation by KLV precision',
    async type => {
      const out = await precisionParse(
        { commission: 5.5, maxDelegationAmount: 1000 },
        type,
      );
      expect(out.commission).toBe(550);
      expect(out.maxDelegationAmount).toBe(1000000000);
    },
  );

  it('ConfigITOContract scales limits, packs and whitelist, and also the ITOTrigger branch', async () => {
    const payload = () => ({
      kda: 'TKN',
      maxAmount: 10.5,
      defaultLimitPerAddress: 2,
      packInfo: { KLV: { packs: [{ price: 1.5, amount: 3 }] } },
      whitelistInfo: { klv1a: { limit: 4.25 } },
    });
    const config = await precisionParse(payload(), 'ConfigITOContract');
    const trigger = await precisionParse(payload(), 'ITOTriggerContract');
    for (const out of [config, trigger]) {
      expect(out.maxAmount).toBe(1050);
      expect(out.defaultLimitPerAddress).toBe(200);
      expect(out.packInfo.KLV.packs[0]).toEqual({
        price: 1500000,
        amount: 300,
      });
      expect(out.whitelistInfo.klv1a.limit).toBe(425);
    }
  });

  it('BuyContract buyType 0 scales amount by the asset and currencyAmount by the currency', async () => {
    const out = await precisionParse(
      {
        buyType: 0,
        id: 'TKN',
        amount: 1.5,
        currencyId: 'KLV',
        currencyAmount: 2.5,
      },
      'BuyContract',
    );
    expect(out.amount).toBe(150);
    expect(out.currencyAmount).toBe(2500000);
  });

  it('BuyContract other buy types scale amount by the currency', async () => {
    const out = await precisionParse(
      { buyType: 1, amount: 1.5, currencyId: 'OCT' },
      'BuyContract',
    );
    expect(out.amount).toBe(150000000);
  });

  it('SellContract scales price and reservePrice by the currency', async () => {
    const out = await precisionParse(
      { currencyId: 'TKN', price: 1.5, reservePrice: 0.07 },
      'SellContract',
    );
    expect(out.price).toBe(150);
    expect(out.reservePrice).toBe(7);
  });

  it.each([['CreateMarketplaceContract'], ['ConfigMarketplaceContract']])(
    '%s scales referralPercentage by 2',
    async type => {
      const out = await precisionParse({ referralPercentage: 2.5 }, type);
      expect(out.referralPercentage).toBe(250);
    },
  );

  it('WithdrawContract scales amount by the currency', async () => {
    const out = await precisionParse(
      { currencyId: 'TKN', amount: 1.5 },
      'WithdrawContract',
    );
    expect(out.amount).toBe(150);
  });

  it('DepositContract scales amount and falls through to callValue and split royalties', async () => {
    const out = await precisionParse(
      {
        currencyId: 'TKN',
        amount: 1.5,
        callValue: { KLV: 1.5 },
        royalties: { splitRoyalties: { klv1a: { p: 1.5 } } },
      },
      'DepositContract',
    );
    expect(out.amount).toBe(150);
    expect(out.callValue.KLV).toBe(1500000);
    expect(out.royalties.splitRoyalties.klv1a.p).toBe(150);
  });

  it('SmartContract scales each callValue entry by its own asset', async () => {
    const out = await precisionParse(
      { callValue: { KLV: 1.5, TKN: 1.5, NFT: 2 } },
      'SmartContract',
    );
    expect(out.callValue).toEqual({ KLV: 1500000, TKN: 150, NFT: 2 });
  });

  it('leaves an unlisted contract type untouched', async () => {
    const out = await precisionParse({ amount: 1.5 }, 'ClaimContract');
    expect(out).toEqual({ amount: 1.5 });
  });
});

describe('buildTransaction', () => {
  const fetchMock = jest.fn();
  const sendResponse = { data: { result: { RawData: {} }, txHash: 'h' } };
  const jsonOf = (body: unknown) => ({ json: async () => body });
  const contracts = [{ type: 0, payload: { amount: 1 } }];
  const sentBody = () => JSON.parse(fetchMock.mock.calls.at(-1)[1].body);

  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
    (window as any).kleverWeb = {
      address: 'klv1me',
      provider: { node: 'https://node.test' },
    };
  });

  it('fetches the nonce when none is given and posts the request body', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonOf({ data: { nonce: 9 } }))
      .mockResolvedValueOnce(jsonOf(sendResponse));

    const res = await buildTransaction(contracts, ['meta']);

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://node.test/address/klv1me/nonce',
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://node.test/transaction/send',
    );
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
    expect(sentBody()).toEqual({
      type: 0,
      nonce: 9,
      sender: 'klv1me',
      data: ['meta'],
      permID: 0,
      contracts: [{ amount: 1, contractType: 0 }],
      kdaFee: '',
    });
    expect(res).toBe(sendResponse.data);
  });

  it('uses the given nonce without fetching one', async () => {
    fetchMock.mockResolvedValueOnce(jsonOf(sendResponse));

    await buildTransaction(contracts, undefined, {
      nonce: 5,
      sender: 'klv1other',
      permID: 2,
      kdaFee: 'TKN',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentBody()).toMatchObject({
      nonce: 5,
      sender: 'klv1other',
      permID: 2,
      kdaFee: 'TKN',
      data: [],
    });
  });

  it('uses a given nonce of 0 without fetching one', async () => {
    // Only the send is queued: a nonce fetch would eat it and the send would throw.
    fetchMock.mockResolvedValueOnce(jsonOf(sendResponse));

    await buildTransaction(contracts, [], { nonce: 0, sender: 'klv1other' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://node.test/transaction/send',
    );
    expect(sentBody()).toMatchObject({ nonce: 0, sender: 'klv1other' });
  });

  it('fetches the wallet nonce when the nonce option is undefined', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonOf({ data: { nonce: 9 } }))
      .mockResolvedValueOnce(jsonOf(sendResponse));

    await buildTransaction(contracts, [], {
      nonce: undefined,
      sender: 'klv1me',
      permID: 2,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://node.test/address/klv1me/nonce',
    );
    expect(sentBody().nonce).toBe(9);
  });

  const NO_NONCE = 'Could not load the nonce of your account';

  it('refuses the send when the nonce response has no data', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonOf({}))
      .mockResolvedValueOnce(jsonOf(sendResponse));

    await expect(buildTransaction(contracts)).rejects.toThrow(NO_NONCE);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'an error of the node',
      { data: null, error: 'could not get requested account', code: 'x' },
    ],
    ['an error next to a number', { data: { nonce: 3 }, error: 'stale' }],
    ['a negative number', { data: { nonce: -1 }, error: '' }],
    ['a fraction', { data: { nonce: 1.5 }, error: '' }],
    ['a number past 2^53', { data: { nonce: 2 ** 53 }, error: '' }],
    ['a text', { data: { nonce: '7' }, error: '' }],
    ['null', { data: { nonce: null }, error: '' }],
  ])('refuses the send when the nonce answer is %s', async (_, answer) => {
    fetchMock
      .mockResolvedValueOnce(jsonOf(answer))
      .mockResolvedValueOnce(jsonOf(sendResponse));

    await expect(buildTransaction(contracts)).rejects.toThrow(NO_NONCE);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses the send when the nonce request itself fails', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonOf(sendResponse));

    await expect(buildTransaction(contracts)).rejects.toThrow(NO_NONCE);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends with nonce 0 when the node answers 0 for an account that never sent', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonOf({
          data: { nonce: 0, firstPendingNonce: 0, txPending: 0 },
          error: '',
          code: 'successful',
        }),
      )
      .mockResolvedValueOnce(jsonOf(sendResponse));

    await buildTransaction(contracts);

    expect(sentBody().nonce).toBe(0);
  });

  it('throws on empty contracts without any request', async () => {
    await expect(buildTransaction([])).rejects.toBe('empty contracts');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws the error from the response', async () => {
    fetchMock.mockResolvedValueOnce(jsonOf({ error: 'boom' }));
    await expect(buildTransaction(contracts, [], { nonce: 1 })).rejects.toBe(
      'boom',
    );
  });

  it('throws when the response has no data', async () => {
    fetchMock.mockResolvedValueOnce(jsonOf({}));
    await expect(buildTransaction(contracts, [], { nonce: 1 })).rejects.toBe(
      'failed to generate transaction',
    );
  });
});

describe('precisionParse pack decimals', () => {
  const ITO_TYPES = [['ConfigITOContract'], ['ITOTriggerContract']];

  it.each(ITO_TYPES)(
    '%s scales each block with the precision of its own currency',
    async type => {
      const out = await precisionParse(
        {
          kda: 'TKN',
          packInfo: {
            KLV: {
              packs: [
                { price: 1.1, amount: 1.1 },
                { price: 1.123456, amount: 2 },
              ],
            },
            TKN: { packs: [{ price: 1.1, amount: 0.07 }] },
            OCT: { packs: [{ price: 1e-8, amount: 3 }] },
          },
        },
        type,
      );
      expect(out.packInfo.KLV.packs).toEqual([
        { price: 1100000, amount: 110 },
        { price: 1123456, amount: 200 },
      ]);
      expect(out.packInfo.TKN.packs).toEqual([{ price: 110, amount: 7 }]);
      expect(out.packInfo.OCT.packs).toEqual([{ price: 1, amount: 300 }]);
    },
  );

  it.each(ITO_TYPES)(
    '%s refuses a price with more decimals than its own currency has',
    async type => {
      const payload = {
        kda: 'TKN',
        packInfo: {
          KLV: { packs: [{ price: 1.123456, amount: 1 }] },
          TKN: { packs: [{ price: 1.123, amount: 1 }] },
        },
      };
      await expect(precisionParse(payload, type)).rejects.toThrow(
        'Pack price 1.123 has too many decimals, TKN allows at most 2',
      );
    },
  );

  it('hands the toast a refusal it shows word for word', async () => {
    const refusal = await precisionParse(
      {
        kda: 'TKN',
        packInfo: { TKN: { packs: [{ price: 1.123, amount: 1 }] } },
      },
      'ConfigITOContract',
    ).catch(error => error);
    expect(mapTransactionError(refusal)).toBe(
      'Pack price 1.123 has too many decimals, TKN allows at most 2',
    );
  });

  it('refuses a price written in exponent notation below the precision', async () => {
    await expect(
      precisionParse(
        {
          kda: 'TKN',
          packInfo: { KLV: { packs: [{ price: 1e-7, amount: 1 }] } },
        },
        'ConfigITOContract',
      ),
    ).rejects.toThrow('KLV allows at most 6');
  });

  it.each(ITO_TYPES)(
    '%s refuses an amount with more decimals than the asset has',
    async type => {
      const payload = {
        kda: 'TKN',
        packInfo: { KLV: { packs: [{ price: 1, amount: 1.123 }] } },
      };
      await expect(precisionParse(payload, type)).rejects.toThrow(
        'Pack amount 1.123 has too many decimals, TKN allows at most 2',
      );
    },
  );

  it('refuses a fraction of an NFT', async () => {
    await expect(
      precisionParse(
        {
          kda: 'NFT',
          packInfo: { KLV: { packs: [{ price: 1, amount: 1.5 }] } },
        },
        'ConfigITOContract',
      ),
    ).rejects.toThrow('NFT allows at most 0');
  });

  it.each(ITO_TYPES)(
    '%s counts no decimals in a pack price or amount that is not finite',
    async type => {
      const out = await precisionParse(
        {
          kda: 'NFT',
          packInfo: {
            KLV: { packs: [{ price: NaN, amount: Infinity }] },
          },
        },
        type,
      );
      expect(out.packInfo.KLV.packs[0].price).toBeNaN();
      expect(out.packInfo.KLV.packs[0].amount).toBe(Infinity);
    },
  );

  // The form derives the last amount as the one before plus one: 0.36 + 1.
  it('accepts an amount that only carries floating point noise', async () => {
    const out = await precisionParse(
      {
        kda: 'TKN',
        packInfo: { KLV: { packs: [{ price: 1, amount: 0.36 + 1 }] } },
      },
      'ConfigITOContract',
    );
    expect(String(0.36 + 1)).toBe('1.3599999999999999');
    expect(out.packInfo.KLV.packs[0].amount).toBe(136);
  });

  it('refuses too many decimals on the other contract types too', async () => {
    await expect(
      precisionParse({ kda: 'TKN', amount: 1.126 }, 'TransferContract'),
    ).rejects.toThrow(
      'Amount 1.126 has too many decimals, TKN allows at most 2',
    );
  });
});

describe('precisionParse pack info with a precision that is not known', () => {
  const block = (price: number, amount: number) => ({
    packs: [{ price, amount }],
  });

  const refused = async (payload: Record<string, unknown>, assetId: string) => {
    const before = JSON.parse(JSON.stringify(payload));
    await expect(precisionParse(payload, 'ITOTriggerContract')).rejects.toThrow(
      `Could not load the precision of ${assetId}`,
    );
    expect(payload).toEqual(before);
  };

  it('refuses an unknown price precision in the first block and scales nothing', async () => {
    await refused(
      { kda: 'TKN', packInfo: { NOPE: block(5, 3), KLV: block(1.5, 3) } },
      'NOPE',
    );
  });

  it('refuses an unknown price precision in the second block and scales nothing', async () => {
    await refused(
      { kda: 'TKN', packInfo: { KLV: block(1.5, 3), NOPE: block(5, 3) } },
      'NOPE',
    );
  });

  it('refuses an unknown amount precision and scales nothing', async () => {
    await refused(
      { kda: 'GONE', packInfo: { KLV: block(1.5, 3), KFI: block(2, 4) } },
      'GONE',
    );
  });

  it.each([['6'], [NaN], [-1], [1.5], [Infinity], [null]])(
    'refuses a precision of %p',
    async precision => {
      mockPrecisions.ODD = precision as number;
      try {
        await refused({ kda: 'TKN', packInfo: { ODD: block(5, 3) } }, 'ODD');
        await refused({ kda: 'ODD', packInfo: { KLV: block(5, 3) } }, 'ODD');
      } finally {
        delete mockPrecisions.ODD;
      }
    },
  );

  it('scales every block when all precisions are known', async () => {
    const out = await precisionParse(
      { kda: 'TKN', packInfo: { KLV: block(1.5, 3), OCT: block(2, 0.04) } },
      'ITOTriggerContract',
    );
    expect(out.packInfo).toEqual({
      KLV: { packs: [{ price: 1500000, amount: 300 }] },
      OCT: { packs: [{ price: 200000000, amount: 4 }] },
    });
  });

  it('asks for no precision when there is no block to scale', async () => {
    const out = await precisionParse(
      { kda: 'GONE', packInfo: {} },
      'ITOTriggerContract',
    );
    expect(out.packInfo).toEqual({});
  });
});

describe('precisionParse asset amounts are never rounded', () => {
  const tooMany = (label: string, value: number, asset: string, max: number) =>
    `${label} ${value} has too many decimals, ${asset} allows at most ${max}`;
  const royalties = (fields: Record<string, unknown>) => ({
    kda: 'TKN',
    royalties: fields,
  });

  // One row per amount: [name, contract type, payload, refusal].
  const REFUSED: [string, string, Record<string, unknown>, string][] = [
    [
      'a Transfer amount of an NFT',
      'TransferContract',
      { kda: 'NFT', amount: 1.5 },
      tooMany('Amount', 1.5, 'NFT', 0),
    ],
    [
      'a Freeze amount',
      'FreezeContract',
      { kda: 'KLV', amount: 1.1234567 },
      tooMany('Amount', 1.1234567, 'KLV', 6),
    ],
    [
      'a Burn amount of an NFT',
      'AssetTriggerContract',
      { triggerType: 1, kda: 'NFT', amount: 1.5 },
      tooMany('Amount', 1.5, 'NFT', 0),
    ],
    [
      'a Wipe amount',
      'AssetTriggerContract',
      { triggerType: 2, kda: 'OCT', amount: 0.123456789 },
      tooMany('Amount', 0.123456789, 'OCT', 8),
    ],
    [
      'a Mint max amount',
      'AssetTriggerContract',
      { triggerType: 0, kda: 'TKN', amount: 1, value: 1.005 },
      tooMany('Max amount', 1.005, 'TKN', 2),
    ],
    [
      'a KDA pool rate',
      'AssetTriggerContract',
      { kda: 'NFT', kdaPool: { fRatioKDA: 1.5, fRatioKLV: 1 } },
      tooMany('KDA per KLV rate', 1.5, 'NFT', 0),
    ],
    [
      'a KDA pool KLV ratio',
      'AssetTriggerContract',
      { kda: 'TKN', kdaPool: { fRatioKDA: 1, fRatioKLV: 1.1234567 } },
      tooMany('KLV ratio', 1.1234567, 'KLV', 6),
    ],
    [
      'a transfer fixed royalty',
      'AssetTriggerContract',
      royalties({ transferFixed: 1.1234567 }),
      tooMany('Transfer fixed royalty', 1.1234567, 'KLV', 6),
    ],
    [
      'a market fixed royalty',
      'AssetTriggerContract',
      royalties({ marketFixed: 1.1234567 }),
      tooMany('Market fixed royalty', 1.1234567, 'KLV', 6),
    ],
    [
      'an ITO fixed royalty',
      'AssetTriggerContract',
      royalties({ itoFixed: 1.1234567 }),
      tooMany('ITO fixed royalty', 1.1234567, 'KLV', 6),
    ],
    [
      'a transfer royalty amount',
      'AssetTriggerContract',
      royalties({ transferPercentage: [{ amount: 1.005, percentage: 1 }] }),
      tooMany('Transfer royalty amount', 1.005, 'TKN', 2),
    ],
    [
      'a Vote amount',
      'VoteContract',
      { amount: 1.1234567 },
      tooMany('Amount', 1.1234567, 'KFI', 6),
    ],
    [
      'an initial supply',
      'CreateAssetContract',
      { ticker: 'TST', precision: 2, initialSupply: 1.005, maxSupply: 10 },
      tooMany('Initial supply', 1.005, 'TST', 2),
    ],
    [
      'a max supply of an asset without decimals',
      'CreateAssetContract',
      { initialSupply: 1, maxSupply: 1.5 },
      tooMany('Max supply', 1.5, 'this asset', 0),
    ],
    [
      'a royalty amount of a new asset',
      'CreateAssetContract',
      {
        ticker: 'TST',
        precision: 2,
        royalties: { transferPercentage: [{ amount: 1.005, percentage: 1 }] },
      },
      tooMany('Transfer royalty amount', 1.005, 'TST', 2),
    ],
    [
      'a max delegation amount',
      'CreateValidatorContract',
      { commission: 5, maxDelegationAmount: 1.1234567 },
      tooMany('Max delegation amount', 1.1234567, 'KLV', 6),
    ],
    [
      'a max delegation amount of a validator config',
      'ValidatorConfigContract',
      { commission: 5, maxDelegationAmount: 1.1234567 },
      tooMany('Max delegation amount', 1.1234567, 'KLV', 6),
    ],
    [
      'an ITO max amount',
      'ConfigITOContract',
      { kda: 'TKN', maxAmount: 1.005 },
      tooMany('Max amount', 1.005, 'TKN', 2),
    ],
    [
      'an ITO default limit',
      'ITOTriggerContract',
      { kda: 'NFT', defaultLimitPerAddress: 1.5 },
      tooMany('Default limit per address', 1.5, 'NFT', 0),
    ],
    [
      'a whitelist limit',
      'ConfigITOContract',
      { kda: 'NFT', whitelistInfo: { one: { limit: 1 }, two: { limit: 1.5 } } },
      tooMany('Whitelist limit', 1.5, 'NFT', 0),
    ],
    [
      'a whitelist limit of an ITO trigger',
      'ITOTriggerContract',
      { kda: 'KLV', whitelistInfo: { one: { limit: 1.1234567 } } },
      tooMany('Whitelist limit', 1.1234567, 'KLV', 6),
    ],
    [
      'an ITO Buy amount of an NFT',
      'BuyContract',
      { buyType: 0, id: 'NFT', amount: 1.5, currencyId: 'KLV' },
      tooMany('Amount', 1.5, 'NFT', 0),
    ],
    [
      'an ITO Buy currency amount',
      'BuyContract',
      {
        buyType: 0,
        id: 'NFT',
        amount: 2,
        currencyId: 'KLV',
        currencyAmount: 1.1234567,
      },
      tooMany('Currency amount', 1.1234567, 'KLV', 6),
    ],
    [
      'a Market Buy price',
      'BuyContract',
      { buyType: 1, id: 'order', amount: 0.123456789, currencyId: 'OCT' },
      tooMany('Price', 0.123456789, 'OCT', 8),
    ],
    [
      'a Sell price',
      'SellContract',
      { currencyId: 'KLV', price: 1.1234567 },
      tooMany('Price', 1.1234567, 'KLV', 6),
    ],
    [
      'a Sell reserve price',
      'SellContract',
      { currencyId: 'NFT', price: 1, reservePrice: 1.5 },
      tooMany('Reserve price', 1.5, 'NFT', 0),
    ],
    [
      'a Withdraw amount',
      'WithdrawContract',
      { currencyId: 'OCT', amount: 0.123456789 },
      tooMany('Amount', 0.123456789, 'OCT', 8),
    ],
    [
      'a Deposit amount',
      'DepositContract',
      { currencyId: 'KLV', amount: 1.1234567 },
      tooMany('Amount', 1.1234567, 'KLV', 6),
    ],
    [
      'a call value',
      'SmartContract',
      { callValue: { KLV: 1, NFT: 1.5 } },
      tooMany('Call value', 1.5, 'NFT', 0),
    ],
  ];

  it.each(REFUSED)('refuses %s', async (_name, type, payload, message) => {
    await expect(precisionParse(payload, type)).rejects.toThrow(message);
  });

  it('refuses a whitelist and a buy before it scales anything', async () => {
    const whitelist = {
      kda: 'TKN',
      whitelistInfo: { one: { limit: 1.5 }, two: { limit: 1.005 } },
    };
    const buy = {
      buyType: 0,
      id: 'TKN',
      amount: 1.5,
      currencyId: 'KLV',
      currencyAmount: 1.1234567,
    };
    for (const [payload, type] of [
      [whitelist, 'ITOTriggerContract'],
      [buy, 'BuyContract'],
    ] as const) {
      const before = JSON.parse(JSON.stringify(payload));
      await expect(precisionParse(payload, type)).rejects.toThrow(
        'has too many decimals',
      );
      expect(payload).toEqual(before);
    }
  });

  // The same amounts within the precision: [name, type, payload, sent].
  const SENT: [string, string, Record<string, unknown>, unknown][] = [
    [
      'a whole Transfer amount of an NFT',
      'TransferContract',
      { kda: 'NFT', amount: 2 },
      { amount: 2 },
    ],
    [
      'a Freeze amount at six decimals',
      'FreezeContract',
      { kda: 'KLV', amount: 1.123456 },
      { amount: 1123456 },
    ],
    [
      'a Burn amount of an NFT',
      'AssetTriggerContract',
      { triggerType: 1, kda: 'NFT', amount: 3 },
      { amount: 3 },
    ],
    [
      'a Wipe amount at eight decimals',
      'AssetTriggerContract',
      { triggerType: 2, kda: 'OCT', amount: 0.12345678 },
      { amount: 12345678 },
    ],
    [
      'a Mint max amount',
      'AssetTriggerContract',
      { triggerType: 0, kda: 'TKN', amount: 1, value: 1.15 },
      { amount: 100, value: 115 },
    ],
    [
      'a KDA pool rate',
      'AssetTriggerContract',
      { kda: 'OCT', kdaPool: { fRatioKDA: 0.12345678, fRatioKLV: 1 } },
      { kdaPool: { fRatioKDA: 12345678, fRatioKLV: 1000000 } },
    ],
    [
      'fixed royalties and a royalty amount',
      'AssetTriggerContract',
      royalties({
        transferFixed: 1.123456,
        marketFixed: 0.000001,
        itoFixed: 2,
        transferPercentage: [{ amount: 4.35, percentage: 1 }],
      }),
      {
        royalties: {
          transferFixed: 1123456,
          marketFixed: 1,
          itoFixed: 2000000,
          transferPercentage: [{ amount: 435, percentage: 100 }],
        },
      },
    ],
    [
      'a Vote amount',
      'VoteContract',
      { amount: 1.123456 },
      { amount: 1123456 },
    ],
    [
      'supplies of a new asset',
      'CreateAssetContract',
      { ticker: 'TST', precision: 8, initialSupply: 0.12345678, maxSupply: 5 },
      { initialSupply: 12345678, maxSupply: 500000000 },
    ],
    [
      'a max delegation amount',
      'CreateValidatorContract',
      { commission: 5, maxDelegationAmount: 1.123456 },
      { maxDelegationAmount: 1123456 },
    ],
    [
      'ITO limits and a whitelist of an NFT',
      'ConfigITOContract',
      {
        kda: 'NFT',
        maxAmount: 10,
        defaultLimitPerAddress: 2,
        whitelistInfo: { one: { limit: 3 }, two: { limit: 0 } },
      },
      {
        maxAmount: 10,
        defaultLimitPerAddress: 2,
        whitelistInfo: { one: { limit: 3 }, two: { limit: 0 } },
      },
    ],
    [
      'a whitelist limit at eight decimals',
      'ITOTriggerContract',
      { kda: 'OCT', whitelistInfo: { one: { limit: 0.12345678 } } },
      { whitelistInfo: { one: { limit: 12345678 } } },
    ],
    [
      'an ITO Buy of an NFT',
      'BuyContract',
      {
        buyType: 0,
        id: 'NFT',
        amount: 2,
        currencyId: 'KLV',
        currencyAmount: 1.123456,
      },
      { amount: 2, currencyAmount: 1123456 },
    ],
    [
      'a Market Buy price at eight decimals',
      'BuyContract',
      { buyType: 1, id: 'order', amount: 0.12345678, currencyId: 'OCT' },
      { amount: 12345678 },
    ],
    [
      'Sell prices at six decimals',
      'SellContract',
      { currencyId: 'KLV', price: 1.123456, reservePrice: 0.000001 },
      { price: 1123456, reservePrice: 1 },
    ],
    [
      'a Withdraw amount at eight decimals',
      'WithdrawContract',
      { currencyId: 'OCT', amount: 0.12345678 },
      { amount: 12345678 },
    ],
    [
      'a Deposit amount of an asset without decimals',
      'DepositContract',
      { currencyId: 'NFT', amount: 4 },
      { amount: 4 },
    ],
    [
      'call values',
      'SmartContract',
      { callValue: { KLV: 1.123456, OCT: 0.12345678, NFT: 2 } },
      { callValue: { KLV: 1123456, OCT: 12345678, NFT: 2 } },
    ],
  ];

  it.each(SENT)(
    'sends %s as the exact integer',
    async (_n, type, payload, sent) => {
      expect(await precisionParse(payload, type)).toMatchObject(sent as object);
    },
  );

  it('shows the refusal in the toast word for word', async () => {
    const refusal = await precisionParse(
      { currencyId: 'KLV', price: 1.1234567 },
      'SellContract',
    ).catch(error => error);
    expect(mapTransactionError(refusal)).toBe(
      'Price 1.1234567 has too many decimals, KLV allows at most 6',
    );
  });

  describe('floating point', () => {
    const transfer = async (kda: string, amount: number) =>
      (await precisionParse({ kda, amount }, 'TransferContract')).amount;

    beforeAll(() => {
      mockPrecisions.ONE = 1;
      mockPrecisions.FIVE = 5;
    });
    afterAll(() => {
      delete mockPrecisions.ONE;
      delete mockPrecisions.FIVE;
    });

    it('accepts a computed amount that only carries noise', async () => {
      expect(String(0.1 + 0.2)).toBe('0.30000000000000004');
      expect(await transfer('ONE', 0.1 + 0.2)).toBe(3);
      expect(await transfer('TKN', 0.1 + 0.2)).toBe(30);
      expect(await transfer('TKN', 0.7 + 0.1)).toBe(80);
    });

    it('refuses a typed digit the fifteen digit form would hide', async () => {
      // toPrecision(15) reads this as 1234567890.12346, five decimals.
      await expect(transfer('KLV', 1234567890.1234567)).rejects.toThrow(
        'Amount 1234567890.1234567 has too many decimals, KLV allows at most 6',
      );
    });

    it('refuses an amount in exponent notation below the precision', async () => {
      await expect(transfer('KLV', 1e-7)).rejects.toThrow(
        'KLV allows at most 6',
      );
      expect(await transfer('OCT', 1e-8)).toBe(1);
    });

    it('sends the largest safe integer as it is', async () => {
      expect(await transfer('NFT', 9007199254740991)).toBe(9007199254740991);
      expect(await transfer('FIVE', 90071992547.40991)).toBe(9007199254740991);
      expect(await transfer('KLV', 123456789.123456)).toBe(123456789123456);
    });
  });

  describe('with a precision that did not load', () => {
    const GONE = 'Could not load the precision of GONE';

    const refused = async (payload: Record<string, unknown>, type: string) => {
      const before = JSON.parse(JSON.stringify(payload));
      await expect(precisionParse(payload, type)).rejects.toThrow(GONE);
      expect(payload).toEqual(before);
    };

    it.each([['ConfigITOContract'], ['ITOTriggerContract']])(
      '%s refuses a whitelist limit instead of sending it unscaled',
      async type => {
        await refused(
          { kda: 'GONE', whitelistInfo: { one: { limit: 5 } } },
          type,
        );
      },
    );

    it('sends a whitelist without a limit, which needs no precision', async () => {
      const out = await precisionParse(
        { kda: 'GONE', whitelistInfo: { one: { limit: 0 } } },
        'ITOTriggerContract',
      );
      expect(out.whitelistInfo).toEqual({ one: { limit: 0 } });
    });

    it('refuses an ITO Buy of an asset it cannot scale', async () => {
      await refused(
        { buyType: 0, id: 'GONE', amount: 2, currencyId: 'KLV' },
        'BuyContract',
      );
    });

    it('refuses an ITO Buy in a currency it cannot scale', async () => {
      await refused(
        {
          buyType: 0,
          id: 'TKN',
          amount: 2,
          currencyId: 'GONE',
          currencyAmount: 3,
        },
        'BuyContract',
      );
    });

    it('refuses a Market Buy in a currency it cannot scale', async () => {
      await refused(
        { buyType: 1, id: 'order', amount: 2, currencyId: 'GONE' },
        'BuyContract',
      );
    });

    it('sends an ITO Buy that has no currency amount to scale', async () => {
      const out = await precisionParse(
        { buyType: 0, id: 'TKN', amount: 1.5, currencyId: 'GONE' },
        'BuyContract',
      );
      expect(out.amount).toBe(150);
      expect(out.currencyAmount).toBeNaN();
    });

    it.each([
      ['TransferContract', { kda: 'GONE', amount: 5 }],
      ['AssetTriggerContract', { kda: 'GONE', kdaPool: { fRatioKDA: 5 } }],
      [
        'AssetTriggerContract',
        {
          kda: 'GONE',
          royalties: { transferPercentage: [{ amount: 5, percentage: 1 }] },
        },
      ],
      ['ConfigITOContract', { kda: 'GONE', maxAmount: 5 }],
      ['ITOTriggerContract', { kda: 'GONE', defaultLimitPerAddress: 5 }],
      ['SellContract', { currencyId: 'GONE', price: 5 }],
      ['WithdrawContract', { currencyId: 'GONE', amount: 5 }],
      ['DepositContract', { currencyId: 'GONE', amount: 5 }],
      ['SmartContract', { callValue: { GONE: 5 } }],
    ])(
      '%s refuses %j instead of dropping the amount',
      async (type, payload) => {
        await expect(precisionParse(payload, type)).rejects.toThrow(GONE);
      },
    );

    it.each([['6'], [NaN], [-1], [1.5], [Infinity], [null]])(
      'refuses an amount when the precision is %p',
      async precision => {
        mockPrecisions.GONE = precision as number;
        try {
          await refused({ kda: 'GONE', amount: 5 }, 'TransferContract');
          await refused(
            { kda: 'GONE', whitelistInfo: { one: { limit: 5 } } },
            'ITOTriggerContract',
          );
        } finally {
          delete mockPrecisions.GONE;
        }
      },
    );
  });

  // Not asset amounts: a percentage keeps its two decimal rounding.
  it('still rounds percentages', async () => {
    const validator = await precisionParse(
      { commission: 5.556, maxDelegationAmount: 1 },
      'CreateValidatorContract',
    );
    const market = await precisionParse(
      { referralPercentage: 2.506 },
      'ConfigMarketplaceContract',
    );
    const asset = await precisionParse(
      {
        kda: 'NFT',
        staking: { apr: 12.346 },
        royalties: {
          itoPercentage: 1.256,
          marketPercentage: 0.076,
          transferPercentage: [{ amount: 1, percentage: 4.356 }],
        },
      },
      'AssetTriggerContract',
    );
    expect(validator.commission).toBe(556);
    expect(market.referralPercentage).toBe(251);
    expect(asset.staking.apr).toBe(1235);
    expect(asset.royalties.itoPercentage).toBe(126);
    expect(asset.royalties.marketPercentage).toBe(8);
    expect(asset.royalties.transferPercentage[0].percentage).toBe(436);
  });
});
