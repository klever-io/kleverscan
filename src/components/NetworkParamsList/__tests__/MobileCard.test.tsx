import theme from '@/styles/theme';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('next-i18next', () => {
  const bundle = jest.requireActual(
    '../../../../public/locales/en/proposals.json',
  );
  const lookup = (path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        bundle,
      );
  return {
    useTranslation: () => ({
      t: (key: string, options?: Record<string, unknown>) => {
        const path = key.includes(':') ? key.split(':')[1] : key;
        const value = lookup(path);
        if (typeof value !== 'string')
          throw new Error(`missing proposals locale key: ${key}`);
        return value.replace(/\{\{(\w+)\}\}/g, (whole, name) =>
          options && name in options ? String(options[name]) : whole,
        );
      },
    }),
  };
});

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

const mockGetButtons = jest.fn();
jest.mock('@/contexts/contractModal', () => ({
  useContractModal: () => ({ getInteractionsButtons: mockGetButtons }),
}));

import NetworkParamMobileCard from '../MobileCard';
import { INetworkParamRow } from '../paramRows';

const item: INetworkParamRow = {
  number: 0,
  name: 'FeePerDataByte',
  parameter: 'Fee per Data Byte',
  currentValue: '0.008 KLV/Byte',
};

const renderCard = (row: INetworkParamRow = item, index = 3) =>
  render(
    <ThemeProvider theme={theme}>
      <NetworkParamMobileCard item={row} index={index} />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockGetButtons.mockReset();
  mockGetButtons.mockImplementation((params: { title: string }[]) =>
    params.map(param => {
      const Button: React.FC = () => <button>{param.title}</button>;
      return Button;
    }),
  );
});

describe('NetworkParamMobileCard', () => {
  it('shows the number, the name and the value of one parameter', () => {
    renderCard();
    const card = screen.getByTestId('table-row-3');

    expect(card).toHaveTextContent('#0');
    expect(card).toHaveTextContent('Fee per Data Byte');
    expect(card).toHaveTextContent('0.008 KLV/Byte');
  });

  it('opens the proposal modal with the card number as the label', () => {
    renderCard({ ...item, number: 12 });

    expect(mockGetButtons.mock.calls[0][0][0]).toMatchObject({
      contractType: 'ProposalContract',
      defaultValues: { parameters: [{ label: 12, value: '' }] },
    });
    expect(screen.getByRole('button')).toHaveTextContent('Propose change');
  });

  it('does not mutate the row it renders', () => {
    const copy = { ...item };
    renderCard(item);

    expect(item).toEqual(copy);
  });
});
