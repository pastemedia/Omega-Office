// Compile the shared grammar to closures. Only each editor's resolver can
// access data. Deferred arguments allow row iterators and lazy IF branches.
type Resolve = (name: string, args: Eval[] | null) => any;
type Eval = ((resolve: Resolve) => any) & { variable?: string };
export function compileExpression(source: string): Eval {
  if (source.length > 2048) throw Error("Expression exceeds 2048 characters");
  const tokens =
    source.match(
      /"(?:[^"]|"")*"|'(?:[^']|'')*'(?:\[[^\]]+\])?|(?:[a-z_]\w*)?\[[^\]]+\]|[a-z_]\w*(?:\.[a-z_]\w*)*(?=\s*\()|[a-z_]\w*|\d+(?:\.\d+)?|<>|<=|>=|\S/gi,
    ) || [];
  let i = 0;
  function term(depth: number): Eval {
    if (depth > 32) throw Error("Too many nested expressions");
    const t = tokens[i++];
    if (!t) throw Error("Expected a value");
    if (t === "-" || t === "+") {
      const a = term(depth + 1);
      return (f) => (t === "-" ? -1 : 1) * a(f);
    }
    if (t === "(") {
      const a = parse(0, depth + 1);
      if (tokens[i++] !== ")") throw Error("Expected )");
      return a;
    }
    if (t.startsWith('"') && t.length >= 2)
      return () => t.slice(1, -1).replaceAll('""', '"');
    if (/^\d/.test(t)) return () => Number(t);
    if (tokens[i] !== "(")
      return Object.assign((f: Resolve) => f(t, null), {
        variable: t.toLowerCase(),
      });
    i++;
    const args: Eval[] = [];
    if (tokens[i] !== ")")
      while (true) {
        args.push(parse(0, depth + 1));
        if (tokens[i] !== ",") break;
        i++;
      }
    if (tokens[i++] !== ")") throw Error("Expected ) after " + t);
    return (f) => f(t, args);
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
  function parse(min: number, depth: number): Eval {
    let v = term(depth);
    while ((priority.get(tokens[i]) || 0) > min) {
      const op = tokens[i++],
        left = v,
        right = parse(priority.get(op), depth);
      v = (f) => {
        const a = left(f),
          b = right(f);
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
    }
    return v;
  }
  const result = parse(0, 0);
  if (i !== tokens.length) throw Error("Unexpected token " + tokens[i]);
  return result;
}
export function expression(
  source: string,
  resolve: (name: string, args: any[] | null, names?: string[]) => any,
) {
  const call: Resolve = (name, args) =>
    resolve(
      name,
      args === null ? null : args.map((a) => a(call)),
      args?.map((a) => a.variable),
    );
  return compileExpression(source)(call);
}
