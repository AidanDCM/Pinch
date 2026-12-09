import assert from 'node:assert/strict';
import test from 'node:test';
import {promotionBundle, priceForAtLeastPackages} from '../src/promotions.ts';

const price = (base: number, percent: number) => promotionBundle(base, {type:'PERCENT_OFF', percent}).checkoutPriceCents;

test('half-cent discount remainder rounds upward', () => {
  assert.equal(price(5, 90), 1);
  assert.equal(price(25, 34), 17);
  assert.equal(price(50, 43), 29);
  assert.equal(price(50, 57), 22);
});

test('per-package rounding is retained for multi-package checkout', () => {
  assert.deepEqual(priceForAtLeastPackages(5, 3, {type:'PERCENT_OFF', percent:90}), {checkoutPriceCents:3, packagesReceived:3});
});

test('zero, full and tiny discounts respect the safe-cent limit', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(price(max, 0), max);
  assert.equal(price(max, 100), 0);
  assert.equal(price(max, Number.MIN_VALUE), max);
  assert.equal(price(max, 1e-7), Number((BigInt(max) * 999999999n + 500000000n) / 1000000000n));
});

test('integer cents and two-decimal percentages agree with integer oracle', () => {
  let seed = 123456;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
  for (let i = 0; i < 2000; i++) {
    const base = i % 2 === 0 ? next() % 10000 : Number.MAX_SAFE_INTEGER - next();
    const basisPoints = next() % 10001;
    const expected = Number((BigInt(base) * BigInt(10000 - basisPoints) + 5000n) / 10000n);
    assert.equal(price(base, basisPoints / 100), expected, `${base} cents at ${basisPoints / 100}%`);
  }
});

test('invalid discount values remain errors', () => {
  for (const percent of [-1, 100.01, NaN, Infinity]) assert.throws(() => price(100, percent), RangeError);
});
