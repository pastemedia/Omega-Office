import { dayNumber } from "./daxCalendar";

export const periodNames = new Set([
  "DATESMTD",
  "DATESQTD",
  "DATESYTD",
  "TOTALMTD",
  "TOTALQTD",
  "TOTALYTD",
  "DATESBETWEEN",
  "DATESINPERIOD",
  "DATEADD",
  "SAMEPERIODLASTYEAR",
  "PARALLELPERIOD",
  ...["DAY", "MONTH", "QUARTER", "YEAR"].flatMap((unit) => [
    "PREVIOUS" + unit,
    "NEXT" + unit,
  ]),
]);
const epoch = Date.UTC(1899, 11, 30),
  ms = 86400000;
const date = (n: number) => new Date(epoch + n * ms);
const day = (y: number, m: number, d: number) =>
  (Date.UTC(y, m, d) - epoch) / ms;
const month = (n: number) => {
  const d = date(n);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};
const monthDay = (m: number, d: number) => day(Math.floor(m / 12), m % 12, d);
function shift(n: number, months: number) {
  const m = month(n) + months;
  return Math.min(monthDay(m, date(n).getUTCDate()), monthDay(m + 1, 0));
}
function width(unit: string) {
  switch (unit) {
    case "MONTH":
      return 1;
    case "QUARTER":
      return 3;
    case "YEAR":
      return 12;
    case "DAY":
      return 0;
    default:
      throw Error("Use DAY, MONTH, QUARTER or YEAR");
  }
}
function fiscalStart(last: number, end: unknown) {
  const match =
    typeof end === "string" && end.trim().match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!match) throw Error("Use a fiscal year end such as 6/30");
  const m = Number(match[1]) - 1,
    d = Number(match[2]),
    year = date(last).getUTCFullYear();
  if (m < 0 || m > 11 || d < 1 || d > date(day(2001, m + 1, 0)).getUTCDate())
    throw Error("Invalid fiscal year end");
  return day(year - Number(last <= day(year, m, d)), m, d) + 1;
}

// Work on the distinct visible dates, but apply the selected dates back to
// every matching source record. A sales day may have many transactions.
export function periodBounds(name: string, visible: Set<number>, args: any[]) {
  const argc =
    name === "DATESBETWEEN"
      ? 2
      : name === "DATESINPERIOD"
        ? 3
        : ["DATEADD", "PARALLELPERIOD"].includes(name)
          ? 2
          : 0;
  if (args.length !== argc && !(name === "DATESYTD" && args.length === 1))
    throw Error("Check arguments for " + name);
  let low = -Infinity,
    high = Infinity;
  if (name === "DATESBETWEEN") {
    if (args[0] != null) low = dayNumber(args[0]);
    if (args[1] != null) high = dayNumber(args[1]);
  } else if (name === "DATESINPERIOD") {
    const [anchor, n, unit] = args;
    if (!Number.isSafeInteger(n) || Math.abs(n) > 4000000)
      throw Error("Invalid period count");
    if (anchor == null || n === 0) return { low: 1, high: 0 };
    const from = dayNumber(anchor),
      size = width(String(unit).toUpperCase());
    const to = size ? shift(from, n * size) : from + n;
    if (!Number.isFinite(to)) throw Error("Period outside supported dates");
    low = n < 0 ? to + 1 : from;
    high = n < 0 ? from : to - 1;
  } else {
    if (!visible.size) return { low: 1, high: 0 };
    const first = Math.min(...visible),
      last = Math.max(...visible);
    if (name.startsWith("DATES")) {
      const size = name === "DATESMTD" ? 1 : name === "DATESQTD" ? 3 : 12;
      low = args.length
        ? fiscalStart(last, args[0])
        : monthDay(Math.floor(month(last) / size) * size, 1);
      high = last;
    } else if (name.startsWith("PREVIOUS") || name.startsWith("NEXT")) {
      const prev = name.startsWith("PREVIOUS"),
        size = width(name.slice(prev ? 8 : 4));
      const anchor = prev ? first : last,
        sign = prev ? -1 : 1;
      if (!size) low = high = anchor + sign;
      else {
        const start = (Math.floor(month(anchor) / size) + sign) * size;
        low = monthDay(start, 1);
        high = monthDay(start + size, 0);
      }
    } else {
      const [n, unit] = name === "SAMEPERIODLASTYEAR" ? [-1, "YEAR"] : args;
      if (!Number.isSafeInteger(n) || Math.abs(n) > 4000000)
        throw Error("Invalid period count");
      const size = width(String(unit).toUpperCase());
      if (name === "PARALLELPERIOD") {
        if (!size)
          throw Error("PARALLELPERIOD requires MONTH, QUARTER or YEAR");
        low = monthDay((Math.floor(month(first) / size) + n) * size, 1);
        high = monthDay((Math.floor(month(last) / size) + n + 1) * size, 0);
      } else {
        if (last - first + 1 !== visible.size)
          throw Error(name + " requires contiguous dates");
        low = size ? shift(first, n * size) : first + n;
        high = size ? shift(last, n * size) : last + n;
        // Classic date-column semantics extend the last two days of a month
        // through the end of a longer destination month.
        if (size && last > first && last === monthDay(month(last) + 1, 0))
          high = monthDay(month(last) + n * size + 1, 0);
      }
      if (!Number.isFinite(low) || !Number.isFinite(high))
        throw Error("Period outside supported dates");
    }
  }
  return { low, high };
}

// A daily report can request hundreds of windows over the same data.
// Index each source column once per report. Duplicate days remain distinct
// records, with the original order retained within a day.
export function dateIndex(spend: (cost: number) => void) {
  const cache = new WeakMap<
    any[][],
    Map<number, { n: number; row: any[] }[]>
  >();
  return (
    source: any[][],
    col: number,
    bounds: { low: number; high: number },
  ) => {
    if (bounds.high < bounds.low) return [];
    let cols = cache.get(source);
    if (!cols) {
      cols = new Map();
      cache.set(source, cols);
    }
    let index = cols.get(col);
    if (!index) {
      spend(source.length);
      index = source
        .filter((r) => r[col] != null && r[col] !== "")
        .map((row) => ({ row, n: dayNumber(row[col]) }))
        .sort((a, b) => a.n - b.n);
      cols.set(col, index);
    }
    const lowerBound = (n: number) => {
      let lo = 0,
        hi = index.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (index[mid].n < n) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    const a = lowerBound(bounds.low),
      b = lowerBound(bounds.high + 1);
    spend(b - a);
    return index.slice(a, b).map((entry) => entry.row);
  };
}
