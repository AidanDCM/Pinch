import assert from 'node:assert/strict';
import test from 'node:test';
import {safeMoneySum, cartTotals} from '../src/money.ts';

const max = Number.MAX_SAFE_INTEGER;
test('empty and ordinary cent totals', () => {
  assert.equal(safeMoneySum([]), 0);
  assert.deepEqual(cartTotals([100, 200], [5, 10]), {
    merchandiseCents: 300, visitCostCents: 15, totalCents: 315
  });
});
test('safe integer limit is inclusive', () => {
  assert.equal(safeMoneySum([max - 1, 1]), max);
  assert.equal(cartTotals([max - 1], [1])?.totalCents, max);
});
test('overflow in each part or combined total is unrepresentable', () => {
  assert.equal(safeMoneySum([max, 1]), null);
  assert.equal(cartTotals([max, 1], []), null);
  assert.equal(cartTotals([], [max, 1]), null);
  assert.equal(cartTotals([max], [1]), null);
});
test('invalid operands fail even following overflow', () => {
  for (const bad of [-1, 0.5, Infinity, NaN, max + 1]) {
    assert.throws(() => safeMoneySum([bad]), RangeError);
    assert.throws(() => safeMoneySum([max, 1, bad]), RangeError);
  }
});
test('integer sums agree with BigInt oracle', () => {
  let seed = 12345;
  for (let i = 0; i < 1000; i++) {
    const values = Array.from({length: 5}, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed * 1048576;
    });
    const sum = values.reduce((a, b) => a + BigInt(b), 0n);
    assert.equal(safeMoneySum(values), sum > BigInt(max) ? null : Number(sum));
  }
});
