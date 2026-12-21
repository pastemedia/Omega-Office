import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  SimpleRangeValue,
  EmptyValue,
  CellError,
  ErrorType,
} from "hyperformula";
import { letter } from "./coordinates";

// HyperFormula shares its function registry across module loaders. Use a
// shared key on each engine graph so the active plugin always sees that
// engine's sheet metadata even if another loader registered the plugin.
export const subtotalSources = Symbol.for("omega.sheets.subtotal.sources");

function nested(value: unknown) {
  return (
    typeof value === "string" &&
    value.startsWith("=") &&
    /\b(?:SUBTOTAL|AGGREGATE)\s*\(/i.test(
      value.replace(/"(?:""|[^"])*"|'(?:''|[^'])*'/g, ""),
    )
  );
}

// Operations 12–19 need the distribution, unlike the streaming statistics.
function ordered(values: number[], op: number, k: number) {
  const n = values.length,
    bad = new CellError(ErrorType.NUM);
  if (op === 13) {
    const counts = new Map<number, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    let best = 1,
      mode: number;
    for (const [value, count] of counts)
      if (count > best) {
        best = count;
        mode = value;
      }
    return best > 1 ? mode : new CellError(ErrorType.NA);
  }
  if (!n) return bad;
  values.sort((a, b) => a - b);
  if (op === 14 || op === 15) {
    const rank = Math.trunc(k);
    if (rank < 1 || rank > n) return bad;
    return values[op === 14 ? n - rank : rank - 1];
  }
  const exclusive = op === 18 || op === 19;
  const fraction =
    op === 12 ? 0.5 : op === 17 || op === 19 ? Math.trunc(k) / 4 : k;
  if (fraction < 0 || fraction > 1) return bad;
  const offset = exclusive ? fraction * (n + 1) - 1 : fraction * (n - 1);
  if (offset < 0 || offset > n - 1) return bad;
  const i = Math.floor(offset);
  return i === offset
    ? values[i]
    : values[i] + (values[i + 1] - values[i]) * (offset - i);
}

class Subtotal extends FunctionPlugin {
  static implementedFunctions = {
    AGGREGATE: {
      method: "aggregate",
      parameters: [
        { argumentType: A.NUMBER },
        { argumentType: A.NUMBER },
        { argumentType: A.ANY },
      ],
      repeatLastArgs: 1,
      vectorizationForbidden: true,
    },
    SUBTOTAL: {
      method: "subtotal",
      parameters: [{ argumentType: A.NUMBER }, { argumentType: A.ANY }],
      repeatLastArgs: 1,
      vectorizationForbidden: true,
    },
  };
  subtotal(ast, state) {
    return this.summary(ast, state, false);
  }
  aggregate(ast, state) {
    return this.summary(ast, state, true);
  }
  private summary(ast, state, aggregate: boolean) {
    const first = aggregate ? 2 : 1;
    if (ast.args.length <= first) return new CellError(ErrorType.NA);
    const numeric = (i) =>
      this.coerceToType(
        this.evaluateAst(ast.args[i], state),
        { argumentType: A.NUMBER },
        state,
      );
    const invalid = new CellError(ErrorType.VALUE);
    const mode = numeric(0);
    if (mode instanceof CellError) return mode;
    if (
      typeof mode !== "number" ||
      !Number.isInteger(mode) ||
      !(aggregate
        ? mode >= 1 && mode <= 19
        : (mode >= 1 && mode <= 11) || (mode >= 101 && mode <= 111))
    )
      return invalid;
    const options = aggregate ? numeric(1) : mode > 100 ? 1 : 0;
    if (options instanceof CellError) return options;
    if (
      typeof options !== "number" ||
      !Number.isInteger(options) ||
      options < 0 ||
      options > 7
    )
      return invalid;
    const op = mode % 100,
      sheets = this.dependencyGraph[subtotalSources];
    const ignoreErrors = !!(options & 2),
      ignoreHidden = !!(options & 1),
      ignoreNested = options < 4;
    const values: number[] = [];
    let k = 0;
    if (op >= 14) {
      if (ast.args.length !== 4) return invalid;
      const arg = numeric(3);
      if (arg instanceof CellError) return arg;
      if (typeof arg !== "number") return invalid;
      k = arg;
    }
    let count = 0,
      nonempty = 0,
      min = Infinity,
      max = -Infinity,
      sum = 0,
      product = 1,
      mean = 0,
      m2 = 0;
    let error: CellError | undefined;
    const add = (value) => {
      if (value === EmptyValue) return;
      if (ignoreErrors && value instanceof CellError) return;
      nonempty++;
      if (value instanceof CellError) {
        error ??= value;
        return;
      }
      const x = value?.val ?? value;
      if (typeof x !== "number") return;
      if (op >= 12) values.push(x);
      count++;
      sum += x;
      product *= x;
      min = Math.min(min, x);
      max = Math.max(max, x);
      const delta = x - mean;
      mean += delta / count;
      m2 += delta * (x - mean);
    };
    const skip = (s, row) =>
      s?.filteredRows?.has(row) ||
      s?.rowSettings?.[row + 1]?.filtered ||
      (ignoreHidden && s?.rowSettings?.[row + 1]?.hidden);
    let remaining = 5000000;
    for (const arg of ast.args.slice(first, op >= 14 ? 3 : undefined)) {
      // Calculated arrays lose row metadata, as in Excel. Direct references retain it.
      const v = this.evaluateAst(
        arg,
        op >= 14 ? { ...state, arraysFlag: true } : state,
      );
      if (v instanceof SimpleRangeValue && v.range) {
        const r = v.range,
          s = sheets?.[r.start.sheet],
          bottom = r.effectiveEndRow(this.dependencyGraph),
          right = r.effectiveEndColumn(this.dependencyGraph);
        // Bound work even for an explicit full-grid reference in a sparse XLSX.
        remaining -= (bottom - r.start.row + 1) * (right - r.start.col + 1);
        if (remaining < 0) return new CellError(ErrorType.NUM);
        for (let row = r.start.row; row <= bottom; row++) {
          if (skip(s, row)) continue;
          for (let col = r.start.col; col <= right; col++) {
            const val = this.dependencyGraph.getCellValue({
              sheet: r.start.sheet,
              row,
              col,
            });
            if (
              val !== EmptyValue &&
              (!ignoreNested || !nested(s?.cells[letter(col) + (row + 1)]))
            )
              add(val);
          }
        }
      } else if (arg.type === "CELL_REFERENCE") {
        const a = arg.reference.toSimpleCellAddress(state.formulaAddress),
          s = sheets?.[a.sheet];
        if (
          !skip(s, a.row) &&
          (!ignoreNested || !nested(s?.cells[letter(a.col) + (a.row + 1)]))
        )
          add(v);
      } else if (v instanceof SimpleRangeValue) {
        remaining -= v.width() * v.height();
        if (remaining < 0) return new CellError(ErrorType.NUM);
        for (const value of v.iterateValuesFromTopLeftCorner()) add(value);
      } else if (v instanceof CellError) return v;
      else return new CellError(ErrorType.VALUE);
    }
    if (op === 2) return count;
    if (op === 3) return nonempty;
    if (error) return error;
    if (op >= 12) return ordered(values, op, k);
    const div = () => new CellError(ErrorType.DIV_BY_ZERO);
    if (op === 1) return count ? sum / count : div();
    if (op === 9) return sum;
    if (op === 4 || op === 5 || op === 6)
      return !count ? 0 : op === 4 ? max : op === 5 ? min : product;
    const n = count - (op === 7 || op === 10 ? 1 : 0);
    if (n <= 0) return div();
    return op <= 8 ? Math.sqrt(m2 / n) : m2 / n;
  }
}
HyperFormula.registerFunctionPlugin(Subtotal, {
  enGB: { AGGREGATE: "AGGREGATE" },
});
