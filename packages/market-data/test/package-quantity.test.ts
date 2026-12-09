import assert from 'node:assert/strict';
import test from 'node:test';
import {requiredPackages, receivedQuantity, validateQuantity} from '../src/package-quantity.ts';

test('large discrete demand cannot round down by one item', () => {
  assert.equal(requiredPackages('count', 1e12 + 1, 1e12), 2);
  assert.throws(() => receivedQuantity('count', 1e12 + 1, 1e12, 1), /does not satisfy/);
  assert.equal(receivedQuantity('count', 1e12 + 1, 1e12, 2), 2e12);
});
test('discrete quantities require whole safe counts', () => {
  for (const amount of [0, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN]) {
    assert.throws(() => validateQuantity('count', amount));
  }
  assert.throws(() => receivedQuantity('count', 1, Number.MAX_SAFE_INTEGER, 2), /safe integer/);
});
test('physical quantities tolerate arithmetic rounding but not meaningful shortages', () => {
  assert.equal(requiredPackages('mass', 0.1 + 0.2, 0.3), 1);
  assert.equal(requiredPackages('mass', 100 + 1e-9, 100), 2);
  assert.throws(() => receivedQuantity('mass', 100 + 1e-9, 100, 1), /does not satisfy/);
  assert.equal(requiredPackages('volume', 0.5, 1), 1);
});
test('package limits and nonfinite received quantities fail closed', () => {
  assert.equal(requiredPackages('count', 10000, 1), 10000);
  assert.throws(() => requiredPackages('count', 10001, 1), /comparison limit/);
  assert.throws(() => requiredPackages('mass', Number.MAX_VALUE, Number.MIN_VALUE), /comparison limit/);
  assert.throws(() => receivedQuantity('mass', 1, Number.MAX_VALUE, 2), /finite/);
});
test('count division agrees with exact integer oracle on 1000 cases', () => {
  let seed = 12345;
  for (let i = 0; i < 1000; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const size = seed + 1;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const desired = size * (seed % 9000 + 1) + 1;
    const expected = Number((BigInt(desired) + BigInt(size) - 1n) / BigInt(size));
    assert.equal(requiredPackages('count', desired, size), expected);
  }
});
