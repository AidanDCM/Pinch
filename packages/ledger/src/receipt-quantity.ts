/** Receipt quantities are already converted to canonical count, grams or milliliters. */
export interface ReceiptQuantity {
  kind: 'count' | 'mass' | 'volume';
  amount: number;
}

export function validateReceiptQuantity(quantity: ReceiptQuantity): void {
  if (!['count', 'mass', 'volume'].includes(quantity.kind) || !Number.isFinite(quantity.amount) || quantity.amount <= 0) {
    throw new RangeError('Invalid receipt quantity');
  }
  if (quantity.kind === 'count' && !Number.isSafeInteger(quantity.amount)) {
    throw new RangeError('Discrete receipt quantity must be a positive safe integer count');
  }
}

export function receiptUnitRate(quantity: ReceiptQuantity, netPaidCents: number): number {
  validateReceiptQuantity(quantity);
  if (!Number.isSafeInteger(netPaidCents) || netPaidCents < 0) {
    throw new RangeError('Money must be nonnegative safe integer cents');
  }
  const rate = netPaidCents / quantity.amount;
  if (!Number.isFinite(rate)) throw new RangeError('Receipt unit price is not representable');
  return rate;
}

export function baselineQuantityMatches(actual: ReceiptQuantity, offeredAmount: number): boolean {
  validateReceiptQuantity(actual);
  if (!Number.isFinite(offeredAmount) || offeredAmount <= 0) return false;
  if (actual.kind === 'count') return Number.isSafeInteger(offeredAmount) && offeredAmount === actual.amount;
  // Relative tolerance only accommodates physical unit conversion rounding.
  return Math.abs(offeredAmount - actual.amount) / actual.amount <= 1e-9;
}
