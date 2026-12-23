import { initialFormValues } from '../initialFormValues';

const draft = JSON.stringify({
  buyType: 1,
  id: 'c0ffee00000000aa',
  currencyId: 'TESTCUR-WXYZ',
  amount: 99,
});

describe('initialFormValues', () => {
  it('uses the clicked button values, not a draft left by an earlier form', () => {
    const defaults = { buyType: 1, id: 'c0ffee00000000bb', amount: 12.5 };
    expect(initialFormValues(defaults, draft)).toEqual(defaults);
  });

  it('returns a copy, so the form cannot change the button values', () => {
    const defaults = { id: 'c0ffee00000000bb' };
    expect(initialFormValues(defaults, undefined)).not.toBe(defaults);
  });

  it('restores the draft when no values are passed, as after a reload', () => {
    expect(initialFormValues(undefined, draft)).toEqual(JSON.parse(draft));
  });

  it.each([undefined, '', ['x'], 5])(
    'starts empty without values and with draft %p',
    value => {
      expect(initialFormValues(undefined, value)).toEqual({});
    },
  );
});
