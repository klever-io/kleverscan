export { reactDomShim } from '../../MarketplacesList/__mocks__/shims';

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
      t: (key: string, options?: { count?: number }) => {
        const path = key.includes(':') ? key.split(':')[1] : key;
        const count = options?.count;
        const suffix =
          count === undefined ? '' : count === 1 ? '_one' : '_other';
        const value = lookup(`${path}${suffix}`);
        if (typeof value !== 'string') {
          throw new Error(`missing marketPlaces locale key: ${key}`);
        }
        return value.replace('{{count}}', String(count));
      },
    }),
  };
};
