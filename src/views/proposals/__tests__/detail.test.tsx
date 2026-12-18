import { render, screen } from '@testing-library/react';
import React from 'react';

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

jest.mock('@/components/InputGlobal', () => ({
  __esModule: true,
  default: () => null,
}));

import { ThemeProvider } from 'styled-components';
import theme from '@/styles/theme';
import { BigSpan, DescriptionContainer, RowDescription } from '../detail';

const description = 'First paragraph.\n\nSecond paragraph.';

const draw = (expandDescription: boolean) =>
  render(
    <ThemeProvider theme={theme}>
      <RowDescription>
        <DescriptionContainer expandDescription={expandDescription}>
          <BigSpan expandDescription={expandDescription}>{description}</BigSpan>
        </DescriptionContainer>
      </RowDescription>
    </ThemeProvider>,
  );

const importantProps = (element: HTMLElement) => {
  const selectors = Array.from(element.classList).map(name => `.${name}`);
  const important = new Set<string>();
  Array.from(document.styleSheets).forEach(sheet =>
    Array.from(sheet.cssRules).forEach(rule => {
      if (!(rule instanceof CSSStyleRule)) return;
      if (!selectors.includes(rule.selectorText)) return;
      Array.from(rule.style).forEach(prop => {
        if (rule.style.getPropertyPriority(prop) === 'important') {
          important.add(prop);
        }
      });
    }),
  );
  return important;
};

describe('BigSpan', () => {
  it('keeps the description line breaks and scrolls past 20 lines when expanded', () => {
    draw(true);
    const style = getComputedStyle(screen.getByText(/First paragraph/));
    expect(style.whiteSpace).toBe('pre-line');
    expect(style.maxHeight).toBe('20lh');
    expect(style.overflowY).toBe('auto');
  });

  it('overrides the Row span nowrap and overflow rules', () => {
    draw(true);
    const important = importantProps(screen.getByText(/First paragraph/));
    expect(important).toContain('white-space');
    expect(important).toContain('overflow-y');
  });

  it('stays on one line when collapsed', () => {
    draw(false);
    const style = getComputedStyle(screen.getByText(/First paragraph/));
    expect(style.whiteSpace).toBe('nowrap');
    expect(style.maxHeight).not.toBe('20lh');
  });
});
