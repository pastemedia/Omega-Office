import { valueText } from "./numericText";
import { vbaInteger } from "./vbaStatements";

// UTC methods operate on wall-clock components, without daylight-saving shifts.
const origin = Date.UTC(1899, 11, 30),
  day = 86400000;
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const dateConstants = new Map([
  ...days.map((d, i): [string, number] => ["vb" + d.toLowerCase(), i + 1]),
  ["vbfirstjan1", 1] as [string, number],
  ["vbfirstfourdays", 2] as [string, number],
  ["vbfirstfullweek", 3] as [string, number],
]);
export const dateFunctions = new Set(
  "date time now dateserial timeserial cdate datevalue timevalue isdate year month day hour minute second weekday weekdayname monthname dateadd datediff datepart".split(
    " ",
  ),
);
function checked(serial: number) {
  if (!Number.isFinite(serial) || serial < 0 || serial >= 2958466)
    throw Error("Invalid VBA date or time");
  return serial;
}
export function parseVbaDate(raw: any) {
  if (typeof raw === "number") return checked(raw);
  if (typeof raw !== "string") throw Error("Expected a VBA date");
  const t = raw.trim();
  if (!/^(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}:)/.test(t))
    throw Error("Invalid VBA date or time");
  const v = valueText(t);
  if (v === undefined || Math.floor(v) === 60)
    throw Error("Invalid VBA date or time");
  // The OLE calendar has no fictitious February 29, 1900.
  return v >= 1 && v < 60 ? v + 1 : v;
}
function stamp(v: any) {
  return new Date(origin + Math.round(parseVbaDate(v) * day));
}
function serial(d: Date) {
  return checked((d.getTime() - origin) / day);
}
function int16(value) {
  const n = vbaInteger(value);
  if (n < -32768 || n > 32767) throw Error("Calendar argument out of range");
  return n;
}
function firstDay(v = 1) {
  const n = vbaInteger(v);
  if (n < 1 || n > 7) throw Error("Invalid first day of week");
  return n - 1;
}
const weekday = (d: Date, first: number) =>
  ((d.getUTCDay() + 7 - first) % 7) + 1;
function weekStart(year: number, first: number, rule = 1) {
  const anchor = [0, 1, 4, 7][rule];
  if (!anchor) throw Error("Invalid first week of year");
  const d = new Date(Date.UTC(year, 0, anchor));
  return d.getTime() - (weekday(d, first) - 1) * day;
}
function part(unit: string, d: Date, first: number, rule: number) {
  const m = d.getUTCMonth(),
    y = d.getUTCFullYear();
  switch (unit) {
    case "yyyy":
      return y;
    case "q":
      return Math.floor(m / 3) + 1;
    case "m":
      return m + 1;
    case "y":
      return Math.floor((d.getTime() - Date.UTC(y, 0, 1)) / day) + 1;
    case "d":
      return d.getUTCDate();
    case "w":
      return weekday(d, first);
    case "ww": {
      let start = weekStart(y, first, rule);
      if (d.getTime() < start) start = weekStart(y - 1, first, rule);
      else if (rule === 2 && d.getTime() >= weekStart(y + 1, first, rule))
        return 1;
      return Math.floor((d.getTime() - start) / (7 * day)) + 1;
    }
    case "h":
      return d.getUTCHours();
    case "n":
      return d.getUTCMinutes();
    case "s":
      return d.getUTCSeconds();
    default:
      throw Error("Invalid VBA date interval");
  }
}
function boundary(unit: string, d: Date, first: number) {
  const n = d.getTime();
  switch (unit) {
    case "yyyy":
      return d.getUTCFullYear();
    case "q":
      return d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3);
    case "m":
      return d.getUTCFullYear() * 12 + d.getUTCMonth();
    case "y":
    case "d":
      return Math.floor(n / day);
    case "ww":
      return Math.floor(((n - origin) / day - 1 - first) / 7);
    case "h":
      return Math.floor(n / 3600000);
    case "n":
      return Math.floor(n / 60000);
    case "s":
      return Math.floor(n / 1000);
    default:
      throw Error("Invalid VBA date interval");
  }
}
function add(unit: string, n: number, d: Date) {
  if (["yyyy", "q", "m"].includes(unit)) {
    const target =
      d.getUTCMonth() + n * (unit === "yyyy" ? 12 : unit === "q" ? 3 : 1);
    const last = new Date(Date.UTC(d.getUTCFullYear(), target + 1, 0));
    d.setUTCMonth(target, Math.min(d.getUTCDate(), last.getUTCDate()));
    return serial(d);
  }
  const scale = new Map([
    ["ww", 7 * day],
    ["d", day],
    ["w", day],
    ["y", day],
    ["h", 3600000],
    ["n", 60000],
    ["s", 1000],
  ]).get(unit);
  if (!scale) throw Error("Invalid VBA date interval");
  return checked((d.getTime() - origin + n * scale) / day);
}
export function vbaCalendar(id: string, args: any[], clock: Date) {
  const [a, b, c, d, e] = args,
    n = args.length;
  if (!n && ["date", "time", "now"].includes(id)) {
    const date =
      (Date.UTC(clock.getFullYear(), clock.getMonth(), clock.getDate()) -
        origin) /
      day;
    const time =
      (clock.getHours() * 3600 + clock.getMinutes() * 60 + clock.getSeconds()) /
      86400;
    return id === "time" ? time : id === "date" ? date : date + time;
  }
  if (id === "dateserial" && n === 3) {
    let year = int16(a);
    if (year < 0 || year > 9999) throw Error("Invalid VBA year");
    if (year < 100) year += year < 30 ? 2000 : 1900;
    return checked((Date.UTC(year, int16(b) - 1, int16(c)) - origin) / day);
  }
  if (id === "timeserial" && n === 3)
    return (int16(a) * 3600 + int16(b) * 60 + int16(c)) / 86400;
  if (id === "isdate" && n === 1) {
    try {
      parseVbaDate(a);
      return true;
    } catch {
      return false;
    }
  }
  if (id === "weekday" && (n === 1 || n === 2))
    return weekday(stamp(a), firstDay(b));
  if (
    (id === "monthname" || id === "weekdayname") &&
    n >= 1 &&
    n <= (id === "monthname" ? 2 : 3)
  ) {
    const k = vbaInteger(a) - 1;
    if (k < 0 || k >= (id === "monthname" ? 12 : 7))
      throw Error("Invalid calendar name index");
    const text = id === "monthname" ? months[k] : days[(k + firstDay(c)) % 7];
    return b ? text.slice(0, 3) : text;
  }
  if (n === 1) {
    if (id === "cdate") return parseVbaDate(a);
    if (id === "datevalue") return Math.floor(parseVbaDate(a));
    if (id === "timevalue") return ((stamp(a).getTime() - origin) % day) / day;
    const unit = new Map([
      ["year", "yyyy"],
      ["month", "m"],
      ["day", "d"],
      ["hour", "h"],
      ["minute", "n"],
      ["second", "s"],
    ]).get(id);
    if (unit) return part(unit, stamp(a), 0, 1);
  }
  const interval = String(a).toLowerCase();
  if (id === "dateadd" && n === 3)
    return add(interval, vbaInteger(b), stamp(c));
  if (id === "datepart" && n >= 2 && n <= 4)
    return part(interval, stamp(b), firstDay(c), vbaInteger(d ?? 1));
  if (id === "datediff" && n >= 3 && n <= 5) {
    const first = firstDay(d),
      start = stamp(b),
      end = stamp(c);
    if (e !== undefined && ![1, 2, 3].includes(vbaInteger(e)))
      throw Error("Invalid first week of year");
    const diff =
      interval === "w"
        ? Math.trunc(
            (boundary("d", end, first) - boundary("d", start, first)) / 7,
          )
        : boundary(interval, end, first) - boundary(interval, start, first);
    return vbaInteger(diff);
  }
  throw Error("Check VBA arguments for " + id);
}
