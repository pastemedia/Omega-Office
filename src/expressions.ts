// Deliberately small expression grammar. No dynamic JS, member access or host calls.
export function expression(
  source: string,
  resolve: (name: string, args: any[] | null) => any,
) {
  if (source.length > 2048) throw Error("Expression exceeds 2048 characters");
  const tokens =
    source.match(
      /"(?:[^"]|"")*"|'(?:[^']|'')*'\[[^\]]+\]|(?:[a-z_]\w*)?\[[^\]]+\]|[a-z_]\w*|\d+(?:\.\d+)?|\S/gi,
    ) || [];
  let i = 0;
  function term(depth = 0): any {
    if (depth > 32) throw Error("Too many nested expressions");
    const t = tokens[i++];
    if (!t) throw Error("Expected a value");
    if (t === "-" || t === "+") return (t === "-" ? -1 : 1) * term(depth + 1);
    if (t === "(") {
      const v = parse(0, depth + 1);
      if (tokens[i++] !== ")") throw Error("Expected )");
      return v;
    }
    if (t.startsWith('"') && t.length >= 2)
      return t.slice(1, -1).replaceAll('""', '"');
    if (/^\d/.test(t)) return Number(t);
    if (tokens[i] !== "(") return resolve(t, null);
    i++;
    const args = [];
    if (tokens[i] !== ")")
      while (true) {
        args.push(parse(0, depth + 1));
        if (tokens[i] !== ",") break;
        i++;
      }
    if (tokens[i++] !== ")") throw Error("Expected ) after " + t);
    return resolve(t, args);
  }
  const priority = new Map([
    ["&", 1],
    ["+", 2],
    ["-", 2],
    ["*", 3],
    ["/", 3],
  ]);
  function parse(min, depth): any {
    let v = term(depth);
    while ((priority.get(tokens[i]) || 0) > min) {
      const op = tokens[i++],
        right = parse(priority.get(op), depth);
      if (op === "&") {
        if (String(v).length + String(right).length > 32767)
          throw Error("Text is too long");
        v = String(v) + String(right);
      } else {
        v =
          op === "+"
            ? Number(v) + Number(right)
            : op === "-"
              ? v - right
              : op === "*"
                ? v * right
                : v / right;
        if (!Number.isFinite(v)) throw Error("Invalid arithmetic result");
      }
    }
    return v;
  }
  const result = parse(0, 0);
  if (i !== tokens.length) throw Error("Unexpected token " + tokens[i]);
  return result;
}
