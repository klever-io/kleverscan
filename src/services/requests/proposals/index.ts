import { paramRows } from '@/components/NetworkParamsList/paramRows';
import { proposalsMap } from '@/components/Tabs/NetworkParams/proposalsMap';
import api from '@/services/api';
import { IParamList, IPaginatedResponse, IResponse } from '@/types';
import {
  INetworkParams,
  INodeOverview,
  IParsedNetworkParam,
  IProposalsResponse,
} from '@/types/proposals';
import { NextRouter } from 'next/router';

export const getParamsList = async (): Promise<IParamList[] | undefined> => {
  const { data } = await api.get({ route: 'network/network-parameters' });

  let networkParams = {} as IParsedNetworkParam[];
  const paramsList = [] as IParamList[];

  if (data) {
    networkParams = Object.keys(proposalsMap).map((key, index) => {
      return {
        number: index,
        parameter: proposalsMap[key as keyof typeof proposalsMap]
          ? proposalsMap[key as keyof typeof proposalsMap].message
          : '',
        currentValue: data.parameters[key]?.value,
        parameterLabel: key,
      };
    });
  }

  networkParams.length &&
    networkParams?.forEach((param: IParsedNetworkParam) => {
      paramsList.push({
        value: param.number,
        label: `${param.parameter}: ${param.currentValue}`,
        currentValue: param.currentValue,
        parameterLabel: param.parameterLabel,
      });
    });

  return paramsList;
};

export const dataOverviewCall = async (): Promise<
  INodeOverview | undefined
> => {
  try {
    const proposalResponse: IResponse = await api.get({
      route: 'node/overview',
    });
    return proposalResponse?.data?.overview;
  } catch (error) {
    console.error(error);
  }
};

export const dataNetworkParams = async (): Promise<
  INetworkParams | undefined
> => {
  try {
    const res = await api.get({
      route: 'network/network-parameters',
    });
    return res?.data?.parameters;
  } catch (error) {
    console.error(error);
  }
};

const STATUS_ALLOWLIST = [
  'ActiveProposal',
  'ApprovedProposal',
  'DeniedProposal',
] as const;

const allowedStatus = (value: unknown): string =>
  typeof value === 'string' &&
  (STATUS_ALLOWLIST as readonly string[]).includes(value)
    ? value
    : '';

export const requestProposals = async (
  page: number,
  limit: number,
  router: NextRouter,
): Promise<IResponse> => {
  // Through `query`: a `status` from the URL carrying `&page=999` used to add a
  // second `page` ahead of this one, which the proxy answered instead.
  const proposals: IProposalsResponse = await api.get({
    route: 'proposals/list',
    query: { status: allowedStatus(router.query.status), page, limit },
  });
  const list: any[] = proposals?.data?.proposals ?? [];
  return { ...proposals, data: { proposals: list } };
};

export interface IProposalCounts {
  active: number | undefined;
  approved: number | undefined;
  denied: number | undefined;
}

const countFor = async (status: string): Promise<number | undefined> => {
  try {
    const res: any = await api.get({
      route: 'proposals/list',
      query: { status, limit: 1 },
    });
    if (res?.error) return undefined;
    const total = res?.pagination?.totalRecords;
    return typeof total === 'number' && Number.isFinite(total)
      ? total
      : undefined;
  } catch {
    return undefined;
  }
};

export const requestProposalCounts = async (): Promise<IProposalCounts> => {
  const [active, approved, denied] = await Promise.all(
    STATUS_ALLOWLIST.map(countFor),
  );
  return { active, approved, denied };
};

export const requestProposalTotal = async (): Promise<number | undefined> => {
  try {
    const res: any = await api.get({
      route: 'proposals/list',
      query: { limit: 1 },
    });
    if (res?.error) return undefined;
    const total = res?.pagination?.totalRecords;
    return typeof total === 'number' && Number.isFinite(total)
      ? total
      : undefined;
  } catch {
    return undefined;
  }
};

export const requestNetworkParamRows =
  async (): Promise<IPaginatedResponse> => {
    const { data } = await api.get({ route: 'network/network-parameters' });
    return {
      data: { parameters: paramRows(data) },
      pagination: undefined,
      code: '',
      error: '',
    } as IPaginatedResponse;
  };
