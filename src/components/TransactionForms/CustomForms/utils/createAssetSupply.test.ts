import { precisionParse } from '@/components/Contract/utils';
import { parseCreateAsset } from '../CreateAsset';

jest.mock('@/utils/precisionFunctions', () => ({
  getPrecision: jest.fn(async () => 6),
}));
// The form components reach this ESM package, which Jest cannot transform.
jest.mock('react-syntax-highlighter', () => ({}));

const parse = (form: Record<string, unknown>) =>
  parseCreateAsset({ ticker: 'tst', ...form });

// What reaches the node: the form values, parsed, scaled and serialized.
const send = async (form: Record<string, unknown>) =>
  JSON.parse(
    JSON.stringify(await precisionParse(parse(form), 'CreateAssetContract')),
  );

describe('create asset supply', () => {
  it('keeps the decimals of a fungible supply', async () => {
    const out = await send({
      type: 0,
      precision: 5,
      initialSupply: 1234.56789,
      maxSupply: 99999.99999,
    });
    expect(out.initialSupply).toBe(123456789);
    expect(out.maxSupply).toBe(9999999999);
  });

  it('sends a whole supply as before', async () => {
    const out = await send({
      type: 0,
      precision: 4,
      initialSupply: 10,
      maxSupply: 1000,
    });
    expect(out.initialSupply).toBe(100000);
    expect(out.maxSupply).toBe(10000000);
  });

  it('reads a supply the number input hands over in exponent form', async () => {
    const out = await send({ type: 0, precision: 8, maxSupply: 0.0000001 });
    expect(String(0.0000001)).toBe('1e-7');
    expect(out.maxSupply).toBe(10);
  });

  it('removes thousands separators', async () => {
    const wizard = await send({
      type: 0,
      precision: 2,
      initialSupply: '1,234,567',
      maxSupply: '10,000,000',
    });
    const decimal = await send({ type: 0, precision: 1, maxSupply: '1,234.5' });
    expect(wizard.initialSupply).toBe(123456700);
    expect(wizard.maxSupply).toBe(1000000000);
    expect(decimal.maxSupply).toBe(12345);
  });

  it.each([
    ['an empty number input', NaN, 0],
    ['an empty text input', '', 0],
    ['zero', 0, 0],
    ['null', null, 0],
    ['Infinity', Infinity, 0],
  ])('sends 0 for %s', async (_label, value, expected) => {
    const out = await send({
      type: 0,
      precision: 2,
      initialSupply: value,
      maxSupply: value,
    });
    expect(out.initialSupply).toBe(expected);
    expect(out.maxSupply).toBe(expected);
  });

  it('sends null for the initial supply an NFT form does not show', async () => {
    const out = await send({ type: 1, maxSupply: 1000 });
    expect(out.maxSupply).toBe(1000);
    expect(out.initialSupply).toBeNull();
  });

  it('scales an SFT max supply by its precision', async () => {
    const out = await send({ type: 2, precision: 3, maxSupply: 1000 });
    expect(out.maxSupply).toBe(1000000);
  });

  // The form rejects these; this pins what would be sent if one got through.
  it('refuses a supply with more decimals than the asset has', async () => {
    await expect(
      send({ type: 0, precision: 2, maxSupply: 1.23456 }),
    ).rejects.toThrow(/Max supply 1\.23456 has too many decimals/);
  });

  it('scales a negative supply the form validation should have stopped', async () => {
    const negative = await send({ type: 0, precision: 2, maxSupply: -1.5 });
    expect(negative.maxSupply).toBe(-150);
  });

  it('sends a supply above 2^53 that a double can hold as that integer', async () => {
    const out = await send({
      type: 0,
      precision: 8,
      maxSupply: 123456789.12345678,
    });
    expect(Number.isInteger(out.maxSupply)).toBe(true);
    expect(out.maxSupply).toBe(12345678912345678);
  });

  it('does not throw on a numeric maxAmount from a link', () => {
    expect(parse({ type: 0, maxAmount: 5 }).maxAmount).toBe(5);
    expect(parse({ type: 0, maxAmount: '1,000' }).maxAmount).toBe(1000);
  });
});
