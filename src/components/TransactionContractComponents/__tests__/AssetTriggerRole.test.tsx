jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({
    getInteractionsButtons: () => [],
  }),
}));

jest.mock('qrcode.react', () => ({
  QRCodeSVG: () => <svg data-testid="qr-code" />,
}));

jest.mock('@/components/InputGlobal', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: (props: React.InputHTMLAttributes<HTMLInputElement>) =>
      React.createElement('input', props),
  };
});

jest.mock('@/assets/coins', () => {
  const React = require('react');
  return {
    KLV: React.forwardRef(
      (props: React.SVGProps<SVGSVGElement>, ref: React.Ref<SVGSVGElement>) =>
        React.createElement('svg', { ...props, ref }),
    ),
  };
});

jest.mock('@/utils/hooks', () => ({
  usePrecision: () => 6,
  usePackInfoPrecisions: () => [{}],
}));

jest.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// The real icons are svg imports, which Jest cannot render.
jest.mock('@/assets/status', () => ({
  getStatusIcon: () => () => null,
  statusWithIcon: (on: boolean) => <span>{on === true ? 'Yes' : 'No'}</span>,
}));

import theme from '@/styles/theme';
import { Contract, EnumTriggerTypeName } from '@/types/contracts';
import { screen, within } from '@testing-library/dom';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import { AssetTrigger } from '../index';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const renderAddRole = (flags: Record<string, boolean>) =>
  act(() => {
    root.render(
      <ThemeProvider theme={theme}>
        <AssetTrigger
          sender="klv1sender"
          type={11}
          typeString={Contract.AssetTrigger}
          parameter={{
            triggerType: EnumTriggerTypeName.AddRole,
            assetId: 'TST-AAAA',
            role: {
              address: 'klv1role',
              hasRoleMint: false,
              hasRoleSetITOPrices: false,
              ...flags,
            },
          }}
          contractIndex={0}
          filteredReceipts={[]}
          renderMetadata={() => null}
        />
      </ThemeProvider>,
    );
  });

const shown = (label: string) =>
  within(screen.getByText(label).parentElement as HTMLElement).getByText(
    /^(Yes|No)$/,
  ).textContent;

describe('Asset Trigger Add Role details', () => {
  it.each([
    [{ hasRoleDeposit: true, hasRoleTransfer: false }, 'Yes', 'No'],
    [{ hasRoleDeposit: false, hasRoleTransfer: true }, 'No', 'Yes'],
    [{}, 'No', 'No'],
  ])('shows deposit and transfer of %j', (flags, deposit, transfer) => {
    renderAddRole(flags);

    expect(shown('HasRoleDeposit')).toBe(deposit);
    expect(shown('HasRoleTransfer')).toBe(transfer);
    expect(shown('HasRoleMint')).toBe('No');
  });
});
