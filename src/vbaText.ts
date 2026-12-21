import { WorksheetArray } from "./vbaArray";
import { vbaInteger } from "./vbaStatements";

export const compareConstants = new Map([
  ["vbusecompareoption", -1],
  ["vbbinarycompare", 0],
  ["vbtextcompare", 1],
]);
// Keep offsets in UTF-16 units. Expanding a character such as ß to SS would
// shift every subsequent search position and corrupt replacements.
function key(text: string, fold: boolean) {
  return fold
    ? text.replace(/[A-Z\u0080-\u{10FFFF}]/gu, (c) => {
        const lower = c.toLowerCase();
        return lower.length === c.length ? lower : c;
      })
    : text;
}
function stringify(v) {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "True" : "False";
  return String(v);
}
export function comparison(a, b, op: string, fold: boolean) {
  if (typeof a === "string" && typeof b === "string") {
    a = key(a, fold);
    b = key(b, fold);
  }
  switch (op) {
    case "=":
      return a === b;
    case "<>":
      return a !== b;
    case "<":
      return a < b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    case ">=":
      return a >= b;
    default:
      throw Error("Invalid comparison");
  }
}
const arity = new Map([
  ["split", [1, 4]],
  ["join", [1, 2]],
  ["filter", [2, 4]],
  ["strcomp", [2, 3]],
  ["instr", [2, 4]],
  ["instrrev", [2, 4]],
  ["replace", [3, 6]],
]);
export function textFunctions(
  fold: boolean,
  spend: () => void,
  scalar: (v: any) => any,
) {
  return (name: string, params: any[]) => {
    const limits = arity.get(name);
    if (!limits) return undefined;
    const [required, max] = limits;
    if (
      params.length < required ||
      params.length > max ||
      params.slice(0, required).some((v) => v === undefined)
    )
      throw Error("Invalid arguments for " + name);
    function arg(i: number, fallback: any = "") {
      if (params[i] === undefined) return fallback;
      return params[i] === null ? "" : scalar(params[i]);
    }
    function mode(i: number) {
      const option = vbaInteger(arg(i, -1));
      if (![-1, 0, 1].includes(option)) throw Error("Invalid comparison mode");
      return option === -1 ? fold : option === 1;
    }
    const text = (i: number, fallback = "") => stringify(arg(i, fallback));
    if (name === "join" || name === "filter") {
      const source = params[0];
      if (!(source instanceof WorksheetArray) || source.dimensions !== 1)
        throw Error("Expected a one-dimensional array");
      const joining = name === "join",
        delimiter = text(1, " "),
        include = joining || Boolean(arg(2, true)),
        ignoreCase = !joining && mode(3);
      const needle = key(delimiter, ignoreCase),
        out: string[] = [];
      let length = 0;
      for (const item of source.items()) {
        spend();
        const value = stringify(item);
        if (joining) {
          length += value.length + (out.length ? delimiter.length : 0);
          if (length > 32767) throw Error("Joined text is too long");
          out.push(value);
        } else if (key(value, ignoreCase).includes(needle) === include)
          out.push(value);
      }
      return joining
        ? out.join(delimiter)
        : WorksheetArray.vector(out, 0, spend);
    }
    if (name === "strcomp") {
      const ignoreCase = mode(2),
        a = key(text(0), ignoreCase),
        b = key(text(1), ignoreCase);
      return a === b ? 0 : a < b ? -1 : 1;
    }
    if (name === "instr" || name === "instrrev") {
      const reverse = name === "instrrev",
        offset = !reverse && params.length >= 3 ? 1 : 0;
      if (offset && params[2] === undefined) throw Error("Missing search text");
      const ignoreCase = mode(3),
        source = key(text(offset), ignoreCase),
        needle = key(text(offset + 1), ignoreCase);
      let start = reverse
        ? vbaInteger(arg(2, -1))
        : offset
          ? vbaInteger(arg(0))
          : 1;
      if (reverse && start === -1) start = source.length;
      else if (start < 1) throw Error("Invalid search start");
      if (!source.length || start > source.length) return 0;
      if (!needle) return start;
      return (
        (reverse
          ? source.slice(0, start).lastIndexOf(needle)
          : source.indexOf(needle, start - 1)) + 1
      );
    }
    const splitting = name === "split",
      ignoreCase = mode(splitting ? 3 : 5);
    const start = splitting ? 1 : vbaInteger(arg(3, 1)),
      count = vbaInteger(arg(splitting ? 2 : 4, -1));
    if (start < 1 || count < -1)
      throw Error("Invalid replacement arguments or split limit");
    const original = text(0).slice(start - 1),
      source = key(original, ignoreCase),
      needle = key(text(1, " "), ignoreCase);
    if (splitting && (!original.length || count === 0))
      return WorksheetArray.vector([], 0, spend);
    const replacement = splitting ? "" : text(2),
      parts: string[] = [];
    let from = 0,
      length = original.length;
    const limit = count < 0 ? Infinity : splitting ? count - 1 : count;
    for (let i = 0; needle.length && i < limit; i++) {
      const pos = source.indexOf(needle, from);
      if (pos < 0) break;
      spend();
      parts.push(original.slice(from, pos));
      if (!splitting) {
        length += replacement.length - needle.length;
        if (length > 32767) throw Error("Replacement too long");
        parts.push(replacement);
      }
      from = pos + needle.length;
    }
    parts.push(original.slice(from));
    return splitting ? WorksheetArray.vector(parts, 0, spend) : parts.join("");
  };
}

// Match VBA wildcards without constructing a regular expression from the
// workbook. Retry only the most recent star and charge the macro budget.
export function like(input, pattern, fold: boolean, spend: () => void) {
  const source = key(stringify(input), fold);
  const mask = key(stringify(pattern), fold);
  const tests: (((c: string) => boolean) | null)[] = [];
  for (let i = 0; i < mask.length; i++) {
    spend();
    const c = mask[i];
    if (c === "*") tests.push(null);
    else if (c === "?") tests.push(() => true);
    else if (c === "#") tests.push((x) => x >= "0" && x <= "9");
    else if (c !== "[") tests.push((x) => x === c);
    else {
      const end = mask.indexOf("]", i + 1);
      if (end < 0) throw Error("Invalid Like pattern");
      const negate = mask[i + 1] === "!" && end > i + 2;
      if (negate) i++;
      const ranges: [string, string][] = [];
      while (++i < end) {
        spend();
        const lo = mask[i];
        let hi = lo;
        if (i + 2 < end && mask[i + 1] === "-") {
          i += 2;
          hi = mask[i];
          if (hi < lo) throw Error("Invalid Like range");
        }
        ranges.push([lo, hi]);
      }
      if (ranges.length)
        tests.push(
          (x) =>
            ranges.some(([a, b]) => {
              spend();
              return a <= x && x <= b;
            }) !== negate,
        );
    }
  }
  let at = 0,
    token = 0,
    star = -1,
    retry = 0;
  while (at < source.length) {
    spend();
    if (tests[token] === null) {
      star = token++;
      retry = at;
    } else if (tests[token]?.(source[at])) {
      token++;
      at++;
    } else if (star >= 0) {
      token = star + 1;
      at = ++retry;
    } else return false;
  }
  while (tests[token] === null) token++;
  return token === tests.length;
}
