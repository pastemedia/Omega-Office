import { valueText } from "./numericText";

// DAX uses the OLE date origin. Keep all calendar math independent of DST.
const dayMs = 86400000,
  origin = Date.UTC(1899, 11, 30);
function integer(v) {
  if (!Number.isFinite(v)) throw Error("Expected a numeric calendar argument");
  return Math.trunc(v);
}
function asSerial(ms: number) {
  const n = (ms - origin) / dayMs;
  if (!Number.isFinite(n) || n < 61 || n >= 2958466)
    throw Error("Use a date from March 1900 through December 9999");
  return n;
}
function stamp(value, timeOnly = false) {
  if (typeof value === "string") {
    const t = value.trim();
    if (!/^(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}:)/.test(t))
      throw Error("Use ISO dates or clock times");
    value = valueText(t);
  }
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value >= 2958466 ||
    (value < 61 && !(timeOnly && value < 1))
  )
    throw Error("Invalid calendar date or time");
  return new Date(origin + Math.round(value * dayMs));
}
const serial = (d: Date) => Math.floor((d.getTime() - origin) / dayMs);
const monthId = (d: Date) => 12 * d.getUTCFullYear() + d.getUTCMonth();
function boundary(d: Date, unit: string) {
  switch (unit.toUpperCase()) {
    case "YEAR":
      return d.getUTCFullYear();
    case "QUARTER":
      return Math.floor(monthId(d) / 3);
    case "MONTH":
      return monthId(d);
    case "WEEK":
      return Math.floor((serial(d) - 1) / 7);
    case "DAY":
      return serial(d);
    case "HOUR":
      return Math.floor(d.getTime() / 3600000);
    case "MINUTE":
      return Math.floor(d.getTime() / 60000);
    case "SECOND":
      return Math.floor(d.getTime() / 1000);
    default:
      throw Error("Unknown DATEDIFF interval");
  }
}
function workdays(args, spend) {
  const [start, end, code = 1, holidays] = args;
  if (start == null && end == null) return null;
  const a = start == null ? 1 : serial(stamp(start)),
    b = end == null ? 1 : serial(stamp(end));
  const first = Math.min(a, b),
    last = Math.max(a, b),
    count = last - first + 1;
  if (
    !Number.isInteger(code) ||
    !((code >= 1 && code <= 7) || (code >= 11 && code <= 17))
  )
    throw Error("NETWORKDAYS weekend must be 1–7 or 11–17");
  // Serial 1 is Sunday. Code 1 skips Sat/Sun, 2 skips Sun/Mon.
  const off = code < 10 ? 2 : 1,
    weekend = code < 10 ? (code + 5) % 7 : code - 11;
  const working = (n: number) => (n - 1 - weekend + 7) % 7 >= off;
  let total = Math.floor(count / 7) * (7 - off);
  for (let i = 0; i < count % 7; i++) if (working(first + i)) total++;
  if (holidays != null) {
    const col = holidays.projection;
    if (!Number.isInteger(col) || !Array.isArray(holidays.rows))
      throw Error("Use VALUES on one holiday column");
    spend(holidays.rows.length);
    const seen = new Set();
    for (const row of holidays.rows) {
      if (row[col] == null) continue;
      const n = serial(stamp(row[col]));
      if (n >= first && n <= last && working(n) && !seen.has(n)) {
        seen.add(n);
        total--;
      }
    }
  }
  return a > b ? -total : total;
}
export const calendarNames = new Set([
  "DATE",
  "DATEVALUE",
  "TIME",
  "TIMEVALUE",
  "YEAR",
  "MONTH",
  "QUARTER",
  "DAY",
  "HOUR",
  "MINUTE",
  "SECOND",
  "EDATE",
  "EOMONTH",
  "DATEDIFF",
  "WEEKDAY",
  "WEEKNUM",
  "NETWORKDAYS",
]);
export function calendar(
  name: string,
  args: any[],
  spend: (n: number) => void,
) {
  const [x, y, z] = args;
  if (name === "DATE" && args.length === 3) {
    let year = integer(x);
    const month = integer(y),
      day = integer(z);
    if (year < 0 || year > 9999 || month < 1 || day < 1)
      throw Error("Invalid DATE arguments");
    if (year < 100) year += year < 50 ? 2000 : 1900;
    return asSerial(Date.UTC(year, month - 1, day));
  }
  if (name === "TIME" && args.length === 3) {
    const [h, m, s] = args.map(integer);
    if ([h, m, s].some((n) => n < 0 || n > 32767))
      throw Error("Invalid TIME arguments");
    return ((h * 3600 + m * 60 + s) % 86400) / 86400;
  }
  if (name === "NETWORKDAYS" && args.length >= 2 && args.length <= 4)
    return workdays(args, spend);
  if (x == null) return null;
  if (name === "DATEDIFF" && args.length === 3) {
    if (y == null) return null;
    return (
      boundary(stamp(y, true), String(z)) - boundary(stamp(x, true), String(z))
    );
  }
  const d = stamp(x, ["TIMEVALUE", "HOUR", "MINUTE", "SECOND"].includes(name));
  if (args.length === 1) {
    switch (name) {
      case "DATEVALUE":
        return serial(d);
      case "TIMEVALUE":
        return ((d.getTime() - origin) % dayMs) / dayMs;
      case "YEAR":
        return d.getUTCFullYear();
      case "MONTH":
        return d.getUTCMonth() + 1;
      case "QUARTER":
        return Math.floor(d.getUTCMonth() / 3) + 1;
      case "DAY":
        return d.getUTCDate();
      case "HOUR":
        return d.getUTCHours();
      case "MINUTE":
        return d.getUTCMinutes();
      case "SECOND":
        return d.getUTCSeconds();
    }
  }
  if ((name === "EDATE" || name === "EOMONTH") && args.length === 2) {
    const month =
      d.getUTCMonth() +
      (name === "EDATE" ? integer(y) : Math.sign(y) * Math.round(Math.abs(y)));
    const last = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0));
    if (name === "EDATE")
      last.setUTCDate(Math.min(last.getUTCDate(), d.getUTCDate()));
    return asSerial(last.getTime());
  }
  if (args.length === 1 || args.length === 2) {
    const code = y ?? 1;
    if (name === "WEEKDAY") {
      if (code === 1) return d.getUTCDay() + 1;
      if (code === 2 || code === 3)
        return ((d.getUTCDay() + 6) % 7) + (code === 2 ? 1 : 0);
      throw Error("WEEKDAY return type must be 1, 2 or 3");
    }
    if (name === "WEEKNUM") {
      if (code === 21) {
        // ISO weeks belong to the year containing their Thursday.
        d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
        return (
          1 +
          Math.floor(
            (serial(d) - serial(new Date(Date.UTC(d.getUTCFullYear(), 0, 1)))) /
              7,
          )
        );
      }
      const start =
        code === 1
          ? 0
          : code === 2
            ? 1
            : code >= 11 && code <= 17 && Number.isInteger(code)
              ? (code - 10) % 7
              : -1;
      if (start < 0) throw Error("Unsupported WEEKNUM return type");
      const jan = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      return (
        1 +
        Math.floor(
          (serial(d) - serial(jan) + ((jan.getUTCDay() - start + 7) % 7)) / 7,
        )
      );
    }
  }
  throw Error("Check arguments for " + name);
}

export function dayNumber(value: unknown) {
  const d = stamp(value),
    n = serial(d);
  if (
    d.getUTCHours() ||
    d.getUTCMinutes() ||
    d.getUTCSeconds() ||
    d.getUTCMilliseconds()
  )
    throw Error("Use a date column without time components");
  return n;
}
