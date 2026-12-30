import theme from '@/styles/theme';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-dom', () =>
  jest.requireActual('../__mocks__/detailShims').reactDomShim(),
);
jest.mock('next-i18next', () =>
  jest.requireActual('../__mocks__/detailShims').i18nShim(),
);

const mockReload = jest.fn();
jest.mock('next/router', () => ({
  useRouter: () => ({
    reload: () => mockReload(),
  }),
}));

import MarketplaceUnavailable from '../Unavailable';

beforeEach(() => mockReload.mockReset());

const mount = () =>
  render(
    <ThemeProvider theme={theme}>
      <MarketplaceUnavailable />
    </ThemeProvider>,
  );

describe('MarketplaceUnavailable', () => {
  it('shows the message and the sub line', () => {
    mount();
    expect(
      screen.getByText('This marketplace could not be loaded'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The API did not answer. The marketplace may still exist.',
      ),
    ).toBeInTheDocument();
  });

  it('offers a real button that reloads the page', () => {
    mount();
    const button = screen.getByRole('button', { name: 'Try again' });
    expect(button).toHaveAttribute('type', 'button');
    expect(mockReload).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(mockReload).toHaveBeenCalledTimes(1);
  });
});
