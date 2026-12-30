import theme from '@/styles/theme';
import { fireEvent, screen } from '@testing-library/dom';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { RolesSection } from '..';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));

jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));

// Testnet shows the transfer switch (isKVMAvailable).
jest.mock('@/utils/networkFunctions', () => ({ getNetwork: () => 'Testnet' }));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const MINT = 'Has Role Mint';
const ITO = 'Has Role Set ITO Prices';
const DEPOSIT = 'Has Role Deposit';
const TRANSFER = 'Has Role Transfer';

const Harness = ({
  onSubmit,
}: {
  onSubmit: (v: Record<string, unknown>) => void;
}) => {
  const methods = useForm();
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <RolesSection />
          <button type="submit">go</button>
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

let root: Root;
let host: HTMLDivElement;
let onSubmit: jest.Mock;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  onSubmit = jest.fn();
  act(() => {
    root.render(<Harness onSubmit={onSubmit} />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const click = async (el: Element) => {
  await act(async () => {
    fireEvent.click(el);
  });
};

const addRoles = async (addresses: string[]) => {
  for (const [i, address] of addresses.entries()) {
    await click(screen.getByText('Add Role'));
    const input = host.querySelector(`input[name="roles[${i}].address"]`);
    await act(async () => {
      fireEvent.change(input as Element, { target: { value: address } });
    });
  }
};

const flag = (title: string, row: number) =>
  screen.getAllByRole('checkbox', { name: title })[row] as HTMLInputElement;

// The JSON copy is what parseCreateAsset hands on to the request.
const submitted = async () => {
  await click(screen.getByText('go'));
  const calls = onSubmit.mock.calls;
  return JSON.parse(JSON.stringify(calls[calls.length - 1][0]));
};

// Many clicks on real switches: slow on a loaded machine, not stuck.
jest.setTimeout(20000);

describe('Create Asset roles payload', () => {
  it('sends deposit and transfer inside the role they were set on', async () => {
    await addRoles(['klv1first', 'klv1second']);
    await click(flag(DEPOSIT, 0));
    await click(flag(TRANSFER, 1));

    const values = await submitted();

    expect(values).not.toHaveProperty('role');
    expect(values).toStrictEqual({
      roles: [
        {
          address: 'klv1first',
          hasRoleMint: false,
          hasRoleSetITOPrices: false,
          hasRoleDeposit: true,
          hasRoleTransfer: false,
        },
        {
          address: 'klv1second',
          hasRoleMint: false,
          hasRoleSetITOPrices: false,
          hasRoleDeposit: false,
          hasRoleTransfer: true,
        },
      ],
    });
  });

  it('sends every flag as false when no switch is touched', async () => {
    await addRoles(['klv1first', 'klv1second']);

    const values = await submitted();

    expect(values).not.toHaveProperty('role');
    expect(values).toStrictEqual({
      roles: ['klv1first', 'klv1second'].map(address => ({
        address,
        hasRoleMint: false,
        hasRoleSetITOPrices: false,
        hasRoleDeposit: false,
        hasRoleTransfer: false,
      })),
    });
  });

  it('keeps the flags of the other roles when the middle role is removed', async () => {
    await addRoles(['klv1first', 'klv1second', 'klv1third']);
    await click(flag(DEPOSIT, 0));
    await click(flag(MINT, 1));
    await click(flag(DEPOSIT, 1));
    await click(flag(TRANSFER, 1));
    await click(flag(ITO, 2));
    await click(flag(TRANSFER, 2));

    const trash = screen.getByText('Role 2').querySelector('svg');
    await click(trash as Element);

    expect(
      [MINT, ITO, DEPOSIT, TRANSFER].map(title => flag(title, 1).checked),
    ).toEqual([false, true, false, true]);

    const values = await submitted();

    expect(values).not.toHaveProperty('role');
    expect(values).toStrictEqual({
      roles: [
        {
          address: 'klv1first',
          hasRoleMint: false,
          hasRoleSetITOPrices: false,
          hasRoleDeposit: true,
          hasRoleTransfer: false,
        },
        {
          address: 'klv1third',
          hasRoleMint: false,
          hasRoleSetITOPrices: true,
          hasRoleDeposit: false,
          hasRoleTransfer: true,
        },
      ],
    });
  });
});
