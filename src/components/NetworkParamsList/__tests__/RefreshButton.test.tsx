import theme from '@/styles/theme';
import darkTheme from '@/styles/theme/dark';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import React from 'react';
import { ThemeProvider } from 'styled-components';
import { PARAMS_DATA_NAME } from '../columns';
import RefreshButton from '../RefreshButton';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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

jest.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? _key,
  }),
}));

const draw = (
  onRefresh: () => void,
  appTheme: typeof theme = theme,
  client: QueryClient = new QueryClient(),
) =>
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={appTheme}>
        <RefreshButton onRefresh={onRefresh} />
      </ThemeProvider>
    </QueryClientProvider>,
  );

describe('network parameters refresh button', () => {
  it('is a named button that asks for a refetch on click', () => {
    const onRefresh = jest.fn();
    draw(onRefresh);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('does not refetch until it is clicked', () => {
    const onRefresh = jest.fn();
    draw(onRefresh);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('uses the card background on the dark theme and the gray one on the light theme', () => {
    const background = (appTheme: typeof theme): string => {
      const { unmount } = draw(jest.fn(), appTheme);
      const value = getComputedStyle(
        screen.getByRole('button', { name: 'Refresh' }),
      ).backgroundColor;
      unmount();
      return value;
    };
    const toRgb = (color: string): string => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = color;
      return probe.style.backgroundColor;
    };

    expect(background(darkTheme as typeof theme)).toBe(
      toRgb(darkTheme.card.background),
    );
    expect(background(theme)).toBe(toRgb(theme.blueGray300));
  });

  it('spins the icon only while the parameters are being fetched', async () => {
    const client = new QueryClient();
    let release: () => void = () => undefined;
    const animation = (): string => {
      const css = Array.from(document.querySelectorAll('style'))
        .map(style => style.textContent ?? '')
        .join('');
      const button = screen.getByRole('button', { name: 'Refresh' });
      for (const name of Array.from(button.classList)) {
        const rule = css.match(
          new RegExp(`\\.${name} svg\\{[^}]*animation:([^;}]*)`),
        );
        if (rule) return rule[1];
      }
      return '';
    };
    draw(jest.fn(), theme, client);
    expect(animation()).toBe('none 1s linear infinite');

    await act(async () => {
      void client.fetchQuery({
        queryKey: [PARAMS_DATA_NAME],
        queryFn: () =>
          new Promise<null>(resolve => (release = () => resolve(null))),
      });
    });
    await waitFor(() =>
      expect(animation()).toMatch(
        /^(?!none)[a-zA-Z0-9_-]+ 1s linear infinite$/,
      ),
    );

    await act(async () => release());
    await waitFor(() => expect(animation()).toBe('none 1s linear infinite'));
  });
});
