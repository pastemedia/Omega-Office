import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  CellError,
  EmptyValue,
  ErrorType,
  SimpleRangeValue,
} from "hyperformula";

const names = [
  "DSUM",
  "DPRODUCT",
  "DCOUNT",
  "DCOUNTA",
  "DGET",
  "DMIN",
  "DMAX",
  "DAVERAGE",
  "DVAR",
  "DVARP",
  "DSTDEV",
  "DSTDEVP",
];
const invalid = () => new CellError(ErrorType.VALUE);
const upper = (v: unknown) => String(v).toUpperCase();

// Match Excel wildcards without compiling user-provided regular expressions.
function wildcard(pattern: string, spend: () => void) {
  const tokens = Array.from(pattern.matchAll(/~[~?*]|[\s\S]/gu), (m) => m[0]);
  return (value: string) => {
    const text = Array.from(value);
    let i = 0,
      j = 0,
      star = -1,
      retry = 0;
    while (i < text.length) {
      spend();
      const t = tokens[j];
      if (t === "*") {
        star = j++;
        retry = i;
      } else if (t === "?" || t === text[i] || t === "~" + text[i]) {
        i++;
        j++;
      } else if (star >= 0) {
        j = star + 1;
        i = ++retry;
      } else return false;
    }
    while (tokens[j] === "*") {
      spend();
      j++;
    }
    return j === tokens.length;
  };
}

function criterion(raw, spend: () => void) {
  if (raw instanceof CellError) throw raw;
  if (typeof raw !== "string") return (v) => v === raw;
  const [, op = "", rhs] = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(upper(raw));
  if (!rhs && (op === "=" || op === "<>"))
    return (v) => (op === "=") === (v === EmptyValue || v === "");
  const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?$/.test(rhs);
  const target = numeric ? Number(rhs) : rhs;
  const match = !numeric && /[?*]|~~/.test(rhs) ? wildcard(rhs, spend) : null;
  return (v) => {
    if (v === EmptyValue || v instanceof CellError) return false;
    if (numeric ? typeof v !== "number" : typeof v !== "string")
      return op === "<>";
    const x = numeric ? v : upper(v);
    switch (op) {
      case "<":
        return x < target;
      case ">":
        return x > target;
      case "<=":
        return x <= target;
      case ">=":
        return x >= target;
    }
    const equal = match
      ? match(x)
      : !op && !numeric
        ? x.startsWith(rhs)
        : x === target;
    return op === "<>" ? !equal : equal;
  };
}

function calculate(
  name: string,
  table: SimpleRangeValue,
  field,
  criteria: SimpleRangeValue,
) {
  if (
    table.height() < 2 ||
    criteria.height() < 2 ||
    [table, criteria].some((r) => r.width() * r.height() > 100000)
  )
    return invalid();
  const [headers, ...records] = table.data;
  const columns = new Map<string, number>();
  headers.forEach((h, i) => {
    if (typeof h === "string" && h && !columns.has(upper(h)))
      columns.set(upper(h), i);
  });
  const all =
    (field === EmptyValue || field === "") &&
    (name === "DCOUNT" || name === "DCOUNTA");
  const index =
    typeof field === "number" ? field - 1 : columns.get(upper(field));
  if (
    !all &&
    (!Number.isInteger(index) || index < 0 || index >= headers.length)
  )
    return invalid();
  const [keys, ...rows] = criteria.data;
  const indices = keys.map((k) => columns.get(upper(k)));
  if (indices.includes(undefined)) return invalid();
  let budget = 2000000;
  const spend = () => {
    if (--budget < 0) throw invalid();
  };
  const alternatives = rows.map((row) =>
    row.flatMap((v, i) =>
      v === EmptyValue ? [] : [{ col: indices[i], test: criterion(v, spend) }],
    ),
  );
  let n = 0,
    sum = 0,
    product = 1,
    min = Infinity,
    max = -Infinity,
    mean = 0,
    m2 = 0,
    found;
  for (const row of records) {
    if (
      !alternatives.some((group) =>
        group.every(({ col, test }) => {
          spend();
          return test(row[col]);
        }),
      )
    )
      continue;
    const v = row[index];
    if (all) {
      n++;
      continue;
    }
    if (name === "DGET") {
      if (n++) return new CellError(ErrorType.NUM);
      found = v === EmptyValue ? 0 : v;
      continue;
    }
    if (name === "DCOUNTA") {
      if (v !== EmptyValue) n++;
      continue;
    }
    if (v instanceof CellError && name !== "DCOUNT") return v;
    if (typeof v !== "number") continue;
    n++;
    sum += v;
    product *= v;
    min = Math.min(min, v);
    max = Math.max(max, v);
    const delta = v - mean;
    mean += delta / n;
    m2 += delta * (v - mean);
  }
  const div = () => new CellError(ErrorType.DIV_BY_ZERO);
  switch (name) {
    case "DGET":
      return n ? found : invalid();
    case "DCOUNT":
    case "DCOUNTA":
      return n;
    case "DSUM":
      return sum;
    case "DPRODUCT":
      return n ? product : 0;
    case "DMIN":
      return n ? min : 0;
    case "DMAX":
      return n ? max : 0;
    case "DAVERAGE":
      return n ? mean : div();
    default: {
      const divisor = n - (name.endsWith("P") ? 0 : 1);
      if (divisor <= 0) return div();
      return name.startsWith("DSTDEV") ? Math.sqrt(m2 / divisor) : m2 / divisor;
    }
  }
}
class Database extends FunctionPlugin {
  static implementedFunctions = Object.fromEntries(
    names.map((name) => [
      name,
      {
        method: "database",
        parameters: [
          { argumentType: A.RANGE },
          { argumentType: A.NOERROR },
          { argumentType: A.RANGE },
        ],
        vectorizationForbidden: true,
      },
    ]),
  );
  database(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata(ast.procedureName),
      (table, field, criteria) => {
        try {
          return calculate(ast.procedureName, table, field, criteria);
        } catch (e) {
          if (e instanceof CellError) return e;
          throw e;
        }
      },
    );
  }
}
HyperFormula.registerFunctionPlugin(Database, {
  enGB: Object.fromEntries(names.map((k) => [k, k])),
});
