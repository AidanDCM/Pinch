/** Sum nonnegative integer cents without losing precision. Null means overflow. */
export function safeMoneySum(values: readonly number[]): number | null {
  let total = 0;
  let overflow = false;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RangeError('Expected nonnegative safe integer cents');
    }
    if (!overflow) {
      if (value > Number.MAX_SAFE_INTEGER - total) overflow = true;
      else total += value;
    }
  }
  return overflow ? null : total;
}

/** An out-of-range candidate must not abort the search for a cheaper cart. */
export function cartTotals(merchandise: readonly number[], visits: readonly number[]) {
  const merchandiseCents = safeMoneySum(merchandise);
  const visitCostCents = safeMoneySum(visits);
  if (merchandiseCents === null || visitCostCents === null) return null;
  const totalCents = safeMoneySum([merchandiseCents, visitCostCents]);
  return totalCents === null ? null : {merchandiseCents, visitCostCents, totalCents};
}
