import React from 'react';

export const reactDomShim = () => {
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
      const root = roots.get(container) ?? client.createRoot(container);
      roots.set(container, root);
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
};

export const i18nShim = () => {
  const bundle = jest.requireActual(
    '../../../../public/locales/en/marketPlaces.json',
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
      t: (key: string) => {
        const value = lookup(key.includes(':') ? key.split(':')[1] : key);
        if (typeof value !== 'string') {
          throw new Error(`missing marketPlaces locale key: ${key}`);
        }
        return value;
      },
    }),
  };
};
