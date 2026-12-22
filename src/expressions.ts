import { parseVbaDate } from "./vbaCalendar";
import { logical, vbaInteger } from "./vbaStatements";
// Compile the shared grammar to closures. Only each editor's resolver can
// access data. Deferred arguments allow row iterators and lazy IF branches.
// A one-date DAX table retains its column lineage as a filter but supplies
// the date serial when used as an arithmetic operand.
export const dateScalar = Symbol("DAX single date");
export const scalarDate = (value: any) =>
  value && typeof value === "object" && dateScalar in value
    ? value[dateScalar]
    : value;
type Resolve = (name: string, args: Eval[] | null) => any;
type Eval = ((resolve: Resolve) => any) & {
  label?: string;
  variable?: string;
  predicate?: string[];
  keep?: Eval;
  virtual?: boolean;
  modifier?: { name: string; args: Eval[] };
};
export function compileExpression(
  source: string,
  scalar?: (v: any) => any,
  procedure?: (name: string) => boolean,
): Eval {
  if (source.length > 2048) throw Error("Expression exceeds 2048 characters");
  let tokens: string[] =
    source.match(
      /"(?:[^"]|"")*"|#[0-9TtAaPpMm:. /-]+#|'(?:[^']|'')*'(?:\[[^\]]+\])?|(?:[a-z_]\w*)?\[[^\]]+\]|[a-z_]\w*(?:\.[a-z_]\w*)*(?=\s*\()|[a-z_]\w*|\d+(?:\.\d+)?|<>|<=|>=|&&|\|\||\S/gi,
    ) || [];
  // VBA member calls use the same argument grammar as ordinary functions.
  // Keep dotted DAX function names intact in the report parser.
  if (scalar)
    tokens = tokens.flatMap((t) =>
      /^[a-z_]\w*\./i.test(t) &&
      !/^(?:application|worksheetfunction)\./i.test(t)
        ? t.split(/(\.)/)
        : [t],
    );
  const unwrap = scalar || scalarDate;
  let i = 0;
  function term(depth: number): Eval {
    let result: Eval;
    if (scalar && tokens[i] === ".") result = (f) => f("@with", null);
    else result = atom(depth);
    let members = 0;
    while (scalar && tokens[i] === ".") {
      if (++members > 16) throw Error("Range expression too deep");
      i++;
      const name = tokens[i++];
      if (!/^[a-z_]\w*$/i.test(name || ""))
        throw Error("Expected a range property");
      const args: Eval[] = [result];
      const slots =
        name.toLowerCase() === "find"
          ? [
              "what",
              "after",
              "lookin",
              "lookat",
              "searchorder",
              "searchdirection",
              "matchcase",
              "matchbyte",
              "searchformat",
            ]
          : /^find(next|previous)$/i.test(name)
            ? ["after"]
            : null;
      let named = false;
      if (tokens[i] === "(") {
        i++;
        if (tokens[i] !== ")")
          while (true) {
            if (slots && tokens[i + 1] === ":" && tokens[i + 2] === "=") {
              named = true;
              const slot = slots.indexOf(tokens[i].toLowerCase()) + 1;
              if (!slot || args[slot])
                throw Error("Unknown or repeated search argument " + tokens[i]);
              i += 3;
              args[slot] = parse(0, depth + 1);
            } else {
              if (named)
                throw Error(
                  "Use named arguments after the first named argument",
                );
              args.push(
                [",", ")"].includes(tokens[i])
                  ? () => undefined
                  : parse(0, depth + 1),
              );
            }
            if (tokens[i] !== ",") break;
            i++;
          }
        if (tokens[i++] !== ")") throw Error("Expected ) after " + name);
      }
      result = (f) => f("." + name, args);
    }
    return result;
  }
  function atom(depth: number): Eval {
    if (depth > 32) throw Error("Too many nested expressions");
    const t = tokens[i++];
    if (!t) throw Error("Expected a value");
    // DAX variable bindings are expressions. The model resolver supplies the
    // lexical environment so deferred arguments keep it across row contexts.
    if (!scalar && t.toUpperCase() === "VAR") {
      const bindings: Eval[] = [];
      const used = new Set<string>();
      while (true) {
        const name = tokens[i++]?.toLowerCase();
        if (
          !/^(?:__)?[a-z][a-z0-9_]*$/.test(name || "") ||
          ["var", "return", "true", "false"].includes(name) ||
          tokens[i++] !== "="
        )
          throw Error("Expected VAR name = expression");
        if (used.has(name)) throw Error("Duplicate variable " + name);
        used.add(name);
        const value = parse(0, depth + 1);
        bindings.push(
          Object.assign((f: Resolve) => value(f), { variable: name }),
        );
        if (tokens[i]?.toUpperCase() !== "VAR") break;
        i++;
      }
      if (tokens[i++]?.toUpperCase() !== "RETURN")
        throw Error("Expected RETURN after VAR");
      bindings.push(parse(0, depth + 1));
      return (f) => f("@let", bindings);
    }
    if (scalar && t.toLowerCase() === "not") {
      const operand = parse(0.9, depth + 1);
      return (f) => {
        const v = unwrap(operand(f));
        return typeof v === "boolean" ? !v : ~vbaInteger(v);
      };
    }
    if (!scalar && t === "{") {
      const items: Eval[] = [];
      if (tokens[i] !== "}")
        while (true) {
          items.push(parse(0, depth + 1));
          if (tokens[i] !== ",") break;
          i++;
        }
      if (tokens[i++] !== "}") throw Error("Expected } after value list");
      return (f) => f("@list", items);
    }
    if (t === "-" || t === "+") {
      const a = scalar ? parse(4, depth + 1) : term(depth + 1);
      return (f) => (t === "-" ? -1 : 1) * unwrap(a(f));
    }
    if (t === "(") {
      const a = parse(0, depth + 1);
      if (!scalar && tokens[i] === ",") {
        const members = [a];
        while (tokens[i] === ",") {
          i++;
          members.push(parse(0, depth + 1));
        }
        if (tokens[i++] !== ")") throw Error("Expected ) after tuple");
        return (f) => f("@tuple", members);
      }
      if (tokens[i++] !== ")") throw Error("Expected )");
      return scalar ? (f) => a(f) : a;
    }
    if (t.startsWith('"') && t.length >= 2)
      return () => t.slice(1, -1).replaceAll('""', '"');
    if (scalar && t.startsWith("#") && t.length > 2) {
      const literal = parseVbaDate(t.slice(1, -1));
      return () => literal;
    }
    if (/^\d/.test(t)) return () => Number(t);
    if (tokens[i] !== "(")
      return Object.assign((f: Resolve) => f(t, null), {
        variable: t.toLowerCase(),
      });
    i++;
    const args: Eval[] = [];
    const userCall = scalar && procedure?.(t.toLowerCase());
    if (tokens[i] !== ")")
      while (true) {
        if (
          !scalar &&
          /^(?:OPENING|CLOSING)BALANCEYEAR$/i.test(t) &&
          args.length === 2 &&
          tokens[i] === ","
        )
          args.push(() => null);
        else if (
          !scalar &&
          tokens[i] === "," &&
          ((/^(XIRR|NPER)$/i.test(t) && args.length === 3) ||
            (/^(IPMT|PPMT)$/i.test(t) && args.length === 4))
        )
          args.push(() => undefined);
        else if (userCall && tokens[i + 1] === ":" && tokens[i + 2] === "=") {
          const label = tokens[i].toLowerCase();
          i += 3;
          const item = parse(0, depth + 1);
          item.label = label;
          args.push(item);
        } else if (userCall && [",", ")"].includes(tokens[i]))
          args.push(() => undefined);
        else if (
          !scalar &&
          t.toUpperCase() === "RANKX" &&
          args.length >= 2 &&
          [",", ")"].includes(tokens[i])
        )
          args.push(undefined);
        else if (
          scalar &&
          (/^(?:application|worksheetfunction)\./i.test(t) ||
            ["split", "filter", "instrrev", "replace"].includes(
              t.toLowerCase(),
            )) &&
          [",", ")"].includes(tokens[i])
        )
          args.push(() => undefined);
        else args.push(parse(0, depth + 1));
        if (tokens[i] !== ",") break;
        i++;
      }
    if (tokens[i++] !== ")") throw Error("Expected ) after " + t);
    const call: Eval = (f) => f(t, args);
    if (!scalar && t.toUpperCase() === "TREATAS") call.virtual = true;
    if (!scalar && t.toUpperCase() === "KEEPFILTERS" && args.length === 1)
      call.keep = args[0];
    // Direct CALCULATE modifiers change the incoming filter context.
    // Nested calls such as FILTER(ALL(Source), ...) still return tables.
    if (!scalar && /^(ALL|ALLEXCEPT|ALLSELECTED|REMOVEFILTERS)$/i.test(t))
      call.modifier = { name: t.toUpperCase(), args };
    return call;
  }
  const priority = new Map([
    ["=", 1],
    ["<>", 1],
    ["<", 1],
    [">", 1],
    ["<=", 1],
    [">=", 1],
    ["&", 2],
    ["+", 3],
    ["-", 3],
    ["*", 4],
    ["/", 4],
  ]);
  if (!scalar) {
    priority.set("in", 1);
    priority.set("&&", 0.5);
    priority.set("||", 0.25);
  } else {
    priority.set("like", 1);
    priority.set("is", 1);
    priority.set("^", 5);
    priority.set("\\", 3.75);
    priority.set("mod", 3.5);
    for (const [i, op] of ["imp", "eqv", "xor", "or", "and"].entries())
      priority.set(op, (i + 1) / 8);
  }
  const operator = () =>
    scalar || tokens[i]?.toLowerCase() === "in"
      ? tokens[i]?.toLowerCase()
      : tokens[i];
  function parse(min: number, depth: number): Eval {
    const start = i;
    let v = term(depth);
    while ((priority.get(operator()) || 0) > min) {
      const op = operator();
      i++;
      const left = v,
        right = parse(priority.get(op), depth);
      v = (f) => {
        if (scalar && op === "is") return f("@is", [left, right]);
        const a = unwrap(left(f));
        if (op === "&&" || op === "||") {
          const logical = (v) => {
            if (typeof v !== "boolean" && v != null)
              throw Error("Use logical conditions with " + op);
            return Boolean(v);
          };
          return op === "&&"
            ? logical(a) && logical(right(f))
            : logical(a) || logical(right(f));
        }
        const rawRight = right(f);
        if (op === "in") return f("@in", [() => a, () => rawRight]);
        const b = unwrap(rawRight);
        if (
          !scalar &&
          priority.get(op) === 1 &&
          typeof a === "string" &&
          typeof b === "string"
        )
          return f("@textcompare", [() => a, () => b, () => op]);
        if (scalar) {
          if (priority.get(op) === 1)
            return f("@compare", [() => a, () => b, () => op]);
          if (["and", "or", "xor", "eqv", "imp"].includes(op))
            return logical(op, a, b);
          if (op === "mod" || op === "\\") {
            const x = vbaInteger(a),
              y = vbaInteger(b);
            if (!y) throw Error("Division by zero");
            return op === "mod" ? x % y : Math.trunc(x / y);
          }
          if (op === "^") {
            const n = Number(a) ** Number(b);
            if (!Number.isFinite(n)) throw Error("Invalid power");
            return n;
          }
        }
        switch (op) {
          case "=":
            return a === b;
          case "<>":
            return a !== b;
          case "<":
            return a < b;
          case ">":
            return a > b;
          case "<=":
            return a <= b;
          case ">=":
            return a >= b;
          case "&":
            if (String(a).length + String(b).length > 32767)
              throw Error("Text is too long");
            return String(a) + String(b);
        }
        const result =
          op === "+"
            ? Number(a) + Number(b)
            : op === "-"
              ? a - b
              : op === "*"
                ? a * b
                : a / b;
        if (!Number.isFinite(result)) throw Error("Invalid arithmetic result");
        return result;
      };
      // Keep the source fields for CALCULATE. A comparison is deferred until
      // the report engine can evaluate it in each candidate row.
      if (!scalar && priority.get(op) <= 1)
        v.predicate = [
          ...new Set(
            tokens
              .slice(start, i)
              .filter(
                (t, n, part) =>
                  !(
                    part[n - 1] === "(" &&
                    /^(?:MAX|MIN|SUM|AVERAGE|COUNT|DISTINCTCOUNT)$/i.test(
                      part[n - 2],
                    )
                  ) && /^(?:'(?:[^']|'')*'|[a-z_]\w*)?\[[^\]]+\]$/i.test(t),
              ),
          ),
        ];
    }
    return v;
  }
  const result = parse(0, 0);
  if (i !== tokens.length) throw Error("Unexpected token " + tokens[i]);
  return result;
}
export function expression(
  source: string,
  scalar: (v: any) => any,
  resolve: (
    name: string,
    args: any[] | null,
    names?: string[],
    labels?: string[],
  ) => any,
  procedure?: (name: string) => boolean,
) {
  const call: Resolve = (name, args) =>
    resolve(
      name,
      args === null ? null : args.map((a) => a(call)),
      args?.map((a) => a.variable),
      args?.map((a) => a.label),
    );
  return compileExpression(source, scalar, procedure)(call);
}
