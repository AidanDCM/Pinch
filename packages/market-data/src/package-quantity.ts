/** Fixed-package quantity arithmetic over canonical units. */
export type QuantityKind = 'count' | 'mass' | 'volume';

export function validateQuantity(kind: QuantityKind, amount: number): void {
  if (!['count', 'mass', 'volume'].includes(kind) || !Number.isFinite(amount) || amount <= 0) {
    throw new RangeError('Quantity must be positive and finite');
  }
  if (kind === 'count' && !Number.isSafeInteger(amount)) {
    throw new RangeError('Discrete quantity must be a positive safe integer count');
  }
}

function covers(kind: QuantityKind, amount: number, desired: number): boolean {
  if (amount >= desired) return true;
  // Only tolerate a few floating-point rounding units for physical measures.
  return kind !== 'count' && (desired - amount) / desired <= 4 * Number.EPSILON;
}

export function requiredPackages(kind: QuantityKind, desired: number, size: number): number {
  validateQuantity(kind, desired);
  validateQuantity(kind, size);
  let count: number;
  if (kind === 'count') {
    const d = BigInt(desired), s = BigInt(size);
    count = Number((d + s - 1n) / s);
  } else {
    const ratio = desired / size;
    const lower = Math.max(1, Math.floor(ratio));
    count = covers(kind, lower * size, desired) ? lower : Math.ceil(ratio);
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > 10000) {
    throw new RangeError('Requested package count exceeds comparison limit');
  }
  return count;
}

export function receivedQuantity(kind: QuantityKind, desired: number, size: number, packages: number): number {
  validateQuantity(kind, desired);
  validateQuantity(kind, size);
  if (!Number.isSafeInteger(packages) || packages < 1) throw new RangeError('Invalid package count');
  const amount = size * packages;
  validateQuantity(kind, amount);
  if (!covers(kind, amount, desired)) throw new RangeError('Purchase does not satisfy desired quantity');
  return amount;
}
