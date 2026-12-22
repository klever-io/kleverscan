/**
 * Pins the request shape of every call site that moved from a hand-built route
 * string to a `route` plus `query` pair, and of every route segment that is now
 * escaped.
 *
 * Without this the conversions are unguarded: none of these modules had a test
 * reading the outgoing request, so a renamed key, a dropped parameter or a
 * segment that quietly stopped being escaped would ship green.
 */
const mockGet = jest.fn();
const mockParseAllProposals = jest.fn((x: unknown) => x);

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: (...args: unknown[]) => mockGet(...args) },
}));

// Both pull in an ESM chain Jest cannot transform in this repo, and neither is
// under test here: only the request that goes out is.
jest.mock('@/utils/parseValues', () => ({
  __esModule: true,
  parseAllProposals: (x: unknown) => mockParseAllProposals(x),
  parseProposal: (x: unknown) => x,
  parseHardCodedInfo: (x: unknown) => x,
  parseITOs: (x: unknown) => x,
}));
jest.mock('@/utils/precisionFunctions', () => ({
  __esModule: true,
  getPrecision: jest.fn(),
}));

import {
  KFIAllowancePromise,
  KLVAllowancePromise,
  assetsRequest,
  bucketsRequest,
  ownedAssetsRequest,
  rewardsFPRPool,
} from '@/services/requests/account';
import {
  getAsset,
  getAssetByPartialSymbol,
  transactionCall,
} from '@/services/requests/asset';
import { requestAssets, requestAssetsQuery } from '@/services/requests/assets';
import { requestAssetsPoolsQuery } from '@/services/requests/assetsPools';
import getTransaction from '@/services/requests/transaction';
import { collectionListCall } from '@/services/requests/collection';
import { requestAssetsList } from '@/services/requests/ito';
import { getMarketplace } from '@/services/requests/marketplace';
import { getSomeAssetsPool } from '@/services/requests/pool';
import {
  requestNetworkParamRows,
  requestProposalCounts,
  requestProposalTotal,
  requestProposals,
} from '@/services/requests/proposals';
import { smartContractTransactionDetailsCall } from '@/services/requests/smartContracts';
import { NextRouter } from 'next/router';

const routerWith = (query: Record<string, unknown>): NextRouter =>
  ({ query, isReady: true }) as unknown as NextRouter;

const callArg = (call = 0) => mockGet.mock.calls[call][0];

beforeEach(() => {
  mockGet.mockReset();
  mockGet.mockResolvedValue({ error: '', code: 'successful', data: {} });
});

describe('converted query shapes', () => {
  it('getSomeAssetsPool keeps the asset list, page and limit', async () => {
    await getSomeAssetsPool('KLV,KFI', 3, 15);

    expect(callArg()).toEqual({
      route: 'assets/pool/list',
      query: { asset: 'KLV,KFI', page: 3, limit: 15 },
    });
  });

  it('requestAssets sends the asset list as a query value', async () => {
    mockGet.mockResolvedValue({ error: '', data: { assets: [] } });

    await requestAssets('KLV,KFI');

    expect(callArg()).toEqual({
      route: 'assets/list',
      query: { asset: 'KLV,KFI' },
    });
  });

  it('requestProposals sends status, page and limit', async () => {
    await requestProposals(2, 20, routerWith({ status: 'ActiveProposal' }));

    expect(callArg()).toEqual({
      route: 'proposals/list',
      query: { status: 'ActiveProposal', page: 2, limit: 20 },
    });
  });

  it('requestProposals keeps sending an empty status when the URL has none', async () => {
    await requestProposals(1, 10, routerWith({}));

    expect(callArg().query.status).toBe('');
  });

  it('requestProposals does not forward a status outside the allowlist', async () => {
    await requestProposals(1, 10, routerWith({ status: 'Bogus&page=999' }));

    expect(callArg().query.status).toBe('');
  });

  it('requestProposals does not forward an array status', async () => {
    await requestProposals(
      1,
      10,
      routerWith({ status: ['ActiveProposal', 'DeniedProposal'] }),
    );

    expect(callArg().query.status).toBe('');
  });

  it.each(['ActiveProposal', 'ApprovedProposal', 'DeniedProposal'])(
    'requestProposals forwards the valid status %s',
    async status => {
      await requestProposals(1, 10, routerWith({ status }));

      expect(callArg().query.status).toBe(status);
    },
  );

  it('requestProposals answers an empty list when the response carries no data', async () => {
    mockGet.mockResolvedValue({ error: 'request failed' });

    const res = await requestProposals(1, 10, routerWith({}));

    expect((res.data as any).proposals).toEqual([]);
    expect((res as any).error).toBe('request failed');
  });

  describe('requestProposals pass-through', () => {
    afterEach(() => jest.restoreAllMocks());

    it('returns the proposals unchanged, without parsedParameters', async () => {
      const proposals = [
        { proposalId: 1 },
        { proposalId: 2, parameters: null },
        { proposalId: 3, parameters: { '0': '5' } },
      ];
      mockGet.mockResolvedValue({ data: { proposals } });

      const res = await requestProposals(1, 10, routerWith({}));

      expect((res.data as any).proposals).toEqual([
        { proposalId: 1 },
        { proposalId: 2, parameters: null },
        { proposalId: 3, parameters: { '0': '5' } },
      ]);
      expect(
        (res.data as any).proposals.some((p: any) => 'parsedParameters' in p),
      ).toBe(false);
      expect(mockParseAllProposals).not.toHaveBeenCalled();
    });

    it('logs nothing for an unknown parameter index', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      mockGet.mockResolvedValue({
        data: { proposals: [{ proposalId: 1, parameters: { '9999': '1' } }] },
      });

      const res = await requestProposals(1, 10, routerWith({}));

      expect((res.data as any).proposals).toHaveLength(1);
      expect(warn).not.toHaveBeenCalled();
    });
  });

  it('requestProposalCounts reads totalRecords per status', async () => {
    mockGet.mockImplementation(async ({ query }: any) => ({
      pagination: {
        totalRecords: {
          ActiveProposal: 1,
          ApprovedProposal: 2,
          DeniedProposal: 3,
        }[query.status as string],
      },
    }));

    expect(await requestProposalCounts()).toEqual({
      active: 1,
      approved: 2,
      denied: 3,
    });
    expect(mockGet.mock.calls.map(c => c[0].query)).toEqual([
      { status: 'ActiveProposal', limit: 1 },
      { status: 'ApprovedProposal', limit: 1 },
      { status: 'DeniedProposal', limit: 1 },
    ]);
  });

  it('requestProposalCounts leaves a failed or non-finite count undefined', async () => {
    mockGet.mockImplementation(async ({ query }: any) => {
      if (query.status === 'ActiveProposal') throw new Error('boom');
      if (query.status === 'ApprovedProposal') {
        return { pagination: { totalRecords: NaN } };
      }
      return { pagination: { totalRecords: 4 } };
    });

    expect(await requestProposalCounts()).toEqual({
      active: undefined,
      approved: undefined,
      denied: 4,
    });
  });

  it('requestProposalTotal reads totalRecords of an unfiltered one-row call', async () => {
    mockGet.mockResolvedValue({ pagination: { totalRecords: 29 } });

    expect(await requestProposalTotal()).toBe(29);
    expect(callArg()).toEqual({
      route: 'proposals/list',
      query: { limit: 1 },
    });
  });

  it.each([
    ['a failed call', () => Promise.reject(new Error('boom'))],
    ['a missing count', () => Promise.resolve({ pagination: {} })],
    [
      'a non-finite count',
      () => Promise.resolve({ pagination: { totalRecords: Infinity } }),
    ],
  ])('requestProposalTotal is undefined for %s', async (_name, answer) => {
    mockGet.mockImplementation(answer);

    expect(await requestProposalTotal()).toBeUndefined();
  });

  describe('a failed api.get', () => {
    // The shape api.get returns for a non-ok response (services/api.ts).
    const failed = {
      data: null,
      error: 'request failed with status 500',
      code: 'internal_error',
      pagination: {
        self: 0,
        next: 0,
        previous: 0,
        perPage: 0,
        totalPages: 0,
        totalRecords: 0,
      },
    };

    it('gives an undefined total, not 0', async () => {
      mockGet.mockResolvedValue(failed);

      expect(await requestProposalTotal()).toBeUndefined();
    });

    it('gives undefined status counts, not 0', async () => {
      mockGet.mockResolvedValue(failed);

      expect(await requestProposalCounts()).toEqual({
        active: undefined,
        approved: undefined,
        denied: undefined,
      });
    });

    it('keeps a genuine 0 from a successful response', async () => {
      mockGet.mockResolvedValue({
        data: { proposals: [] },
        error: '',
        code: 'successful',
        pagination: { ...failed.pagination, totalRecords: 0 },
      });

      expect(await requestProposalTotal()).toBe(0);
      expect(await requestProposalCounts()).toEqual({
        active: 0,
        approved: 0,
        denied: 0,
      });
    });
  });

  it('requestNetworkParamRows maps the live parameters into table rows', async () => {
    mockGet.mockResolvedValue({
      data: { parameters: { FeePerDataByte: { value: '8000' } } },
    });

    const res: any = await requestNetworkParamRows();

    expect(callArg()).toEqual({ route: 'network/network-parameters' });
    expect(res.data.parameters).toHaveLength(1);
    expect(res.data.parameters[0]).toMatchObject({
      name: 'FeePerDataByte',
      currentValue: '0.008 KLV/Byte',
    });
    expect(res.pagination).toBeUndefined();
  });

  it('requestNetworkParamRows returns no rows when the answer has no data', async () => {
    mockGet.mockResolvedValue({ data: undefined });

    const res: any = await requestNetworkParamRows();

    expect(res.data.parameters).toEqual([]);
  });

  it('getMarketplace sends the page as a query value', async () => {
    await getMarketplace('abcdef0123456789', 4);

    expect(callArg()).toEqual({
      route: 'marketplaces/abcdef0123456789',
      query: { page: 4 },
    });
  });

  it('collectionListCall sends the page as a query value', async () => {
    mockGet.mockResolvedValue({ error: '', data: { collection: [] } });

    await collectionListCall(
      routerWith({ contractDetails: '{"collection":"CYB-3CAO"}' }),
      'klv1owner',
      '2',
    );

    expect(callArg()).toEqual({
      route: 'address/klv1owner/collection/CYB-3CAO',
      query: { page: 2 },
    });
  });
});

describe('escaped route segments', () => {
  it('getMarketplace escapes an id carrying query syntax', async () => {
    await getMarketplace('abc?page=999&', 1);

    expect(callArg().route).toBe('marketplaces/abc%3Fpage%3D999%26');
  });

  it('collectionListCall escapes both segments', async () => {
    mockGet.mockResolvedValue({ error: '', data: { collection: [] } });

    await collectionListCall(
      routerWith({ contractDetails: '{"collection":"CYB?page=9&"}' }),
      'klv1?x=1',
      '0',
    );

    expect(callArg().route).toBe(
      'address/klv1%3Fx%3D1/collection/CYB%3Fpage%3D9%26',
    );
  });

  it('the allowance calls escape the address and send the asset as a query value', async () => {
    await KLVAllowancePromise('klv1?x=1');
    await KFIAllowancePromise('klv1?x=1');

    expect(callArg(0).route).toBe('address/klv1%3Fx%3D1/allowance');
    expect(callArg(0).query).toEqual({ assetID: 'KLV' });
    expect(callArg(1).route).toBe('address/klv1%3Fx%3D1/allowance');
    expect(callArg(1).query).toEqual({ assetID: 'KFI' });
  });

  it('assetsRequest escapes the account address from the URL', async () => {
    mockGet.mockResolvedValue({
      error: '',
      data: { account: { assets: {} } },
      pagination: {},
    });

    await assetsRequest('klv1?page=999&')(1, 10);

    expect(callArg().route).toBe('address/klv1%3Fpage%3D999%26');
  });

  it('assetsRequest loads a logo for every holding, not only the table page', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: { assetId: 'KLV', assetType: 0 },
              'CHIPS-1GZP': { assetId: 'CHIPS-1GZP', assetType: 0 },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [
            {
              assetId: 'KLV',
              logo: '/assets/klv-logo.png',
              ticker: 'KLV',
              name: 'KLEVER',
              verified: true,
              staking: { interestType: 'APRI' },
            },
            {
              assetId: 'CHIPS-1GZP',
              logo: 'https://example.test/chips.png',
              ticker: 'CHIPS',
              name: 'Dexbet Chips',
              verified: false,
              staking: { interestType: 'FPRI' },
            },
          ],
        },
      });

    const result = await assetsRequest('klv1abc')(2, 10);

    expect(callArg(1)).toEqual({
      route: 'assets/list',
      query: { page: 1, limit: 2, asset: 'KLV,CHIPS-1GZP' },
    });
    expect(
      result.data.assets.map((asset: { logo?: string }) => asset.logo),
    ).toEqual(['/assets/klv-logo.png', 'https://example.test/chips.png']);
    expect(result.data.assets[0].staking).toEqual({ interestType: 'APRI' });
    expect(result.data.assets[1].ticker).toBe('CHIPS');
    expect(result.data.assets[1].verified).toBe(false);
  });

  it('assetsRequest asks the registry in pages of 100', async () => {
    const assets: Record<string, { assetId: string; assetType: number }> = {};
    for (let index = 0; index < 101; index += 1) {
      const assetId = `T${String(index).padStart(3, '0')}`;
      assets[assetId] = { assetId, assetType: 0 };
    }
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: { account: { assets } },
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [{}, { assetId: 'T000', logo: '/a.png' }],
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [{ assetId: 'T100', logo: '/b.png' }] },
      });

    const result = await assetsRequest('klv1abc')(1, 10);
    const ids = Object.keys(assets);

    expect(mockGet).toHaveBeenCalledTimes(3);
    expect(callArg(1)).toEqual({
      route: 'assets/list',
      query: { asset: ids.slice(0, 100).join(','), page: 1, limit: 100 },
    });
    expect(callArg(2)).toEqual({
      route: 'assets/list',
      query: { asset: 'T100', page: 1, limit: 1 },
    });
    expect(result.data.assets).toHaveLength(101);
    expect(result.data.assets[0].logo).toBe('/a.png');
    expect(result.data.assets[100].logo).toBe('/b.png');
  });

  it('assetsRequest keeps a holding when a later registry page fails', async () => {
    const assets: Record<string, { assetId: string; assetType: number }> = {};
    for (let index = 0; index < 101; index += 1) {
      const assetId = `T${String(index).padStart(3, '0')}`;
      assets[assetId] = { assetId, assetType: 0 };
    }
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: { account: { assets } },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [{ assetId: 'T000', logo: '/a.png' }] },
      })
      .mockResolvedValueOnce({
        error: 'request failed',
        data: { assets: null },
      });

    const result = await assetsRequest('klv1abc')(1, 10);

    expect(mockGet).toHaveBeenCalledTimes(3);
    expect(result.data.assets).toHaveLength(101);
    expect(result.data.assets[0].logo).toBe('/a.png');
    expect(result.data.assets[100].logo).toBeUndefined();
  });

  it('assetsRequest keeps the holdings when a registry page rejects', async () => {
    const assets: Record<string, { assetId: string; assetType: number }> = {};
    for (let index = 0; index < 101; index += 1) {
      const assetId = `T${String(index).padStart(3, '0')}`;
      assets[assetId] = { assetId, assetType: 0 };
    }
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: { account: { assets } },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [{ assetId: 'T000', logo: '/a.png' }] },
      })
      .mockRejectedValueOnce(new Error('not json'));

    const result = await assetsRequest('klv1abc')(1, 10);

    expect(result.data.assets).toHaveLength(101);
    expect(result.data.assets[0].logo).toBe('/a.png');
    expect(result.data.assets[100].logo).toBeUndefined();
  });

  it('ownedAssetsRequest replaces a broken kassets logo with the registry logo', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [{ assetId: 'WIT3-QO2C', logo: 'https/', ticker: 'WIT3' }],
        },
        pagination: {},
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [
            {
              assetId: 'WIT3-QO2C',
              logo: 'https://example.test/wit.png',
              ticker: 'WIT3',
              name: 'Wit3 AI',
              verified: false,
            },
          ],
        },
      });

    const result = await ownedAssetsRequest('klv1abc')(1, 10);

    expect(callArg(0)).toEqual({
      route: 'assets/kassets',
      query: { owner: 'klv1abc', page: 1, limit: 10 },
    });
    expect(callArg(1)).toEqual({
      route: 'assets/list',
      query: { asset: 'WIT3-QO2C', page: 1, limit: 1 },
    });
    expect(result.data.proprietaryAssets[0].logo).toBe(
      'https://example.test/wit.png',
    );
    expect(result.data.proprietaryAssets[0].name).toBe('Wit3 AI');
  });

  it('ownedAssetsRequest returns an empty list when kassets has no asset array', async () => {
    mockGet.mockResolvedValueOnce({
      error: '',
      data: { assets: { nope: true } },
      pagination: {},
    });

    const result = await ownedAssetsRequest('klv1abc')(1, 10);

    expect(result.data.proprietaryAssets).toEqual([]);
  });

  it('bucketsRequest loads a logo for every bucket asset', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ id: 'b1', balance: 1, delegation: '' }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [
            {
              assetId: 'KLV',
              logo: '/assets/klv-logo.png',
              ticker: 'KLV',
              name: 'KLEVER',
              verified: true,
            },
          ],
        },
        pagination: {},
      });

    const result = await bucketsRequest('klv1abc')(1, 10);

    expect(callArg(1)).toEqual({
      route: 'assets/list',
      query: { asset: 'KLV', page: 1, limit: 1 },
    });
    expect(result.data.buckets[0].asset.logo).toBe('/assets/klv-logo.png');
    expect(result.data.buckets[0].asset.ticker).toBe('KLV');
  });

  it('bucketsRequest keeps account buckets when the registry list returns none', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ id: 'b1', balance: 1, delegation: '' }],
              },
              KFI: {
                assetId: 'KFI',
                buckets: [{ id: 'b2', balance: 2, delegation: '' }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: 'unavailable',
        data: { assets: null },
      });

    const result = await bucketsRequest('klv1abc')(1, 10);

    expect(result.data.buckets.map(row => row.asset.assetId)).toEqual([
      'KLV',
      'KFI',
    ]);
    expect(result.data.buckets[0].bucket.id).toBe('b1');
    expect(result.data.buckets[1].bucket.id).toBe('b2');
    expect(result.data.buckets[0].asset.logo).toBeUndefined();
  });

  it('bucketsRequest keeps a bucket the registry list left out', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ id: 'b1', balance: 1, delegation: '' }],
              },
              KFI: {
                assetId: 'KFI',
                buckets: [{ id: 'b2', balance: 2, delegation: '' }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [
            {
              assetId: 'KLV',
              logo: '/assets/klv-logo.png',
              ticker: 'KLV',
              name: 'KLEVER',
              verified: true,
            },
          ],
        },
      });

    const result = await bucketsRequest('klv1abc')(1, 10);

    expect(result.data.buckets.map(row => row.asset.assetId)).toEqual([
      'KLV',
      'KFI',
    ]);
    expect(result.data.buckets[0].asset.logo).toBe('/assets/klv-logo.png');
    expect(result.data.buckets[1].asset.logo).toBeUndefined();
  });

  it('bucketsRequest keeps account order when the registry returns the other order', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ id: 'b1', balance: 1 }],
              },
              KFI: {
                assetId: 'KFI',
                buckets: [{ id: 'b2', balance: 2 }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [
            { assetId: 'KFI', logo: '/kfi.png' },
            { assetId: 'KLV', logo: '/klv.png' },
          ],
        },
      });

    const result = await bucketsRequest('klv1abc')(1, 10);

    expect(result.data.buckets.map(row => row.bucket.id)).toEqual(['b1', 'b2']);
    expect(result.data.buckets[1].asset.logo).toBe('/kfi.png');
  });

  it('bucketsRequest pages the bucket rows and still asks the registry for every asset', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ id: 'b1', balance: 1, delegation: '' }],
              },
              KFI: {
                assetId: 'KFI',
                buckets: [{ id: 'b2', balance: 2, delegation: '' }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [] },
      });

    const result = await bucketsRequest('klv1abc')(2, 1);

    expect(callArg(1)).toEqual({
      route: 'assets/list',
      query: { asset: 'KLV,KFI', page: 1, limit: 2 },
    });
    expect(result.data.buckets.map(row => row.bucket.id)).toEqual(['b2']);
    expect(result.pagination).toEqual({
      self: 2,
      next: 0,
      previous: 1,
      perPage: 1,
      totalPages: 2,
      totalRecords: 2,
    });
  });

  it('bucketsRequest looks up validator status only for the page on screen', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ id: 'b1', delegation: 'klv1off' }],
              },
              KFI: {
                assetId: 'KFI',
                buckets: [{ id: 'b2', delegation: 'klv1on' }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { assets: [] },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { validator: { list: 'active' } },
      });

    const result = await bucketsRequest('klv1abc')(2, 1);
    const routes = mockGet.mock.calls.map(call => call[0].route);

    expect(result.data.buckets.map(row => row.bucket.id)).toEqual(['b2']);
    expect(result.data.buckets[0].validatorStatus).toBe('active');
    expect(routes).toEqual([
      'address/klv1abc',
      'assets/list',
      'validator/klv1on',
    ]);
  });

  it('rewardsFPRPool keeps a logo next to each rewarded asset', async () => {
    mockGet
      .mockResolvedValueOnce({
        error: '',
        data: {
          account: {
            assets: {
              KLV: {
                assetId: 'KLV',
                buckets: [{ unstakedEpoch: 4294967295, balance: 1 }],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        error: '',
        data: { result: { allowance: 5, allStakingRewards: [] } },
      })
      .mockResolvedValueOnce({
        error: '',
        data: {
          assets: [
            {
              assetId: 'KLV',
              logo: '/assets/klv-logo.png',
              ticker: 'KLV',
              name: 'KLEVER',
              verified: true,
            },
          ],
        },
      });

    const result = await rewardsFPRPool('klv1abc')(2, 10);

    expect(callArg(2)).toEqual({
      route: 'assets/list',
      query: { asset: 'KLV', page: 1, limit: 1 },
    });
    expect(result.data.rewards[0].logo).toBe('/assets/klv-logo.png');
    expect(result.data.rewards[0].assetName).toBe('KLEVER');
  });
});

describe('shapes that must not drift', () => {
  it('getAssetByPartialSymbol sends the typed text as a query value', async () => {
    mockGet.mockResolvedValue({ error: '', data: { assets: [{}] } });

    await getAssetByPartialSymbol('KL&x=1');

    expect(callArg()).toEqual({
      route: 'assets/list',
      query: { asset: 'KL&x=1' },
    });
  });

  it('transactionCall sends the asset and limit as query values', async () => {
    mockGet.mockResolvedValue({ error: '', pagination: {} });

    await transactionCall('KID-36W3');

    expect(callArg()).toEqual({
      route: 'transaction/list',
      query: { asset: 'KID-36W3', limit: 5 },
    });
  });

  it('smartContractTransactionDetailsCall escapes the hash and sends withResults', async () => {
    mockGet.mockResolvedValue({ error: '', data: { transaction: {} } });

    await smartContractTransactionDetailsCall('abc?x=1&');

    expect(callArg()).toEqual({
      route: 'transaction/abc%3Fx%3D1%26',
      query: { withResults: true },
    });
  });

  it('requestAssetsList still asks for the joined asset list', async () => {
    mockGet.mockResolvedValue({ error: '', data: { assets: [] } });

    await requestAssetsList({
      data: { itos: [{ assetId: 'KLV' }, { assetId: 'KFI' }] },
    } as never);

    expect(callArg()).toEqual({
      route: 'assets/list',
      query: { asset: 'KLV,KFI' },
    });
  });
});

describe('preserved big amounts stay opt-in per request', () => {
  it('the exact-display requests ask for the digit twins', async () => {
    mockGet.mockResolvedValue({
      error: '',
      data: { assets: [], pools: [] },
      pagination: { totalPages: 1 },
    });

    await requestAssetsQuery(1, 10, routerWith({}));
    await getAsset('KLV');
    await requestAssetsPoolsQuery(1, 10, routerWith({}));

    expect(callArg(0)).toMatchObject({ preserveBigAmounts: true });
    expect(callArg(1)).toMatchObject({ preserveBigAmounts: true });
    expect(callArg(2)).toMatchObject({ preserveBigAmounts: true });
  });

  it('a transaction request does not, so the raw view stays verbatim', async () => {
    await transactionCall('KLV');

    expect(callArg()).not.toHaveProperty('preserveBigAmounts');
  });

  it('nor does the by-hash request that feeds the Raw Tx card', async () => {
    await getTransaction('abc123');

    expect(callArg()).toEqual({ route: 'transaction/abc123' });
  });
});
