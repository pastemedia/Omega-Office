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
    /\bSUBTOTAL\s*\(/i.test(value.replace(/"(?:""|[^"])*"|'(?:''|[^'])*'/g, ""))
  );
}

class Subtotal extends FunctionPlugin {
  static implementedFunctions = {
    SUBTOTAL: {
      method: "subtotal",
      parameters: [{ argumentType: A.NUMBER }, { argumentType: A.ANY }],
      repeatLastArgs: 1,
      vectorizationForbidden: true,
    },
  };
  subtotal(ast, state) {
    if (ast.args.length < 2) return new CellError(ErrorType.NA);
    const mode = this.coerceToType(
      this.evaluateAst(ast.args[0], state),
      { argumentType: A.NUMBER },
      state,
    );
    if (mode instanceof CellError) return mode;
    if (
      typeof mode !== "number" ||
      !Number.isInteger(mode) ||
      !((mode >= 1 && mode <= 11) || (mode >= 101 && mode <= 111))
    )
      return new CellError(ErrorType.VALUE);
    const op = mode % 100,
      sheets = this.dependencyGraph[subtotalSources];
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
      nonempty++;
      if (value instanceof CellError) {
        error ??= value;
        return;
      }
      const x = value?.val ?? value;
      if (typeof x !== "number") return;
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
      (mode > 100 && s?.rowSettings?.[row + 1]?.hidden);
    for (const arg of ast.args.slice(1)) {
      const v = this.evaluateAst(arg, state);
      if (v instanceof SimpleRangeValue && v.range) {
        const r = v.range,
          s = sheets?.[r.start.sheet],
          bottom = r.effectiveEndRow(this.dependencyGraph),
          right = r.effectiveEndColumn(this.dependencyGraph);
        // Bound work even for an explicit full-grid reference in a sparse XLSX.
        if ((bottom - r.start.row + 1) * (right - r.start.col + 1) > 5000000)
          return new CellError(ErrorType.NUM);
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
              !nested(s?.cells[letter(col) + (row + 1)])
            )
              add(val);
          }
        }
      } else if (arg.type === "CELL_REFERENCE") {
        const a = arg.reference.toSimpleCellAddress(state.formulaAddress),
          s = sheets?.[a.sheet];
        if (!skip(s, a.row) && !nested(s?.cells[letter(a.col) + (a.row + 1)]))
          add(v);
      } else if (v instanceof SimpleRangeValue) {
        for (const value of v.iterateValuesFromTopLeftCorner()) add(value);
      } else if (v instanceof CellError) return v;
      else return new CellError(ErrorType.VALUE);
    }
    if (op === 2) return count;
    if (op === 3) return nonempty;
    if (error) return error;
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
HyperFormula.registerFunctionPlugin(Subtotal);
