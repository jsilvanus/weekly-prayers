// Local-calendar date helpers. Dates travel as "YYYY-MM-DD" strings.
//
// Never use `date.toISOString().split('T')[0]` for "today": it is the UTC date, which in Finland is
// the previous day between 00:00 and 02:00 (03:00 in summer). And never add `days * 24h` to a
// timestamp: across a daylight-saving change that lands on the wrong calendar day.

/** "YYYY-MM-DD" of a Date in the browser's local time zone. */
export function toLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse "YYYY-MM-DD" as local midnight (new Date('YYYY-MM-DD') would be UTC midnight). */
export function parseLocalDate(str) {
  const [y, m, d] = String(str).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** A new Date `days` calendar days after `date`, at the same local time of day. */
export function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** Today's local date as "YYYY-MM-DD". */
export function todayStr() {
  return toLocalDateStr(new Date());
}

/** Local range starting today and covering `days` days: { startDate, endDate } (inclusive). */
export function rangeFromToday(days) {
  const now = new Date();
  return { startDate: toLocalDateStr(now), endDate: toLocalDateStr(addDays(now, days - 1)) };
}

/** Number of calendar days in the inclusive range of two "YYYY-MM-DD" strings. */
export function inclusiveDayCount(startStr, endStr) {
  const s = parseLocalDate(startStr);
  const e = parseLocalDate(endStr);
  // Both are local midnights; Math.round absorbs the 23h/25h days around daylight-saving changes.
  return Math.round((e - s) / 86400000) + 1;
}
