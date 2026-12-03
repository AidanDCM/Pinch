/** Parse explicit ISO calendar timestamps at millisecond precision; never normalize invalid dates. */
export function parseTimestamp(value: string, label = 'timestamp'): number {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/i.exec(value) : null;
  const fail = () => new TypeError(`${label} must be a valid timezone-aware ISO timestamp (millisecond precision)`);
  if (!match) throw fail();
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1]!
      || Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] ?? 0) > 59
      || Number(match[10] ?? 0) > 23 || Number(match[11] ?? 0) > 59) throw fail();
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw fail();
  return parsed;
}
