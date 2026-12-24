import { contractOptions } from '@/utils/contracts';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { contractFormKeys, nestedFormKeys } from '../formKeys';

// The real options module is wanted here; its render helpers are not, and
// Jest cannot load what they import.
jest.mock('@/utils/precisionFunctions', () => ({ getPrecision: jest.fn() }));
jest.mock('@/utils/transactionListSections', () => ({}));

describe('contractFormKeys', () => {
  it.each(contractOptions.map(option => option.value))(
    'has a list for %s',
    type => {
      expect(Object.keys(contractFormKeys)).toContain(type);
      expect(Array.isArray(contractFormKeys[type])).toBe(true);
    },
  );

  it('has no list for a type that is not offered', () => {
    const offered = contractOptions.map(option => option.value).sort();

    expect(Object.keys(contractFormKeys).sort()).toEqual(offered);
  });
});

const FORMS = join(
  __dirname,
  '../../../components/TransactionForms/CustomForms',
);

const sourcesOf = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === '__tests__' ? [] : sourcesOf(path);
    return /\.tsx?$/.test(entry.name) ? [readFileSync(path, 'utf8')] : [];
  });

type Shape = (typeof nestedFormKeys)[string];

// `royalties.address`, `packInfo[].packs[].amount`: an index reads as [].
const pathsOf = (
  path: string,
  shape: Shape,
): { leaves: string[]; holders: string[] } => {
  const own = shape.list ? `${path}[]` : path;
  const found = { leaves: [] as string[], holders: [path] };
  Object.entries(shape.keys).forEach(([key, field]) => {
    if (field === true) return found.leaves.push(`${own}.${key}`);
    const inner = pathsOf(`${own}.${key}`, field);
    found.leaves.push(...inner.leaves);
    found.holders.push(...inner.holders);
  });
  return found;
};

describe('nestedFormKeys', () => {
  const listed = Object.entries(nestedFormKeys).map(([key, shape]) =>
    pathsOf(key, shape),
  );
  const leaves = listed.flatMap(found => found.leaves);
  const holders = listed.flatMap(found => found.holders);

  // Every nested path the forms name, in a string or a template.
  const nested = new RegExp(
    `[\`'"]((?:${Object.keys(nestedFormKeys).join('|')})` +
      `(?:\\[[^\\]\`'"]*\\]|\\.[A-Za-z_]+)+)[\`'"]`,
    'g',
  );
  const named = new Set(
    sourcesOf(FORMS).flatMap(source =>
      [...source.matchAll(nested)].map(match =>
        match[1].replace(/\[[^\]]*\]/g, '[]'),
      ),
    ),
  );

  // Drawn disabled with a fixed 0 and never sent: a link has no say in it.
  const fixed = ['packInfo[].firstAmount'];
  // Read off the item by ArgumentsSection, or by the dropdown it draws.
  const readOffItem = [
    'arguments[].name',
    'arguments[].type',
    'arguments[].raw_type',
    'arguments[].required',
    'arguments[].options[].label',
    'arguments[].options[].value',
  ];

  it('finds the nested names of the forms', () => {
    expect(named.size).toBeGreaterThan(40);
    expect(named).toContain('packInfo[].packs[].price');
    expect(named).toContain('properties.canMint');
  });

  it('lists every nested name a form has an input for', () => {
    const known = [...leaves, ...holders, ...fixed];

    expect([...named].filter(path => !known.includes(path))).toEqual([]);
  });

  it('lists no nested name that no form has an input for', () => {
    expect(
      leaves.filter(path => !named.has(path) && !readOffItem.includes(path)),
    ).toEqual([]);
  });

  it('lists of an argument only what ArgumentsSection reads off it', () => {
    const section = readFileSync(
      join(FORMS, 'SmartContract/ArgumentsSection.tsx'),
      'utf8',
    );
    const read = new Set(
      [...section.matchAll(/\bfield\??\.([A-Za-z_]+)/g)].map(match => match[1]),
    );
    read.delete('id');
    // The choices of an enum come from the ABI, never from a link.
    read.delete('options');

    // `type` is kept for old links; the section draws a row by its raw type.
    read.add('type');

    expect([...read].sort()).toEqual(
      Object.keys(nestedFormKeys.arguments.keys).sort(),
    );
  });
});
