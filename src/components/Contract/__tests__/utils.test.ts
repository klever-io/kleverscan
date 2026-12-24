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

  it('rounds inexact float products to the nearest integer', async () => {
    const run = async (amount: number) =>
      (await precisionParse({ kda: 'TKN', amount }, 'TransferContract')).amount;
    expect(await run(1.005)).toBe(100); // 1.005 * 100 = 100.49999999999999
    expect(await run(0.07)).toBe(7);
    expect(await run(4.35)).toBe(435);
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

  it('falls back to nonce 0 when the nonce response has no data', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonOf({}))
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

  it('leaves the other contract types rounding as before', async () => {
    const out = await precisionParse(
      { kda: 'TKN', amount: 1.126 },
      'TransferContract',
    );
    expect(out.amount).toBe(113);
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
