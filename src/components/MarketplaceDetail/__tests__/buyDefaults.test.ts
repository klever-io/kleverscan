import { buyDefaults } from '../buyDefaults';

const ORDER_ID = 'c0ffee0000000001';
const CURRENCY = 'TESTCUR-WXYZ';

const row = (overrides: Record<string, unknown> = {}) =>
  ({
    orderId: ORDER_ID,
    currencyId: CURRENCY,
    price: 12_500_000_000,
    precision: 6,
    ...overrides,
  }) as Parameters<typeof buyDefaults>[0];

// Copy of addPrecision in components/Contract/utils.ts, which a market buy
// applies to the form's amount on submit.
const submittedRaw = (amount: number, precision: number) =>
  Math.round(amount * 10 ** precision);

// The modal seeds the form through JSON (resetForms in the multicontract context).
const seeded = <T>(defaults: T): T => JSON.parse(JSON.stringify(defaults));

const WITHOUT_AMOUNT = { buyType: 1, id: ORDER_ID, currencyId: CURRENCY };

describe('buyDefaults', () => {
  it('fills the buy type, order id, currency and display price', () => {
    expect(buyDefaults(row())).toStrictEqual({
      buyType: 1,
      id: ORDER_ID,
      currencyId: CURRENCY,
      amount: 12500,
    });
  });

  it.each([
    [12_500_000_000, 0, 12_500_000_000],
    [12_500_000_000, 6, 12500],
    [12_500_000_000, 8, 125],
    [1_250_000_000, 8, 12.5],
    [123_456_789, 6, 123.456789],
    [1, 0, 1],
    [1, 6, 0.000001],
    [1, 8, 0.00000001],
    [1, 18, 1e-18],
    [1, 308, 1e-308],
    [Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER],
    [Number.MAX_SAFE_INTEGER, 8, 90071992.54740991],
  ])('converts raw %d at precision %d to %d', (price, precision, display) => {
    const { amount } = buyDefaults(row({ price, precision }));
    expect(typeof amount).toBe('number');
    expect(amount).toBe(display);
  });

  it.each([
    [12_500_000_000, 0],
    [12_500_000_000, 6],
    [12_500_000_000, 8],
    [1_250_000_000, 8],
    [123_456_789, 6],
    [1, 6],
    [1, 8],
    [999_999_999_999, 6],
    [Number.MAX_SAFE_INTEGER, 8],
  ])(
    'submits raw %d at precision %d as exactly the order price',
    (price, precision) => {
      const { amount } = seeded(buyDefaults(row({ price, precision })));
      expect(submittedRaw(amount as number, precision)).toBe(price);
    },
  );

  it('leaves the amount out when the submit conversion would change the price', () => {
    const price = Number.MAX_SAFE_INTEGER;
    expect(submittedRaw(9007199254.740991, 6)).not.toBe(price);
    expect(buyDefaults(row({ price, precision: 6 }))).toStrictEqual(
      WITHOUT_AMOUNT,
    );
  });

  it.each([
    ['zero', 0],
    ['negative', -12_500_000_000],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['fractional', 1.5],
    ['above MAX_SAFE_INTEGER', 2 ** 53],
    ['far above MAX_SAFE_INTEGER', 1e21],
    ['a digit string', '12500000000'],
    ['undefined', undefined],
    ['null', null],
  ])('leaves the amount out for a %s price', (_name, price) => {
    expect(buyDefaults(row({ price }))).toStrictEqual(WITHOUT_AMOUNT);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['negative', -1],
    ['fractional', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['a digit string', '6'],
    ['past the largest finite power of ten', 309],
  ])('leaves the amount out for a %s precision', (_name, precision) => {
    expect(buyDefaults(row({ precision }))).toStrictEqual(WITHOUT_AMOUNT);
  });

  it('leaves the amount out for a precision a hair above an integer', () => {
    const precision = 1 + 1e-10;
    expect(submittedRaw(12.5, precision)).toBe(125);
    expect(buyDefaults(row({ price: 125, precision }))).toStrictEqual(
      WITHOUT_AMOUNT,
    );
  });

  it('does not build a giant digit string for an absurd precision', () => {
    expect(buyDefaults(row({ precision: 2 ** 30 }))).toStrictEqual(
      WITHOUT_AMOUNT,
    );
  });

  it.each([
    ['empty', ''],
    ['undefined', undefined],
    ['null', null],
    ['a number', 123],
  ])(
    'leaves currency and amount out for a %s currency',
    (_name, currencyId) => {
      expect(buyDefaults(row({ currencyId }))).toStrictEqual({
        buyType: 1,
        id: ORDER_ID,
      });
    },
  );

  it('keeps the currency but no amount when the form would look up another id', () => {
    expect(buyDefaults(row({ currencyId: 'testcur-wxyz' }))).toStrictEqual({
      buyType: 1,
      id: ORDER_ID,
      currencyId: 'testcur-wxyz',
    });
  });

  it('survives the JSON seeding of the modal unchanged', () => {
    const defaults = buyDefaults(row({ price: 1, precision: 8 }));
    expect(seeded(defaults)).toStrictEqual(defaults);
  });
});
