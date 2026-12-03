import assert from 'node:assert/strict';
import test from 'node:test';
import {parseTimestamp} from '../src/timestamp.ts';

test('explicit offsets compare as the same instant', () => {
  assert.equal(parseTimestamp('2026-12-01T12:00:00Z'), parseTimestamp('2026-12-01T07:00:00-05:00'));
  assert.equal(parseTimestamp('2026-12-01T12:00Z'), parseTimestamp('2026-12-01T12:00:00.000Z'));
  assert.equal(parseTimestamp('2026-12-01T12:00:00.1Z') - parseTimestamp('2026-12-01T12:00:00Z'), 100);
});
for (const value of ['2024-02-29T23:59:59.999Z', '2000-02-29T00:00:00Z', '2026-12-01T00:00:00+05:30']) {
  test(`accept valid timestamp ${value}`, () => assert.equal(parseTimestamp(value), Date.parse(value)));
}
for (const value of ['2026-02-29T00:00:00Z', '1900-02-29T00:00:00Z', '2026-04-31T12:00:00Z',
  '2026-00-01T00:00:00Z', '2026-01-00T00:00:00Z', '2026-13-01T00:00:00Z',
  '2026-12-01T24:00:00Z', '2026-12-01T12:60:00Z', '2026-12-01T12:00:60Z',
  '2026-12-01T12:00:00+24:00', '2026-12-01T12:00:00+05:60', '2026-12-01T12:00:00',
  '2026-12-01', 'December 1, 2026 12:00:00Z', '2026-12-01T12:00:00.0001Z', '',
  '2026-12-01T12:00:00Z\n']) {
  test(`reject invalid timestamp ${JSON.stringify(value)}`, () => assert.throws(() => parseTimestamp(value, 'observedAt'), /observedAt.*timezone-aware/));
}
test('non-string input is rejected at runtime', () => {
  for (const value of [null, undefined, 0, {}]) assert.throws(() => parseTimestamp(value as string), TypeError);
});
