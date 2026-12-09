import assert from 'node:assert/strict';
import test from 'node:test';
import {baselineQuantityMatches, receiptUnitRate, validateReceiptQuantity} from '../src/receipt-quantity.ts';

test('whole item counts, including large safe counts, are accepted', () => {
  for (const amount of [1, 6, 12, Number.MAX_SAFE_INTEGER]) validateReceiptQuantity({kind:'count',amount});
});
test('fractional and unsafe item counts are rejected', () => {
  for (const amount of [0.5, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => validateReceiptQuantity({kind:'count',amount}), /safe integer count/);
});
test('invalid physical quantities are rejected', () => {
  for (const amount of [0, -1, Infinity, NaN]) assert.throws(() => validateReceiptQuantity({kind:'mass',amount}), /Invalid receipt quantity/);
});
test('normal and free purchases produce finite unit rates', () => {
  assert.equal(receiptUnitRate({kind:'mass',amount:500}, 250), 0.5);
  assert.equal(receiptUnitRate({kind:'volume',amount:0.25}, 0), 0);
  assert.equal(receiptUnitRate({kind:'count',amount:6}, 300), 50);
});
test('unrepresentable unit rates and invalid cents are rejected', () => {
  assert.throws(() => receiptUnitRate({kind:'mass',amount:Number.MIN_VALUE}, 100), /not representable/);
  for (const cents of [-1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => receiptUnitRate({kind:'count',amount:1}, cents), /integer cents/);
});
test('discrete baseline comparison is exact even at large counts', () => {
  for (const amount of [1, 1e12, Number.MAX_SAFE_INTEGER]) {
    const actual = {kind:'count',amount} as const;
    assert.equal(baselineQuantityMatches(actual, amount), true);
    assert.equal(baselineQuantityMatches(actual, amount - 1), false);
    assert.equal(baselineQuantityMatches(actual, amount + 1), false);
  }
});
test('physical baseline comparison allows rounding but rejects quantity differences', () => {
  const actual = {kind:'mass',amount:453.59237} as const;
  assert.equal(baselineQuantityMatches(actual, 453.59237 + 1e-10), true);
  assert.equal(baselineQuantityMatches(actual, 454), false);
  assert.equal(baselineQuantityMatches({kind:'volume',amount:1e-12}, 2e-12), false);
  for (const amount of [0, -1, NaN, Infinity]) assert.equal(baselineQuantityMatches(actual, amount), false);
});
