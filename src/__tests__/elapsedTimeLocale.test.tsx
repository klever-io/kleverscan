import { IRowSection } from '@/types';
import theme from '@/styles/theme';
import { render } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockState: { locale: string; row: unknown } = { locale: 'en', row: {} };

jest.mock('next-i18next', () => {
  const { translatorFor } = jest.requireActual('@/utils/localeKeys');
  const translators = new Map<string, unknown>();
  return {
    useTranslation: (ns: string | string[]) => {
      const key = `${mockState.locale}/${Array.isArray(ns) ? ns[0] : ns}`;
      if (!translators.has(key)) {
        translators.set(key, translatorFor(...key.split('/')));
      }
      return { t: translators.get(key) };
    },
  };
});

jest.mock('next/router', () => {
  const router = { isReady: true, pathname: '/', query: {}, push: jest.fn() };
  return { useRouter: () => router };
});

jest.mock('@/components/Table', () => ({
  __esModule: true,
  default: ({
    rowSections,
    MobileCard,
    mobileCardProps,
  }: {
    rowSections: (item: unknown) => IRowSection[];
    MobileCard?: React.FC<Record<string, unknown>>;
    mobileCardProps?: Record<string, unknown>;
  }) => (
    <>
      <div data-testid="row">
        {rowSections(mockState.row).map((section, index) => {
          const Cell = section.element as React.FC;
          return <Cell key={index} />;
        })}
      </div>
      {MobileCard && (
        <div data-testid="card">
          <MobileCard item={mockState.row} index={0} {...mobileCardProps} />
        </div>
      )}
    </>
  ),
}));
jest.mock('@/components/Tooltip', () => ({
  __esModule: true,
  default: ({ Component }: { Component?: React.FC }) =>
    Component ? <Component /> : null,
}));

jest.mock('@/components/Modals/ConfirmPayload', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/utils/parseValues', () => ({
  parseAddress: (value: string) => value,
  parseJson: (value: string) => value,
}));
jest.mock('@/utils/contracts', () => ({
  contractTypes: () => 'FreezeContractType',
  filteredSections: () => [],
  getLabelForTableField: () => [],
  smartContractInvokesTransactionsTableHeaders: [],
}));
jest.mock('@/contexts/mobile', () => ({
  useMobile: () => ({ isTablet: true, isMobile: false }),
}));
jest.mock('@/contexts/mainPage', () => ({
  homeDefaultInterval: 0,
  useHomeData: () => ({ transactions: [], loadingTransactions: false }),
}));
jest.mock('@/pages/transaction/[hash]', () => ({ getRawTxTheme: () => ({}) }));
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () => () => null,
}));
jest.mock('@/components/Layout/Title', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/BlocksList/Summary', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/BlocksList/Filters', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/SmartContractsList/Summary', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/SmartContractsList/MostUsed', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/SmartContractsList/Filters', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/SmartContractsList/cells', () => ({
  ContractCell: () => null,
  DeployerCell: () => null,
  DeployerCountBadge: () => null,
}));
jest.mock('@/components/SmartContractsList/useDeployerCount', () => ({
  useDeployerCount: () => undefined,
}));
jest.mock('@/components/TransactionsList/useContractName', () => ({
  useContractName: () => undefined,
}));
jest.mock('@/components/DataList/useDeferred', () => ({
  useDeferred: () => false,
}));
jest.mock('@/components/TransactionDetails/TokenOperations', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/ExplorerLink', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Copy', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/InputGlobal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/assets/icons', () =>
  Object.fromEntries(
    Object.keys(jest.requireActual('@/assets/icons')).map(name => [
      name,
      () => null,
    ]),
  ),
);
jest.mock('@/assets/status', () => ({ getStatusIcon: () => () => null }));
jest.mock('@/components/QrCodeModal', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('react-dom', () => {
  const actual = jest.requireActual('react-dom');
  const client = jest.requireActual('react-dom/client');
  const ReactLib = jest.requireActual('react');
  const roots = new Map<
    Element,
    { render: (ui: React.ReactNode) => void; unmount: () => void }
  >();

  return {
    ...actual,
    render: (ui: React.ReactNode, container: Element) => {
      let root = roots.get(container);
      if (!root) {
        root = client.createRoot(container);
        roots.set(container, root);
      }
      ReactLib.act(() => {
        root.render(ui);
      });
      return root;
    },
    unmountComponentAtNode: (container: Element) => {
      const root = roots.get(container);
      if (!root) return false;
      ReactLib.act(() => {
        root.unmount();
      });
      roots.delete(container);
      return true;
    },
  };
});

import UpdatedAgo from '@/components/BlocksList/UpdatedAgo';
import HomeTransactions from '@/components/Home/HomeTransactions';
import SmartContractsTransactions from '@/components/SmartContracts/SmartContractsTransactions';
import SCTransactionDetails from '@/components/SmartContracts/SmartContractTransaction';
import SCDeployedByAddress from '@/components/Tabs/SCDeployedByAddress';
import OverviewDetails from '@/components/TransactionDetails/OverviewDetails';
import Blocks from '@/pages/blocks';
import SmartContracts from '@/pages/smart-contracts';

const NOW = Date.UTC(2026, 11, 30, 12, 0, 0);
const AT = NOW - 30 * 1000;
const DATE = '12/30/26 11:59 UTC';

const ROW = {
  hash: 'abc123',
  nonce: 42,
  timestamp: AT / 1000,
  status: 'success',
  sender: 'klv1sender',
  contract: [],
  receipts: [],
  kAppFee: 0,
  bandwidthFee: 0,
};

const textOf = (ui: React.ReactElement, selector?: string): string => {
  const { container } = render(
    <ThemeProvider theme={theme}>{ui}</ThemeProvider>,
  );
  const node = selector ? container.querySelector(selector) : container;
  return node?.textContent ?? '';
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  mockState.row = ROW;
});
afterEach(() => {
  jest.useRealTimers();
});

describe.each([
  ['en', '30 secs', '30 secs ago', 'Updated 30 secs ago'],
  ['pt-BR', '30 seg', '30 seg atrás', 'Atualizado há 30 seg'],
])('elapsed times in %s', (locale, age, elapsed, updated) => {
  beforeEach(() => {
    mockState.locale = locale;
  });

  it('blocks list, on the row and the mobile card', () => {
    expect(textOf(<Blocks />, '[data-testid=row]')).toContain(elapsed);
    expect(textOf(<Blocks />, '[data-testid=card]')).toContain(elapsed);
  });

  it('updated line above the blocks list', () => {
    expect(textOf(<UpdatedAgo at={AT} />)).toBe(updated);
  });

  it('smart contracts list, on the row and the mobile card', () => {
    expect(textOf(<SmartContracts />, '[data-testid=row]')).toContain(elapsed);
    expect(textOf(<SmartContracts />, '[data-testid=card]')).toContain(elapsed);
  });

  it('contracts deployed by an account', () => {
    const props = { query: {} } as unknown as React.ComponentProps<
      typeof SCDeployedByAddress
    >['smartContractsTableProps'];
    expect(
      textOf(
        <SCDeployedByAddress smartContractsTableProps={props} />,
        '[data-testid=row]',
      ),
    ).toContain(elapsed);
  });

  it('home transactions on a tablet', () => {
    expect(textOf(<HomeTransactions />)).toContain(`${elapsed} (${DATE})`);
  });

  it('transaction overview', () => {
    expect(
      textOf(
        <OverviewDetails
          hash="abc123"
          nonce={1}
          sender="klv1sender"
          bandwidthFee={0}
          signature={[]}
          timestamp={AT}
        />,
      ),
    ).toContain(`${elapsed} (${DATE})`);
  });

  it('smart contract transaction', () => {
    const data = ROW as unknown as React.ComponentProps<
      typeof SCTransactionDetails
    >['transactionData'];
    expect(textOf(<SCTransactionDetails transactionData={data} />)).toContain(
      `${age}(${DATE})`,
    );
  });

  it('smart contract invokes', () => {
    expect(
      textOf(<SmartContractsTransactions contractAddress="klv1contract" />),
    ).toContain(age);
  });
});
