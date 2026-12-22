import { argumentsAt } from "./vbaStatements";
import { WorksheetArray } from "./vbaArray";
import { parseVbaDate } from "./vbaCalendar";
import { nothing } from "./vbaFind";

export const missing = Symbol("Missing VBA argument");

function literal(text: string, type: string) {
  if (!text) {
    if (type === "variant") return missing;
    if (/^(range|collection|object|(?:scripting\.)?dictionary)$/.test(type))
      return nothing;
    return type === "string" ? "" : type === "boolean" ? false : 0;
  }
  if (/^(range|collection|object|(?:scripting\.)?dictionary)$/.test(type)) {
    if (/^nothing$/i.test(text)) return nothing;
    throw Error("Use Nothing for an optional object");
  }
  if (/^"(?:[^"]|"")*"$/.test(text))
    return text.slice(1, -1).replaceAll('""', '"');
  if (/^#[0-9TtAaPpMm:. /-]+#$/.test(text))
    return parseVbaDate(text.slice(1, -1));
  if (/^(true|false)$/i.test(text)) return /^true$/i.test(text);
  if (
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) &&
    Number.isFinite(+text)
  )
    return +text;
  throw Error("Expected a literal default argument");
}

export type Parameter = {
  name: string;
  byRef: boolean;
  date: boolean;
  range: boolean;
  collection?: boolean;
  dictionary?: boolean;
  object?: boolean;
  optional: boolean;
  rest: boolean;
  fallback: any;
};

export function parameters(text: string): Parameter[] {
  if (!text.trim()) return [];
  const { args, rest } = argumentsAt("(" + text + ")");
  if (rest || args.length > 60) throw Error("Invalid VBA parameter list");
  let optional = false;
  return args.map((arg, index) => {
    const pack = arg.match(
      /^ParamArray\s+([a-z_]\w*)\s*\(\s*\)(?:\s+As\s+Variant)?$/i,
    );
    if (pack) {
      if (optional || index !== args.length - 1)
        throw Error("ParamArray must be last and cannot follow Optional");
      return {
        name: pack[1].toLowerCase(),
        byRef: false,
        range: false,
        date: false,
        optional: false,
        rest: true,
        fallback: null,
      };
    }
    const m = arg.match(
      /^(Optional\s+)?(?:(ByVal|ByRef)\s+)?([a-z_]\w*)(?:\s+As\s+(String|Double|Long|Integer|Variant|Date|Boolean|Range|Collection|Object|(?:Scripting\.)?Dictionary))?(?:\s*=\s*(.+))?$/i,
    );
    if (!m) throw Error("Expected a named parameter");
    if (!m[1] && (optional || m[5])) throw Error("Expected Optional parameter");
    optional = !!m[1];
    const type = m[4]?.toLowerCase() ?? "variant";
    return {
      name: m[3].toLowerCase(),
      byRef: m[2]?.toLowerCase() !== "byval",
      range: type === "range",
      collection: type === "collection",
      dictionary: type.endsWith("dictionary"),
      object: type === "object",
      date: type === "date",
      optional,
      rest: false,
      fallback: optional ? literal(m[5] ?? "", type) : null,
    };
  });
}

// Preserve the caller's variable names when reordering named ByRef arguments.
export function bindArguments(
  params: Parameter[],
  args: any[],
  names: string[],
  labels: string[],
  spend: () => void,
) {
  const ordered = Array(params.length),
    aliases = Array(params.length);
  const seen = new Set<number>();
  const pack = params.at(-1)?.rest;
  const fixed = params.length - (pack ? 1 : 0);
  let named = false;
  for (let i = 0; i < args.length; i++) {
    const label = labels[i];
    if (label) named = true;
    else if (named)
      throw Error("Use named arguments after the first named argument");
    if (pack && named) throw Error("Use positional arguments with ParamArray");
    if (pack && i >= fixed) break;
    const slot = label ? params.findIndex((p) => p.name === label) : i;
    if (slot < 0 || slot >= fixed || seen.has(slot))
      throw Error("Unknown, extra or repeated argument " + (label ?? i + 1));
    seen.add(slot);
    ordered[slot] = args[i];
    aliases[slot] = names[i];
  }
  for (const [i, p] of params.entries()) {
    if (p.rest) {
      const extra = args.slice(i);
      if (extra.some((v, j) => v === undefined || labels[i + j]))
        throw Error("Expected positional ParamArray values");
      ordered[i] = WorksheetArray.vector(extra, 0, spend);
    } else if (ordered[i] === undefined) {
      if (!p.optional) throw Error("Missing required argument " + p.name);
      ordered[i] = p.fallback;
    }
  }
  return { ordered, aliases };
}
