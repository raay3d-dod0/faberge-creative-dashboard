// Date helpers. All dates are 'YYYY-MM-DD' strings in the ad accounts' reporting time zone.
export const DAY = 86400000;
export const toDate = (s) => new Date(`${s}T00:00:00Z`);
export const fmt = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => fmt(new Date(toDate(s).getTime() + n * DAY));
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY) + 1; // inclusive
export const weekday = (s) => (toDate(s).getUTCDay() + 6) % 7; // Monday = 0
export const mondayOf = (s) => addDays(s, -weekday(s));

/** Today's date in a given IANA time zone. */
export function todayIn(tz) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return parts; // en-CA gives YYYY-MM-DD
}

/** Split [start, end] into chunks of at most n days. */
export function chunks(start, end, n) {
  const out = [];
  let s = start;
  while (s <= end) {
    const e = addDays(s, n - 1) < end ? addDays(s, n - 1) : end;
    out.push([s, e]);
    s = addDays(e, 1);
  }
  return out;
}

/** Monday–Sunday weeks fully inside [start, end]. */
export function completeWeeks(start, end) {
  const weeks = [];
  let m = weekday(start) === 0 ? start : addDays(mondayOf(start), 7);
  while (addDays(m, 6) <= end) {
    weeks.push({ start: m, end: addDays(m, 6) });
    m = addDays(m, 7);
  }
  return weeks;
}
