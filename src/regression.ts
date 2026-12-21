import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  ArraySize,
  SimpleRangeValue,
  CellError,
  ErrorType,
  EmptyValue,
} from "hyperformula";
const range = { argumentType: A.RANGE },
  optional = { ...range, optionalArg: true };
const flag = { argumentType: A.BOOLEAN, defaultValue: true };
const error = (type = ErrorType.VALUE) => new CellError(type);
function matrix(r) {
  if (!r || r.width() * r.height() > 100000) throw error();
  for (const row of r.data)
    for (const v of row) if (v instanceof CellError) throw v;
  return r.data;
}
const transpose = (a) => a[0].map((_, j) => a.map((row) => row[j]));
const dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// Center predictors before the QR fit. Reorthogonalization reduces loss of
// precision when two business metrics have very different scales.
function fit(y: number[], x: number[][], constant: boolean) {
  const n = y.length,
    k = x[0].length;
  if (k > 32 || n < k + Number(constant)) throw error(ErrorType.NUM);
  const cols = transpose(x),
    centers = cols.map((c) => (constant ? mean(c) : 0)),
    avg = constant ? mean(y) : 0;
  const target = y.map((v) => v - avg);
  const q = [],
    r = Array.from({ length: k }, () => Array(k).fill(0));
  for (let j = 0; j < k; j++) {
    const v = cols[j].map((a) => a - centers[j]);
    const scale = Math.sqrt(dot(v, v));
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < j; i++) {
        const p = dot(q[i], v);
        r[i][j] += p;
        for (let m = 0; m < n; m++) v[m] -= p * q[i][m];
      }
    const norm = Math.sqrt(dot(v, v));
    if (!(norm > 1e-12 * scale)) throw error(ErrorType.NUM);
    r[j][j] = norm;
    q.push(v.map((a) => a / norm));
  }
  function solve(b) {
    const out = b.slice();
    for (let i = k - 1; i >= 0; i--) {
      for (let j = i + 1; j < k; j++) out[i] -= r[i][j] * out[j];
      out[i] /= r[i][i];
    }
    return out;
  }
  const beta = solve(q.map((v) => dot(v, target))),
    intercept = avg - dot(centers, beta);
  const predict = (row) => dot(beta, row) + intercept;
  function statistics() {
    const residual = x.map((row, i) => y[i] - predict(row));
    const df = n - k - Number(constant),
      ss = dot(residual, residual),
      total = dot(target, target),
      explained = Math.max(0, total - ss);
    const na = error(ErrorType.NA),
      zero = error(ErrorType.DIV_BY_ZERO);
    const se = df > 0 ? Math.sqrt(ss / df) : 0;
    const inverse = transpose(
      r.map((_, j) => solve(r.map((_, i) => Number(i === j)))),
    );
    const weights = transpose(inverse).map((col) => dot(col, centers));
    const errors = inverse
      .map((a) => (df ? se * Math.sqrt(dot(a, a)) : zero))
      .reverse();
    errors.push(
      !constant
        ? na
        : df
          ? se * Math.sqrt(1 / n + dot(weights, weights))
          : zero,
    );
    const pad = (a, b) => [a, b, ...Array(k - 1).fill(na)];
    return [
      errors,
      pad(total ? explained / total : zero, df ? se : zero),
      pad(df && ss ? (explained * df) / (k * ss) : zero, df),
      pad(explained, ss),
    ];
  }
  return {
    predict,
    coefficients: [...beta].reverse().concat(intercept),
    statistics,
  };
}
class Regression extends FunctionPlugin {
  static implementedFunctions: any = {
    FREQUENCY: {
      method: "frequency",
      parameters: [range, range],
      sizeOfResultArrayMethod: "shape",
      vectorizationForbidden: true,
    },
    ...Object.fromEntries(
      ["LINEST", "LOGEST", "TREND", "GROWTH"].map((name) => [
        name,
        {
          method: "regress",
          parameters: name.endsWith("EST")
            ? [range, optional, flag, { ...flag, defaultValue: false }]
            : [range, optional, optional, flag],
          sizeOfResultArrayMethod: "shape",
          vectorizationForbidden: true,
        },
      ]),
    ),
  };
  shape(ast, state) {
    const size = (i) => this.arraySizeForAst(ast.args[i], state);
    if (!ast.args.length) return ArraySize.error();
    if (ast.procedureName === "FREQUENCY") {
      if (ast.args.length !== 2) return ArraySize.error();
      const b = size(1),
        n = b.width * b.height;
      return n < 100000 ? new ArraySize(1, n + 1) : ArraySize.error();
    }
    const y = size(0),
      horizontal = y.width > 1;
    const x = ast.args[1] && ast.args[1].type !== "EMPTY" ? size(1) : y;
    const k = horizontal ? x.height : x.width;
    if (k > 32 || x.width * x.height > 100000) return ArraySize.error();
    if (ast.procedureName.endsWith("EST")) {
      const arg = ast.args[3];
      const stats =
        arg &&
        (arg.procedureName === "TRUE" ||
          arg.expressionName?.toUpperCase() === "TRUE" ||
          (arg.type === "NUMBER" && arg.value !== 0));
      return new ArraySize(k + 1, stats ? 5 : 1);
    }
    const a = ast.args[2] && ast.args[2].type !== "EMPTY" ? size(2) : x;
    if (a.width * a.height > 100000) return ArraySize.error();
    return k === 1
      ? new ArraySize(a.width, a.height)
      : horizontal
        ? new ArraySize(a.width, 1)
        : new ArraySize(1, a.height);
  }
  frequency(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("FREQUENCY"),
      (data, bins) => {
        try {
          const values = matrix(data)
            .flat()
            .filter(Number.isFinite)
            .sort((a, b) => a - b);
          const limits = matrix(bins)
            .flat()
            .map((v, i) => ({ v, i }))
            .filter((x) => Number.isFinite(x.v))
            .sort((a, b) => a.v - b.v);
          const out = Array(bins.width() * bins.height() + 1).fill(0);
          let at = 0;
          for (const { v, i } of limits)
            while (at < values.length && values[at] <= v) {
              out[i]++;
              at++;
            }
          out[out.length - 1] = values.length - at;
          return SimpleRangeValue.onlyValues(out.map((n) => [n]));
        } catch (e) {
          return e instanceof CellError ? e : error();
        }
      },
    );
  }
  regress(ast, state) {
    const fn = ast.procedureName,
      est = fn.endsWith("EST"),
      log = fn === "LOGEST" || fn === "GROWTH";
    return this.runFunction(
      ast.args,
      state,
      this.metadata(fn),
      (ys, xs, a, b) => {
        try {
          const data = matrix(ys),
            horizontal = ys.width() > 1;
          if (horizontal && ys.height() > 1) return error();
          const y = data.flat();
          let x =
            ast.args[1]?.type !== "EMPTY" && xs && xs !== EmptyValue
              ? matrix(xs)
              : null;
          if (x && horizontal) x = transpose(x);
          if (!x) x = y.map((_, i) => [i + 1]);
          if (x.length !== y.length) return error(ErrorType.NA);
          if (
            !y.every(Number.isFinite) ||
            !x.every((row) => row.every(Number.isFinite))
          )
            return error();
          if (log && y.some((v) => v <= 0)) return error(ErrorType.NUM);
          const model = fit(
            log ? y.map(Math.log) : y,
            x,
            ast.args[est ? 2 : 3]?.type === "EMPTY" ? true : est ? a : b,
          );
          const convert = (v) => {
            const result = log ? Math.exp(v) : v;
            return Number.isFinite(result) ? result : error(ErrorType.NUM);
          };
          if (est) {
            if (b && this.shape(ast, state).height !== 5) return error();
            return SimpleRangeValue.onlyValues([
              model.coefficients.map(convert),
              ...(b ? model.statistics() : []),
            ]);
          }
          const fresh =
            ast.args[2]?.type !== "EMPTY" && a && a !== EmptyValue
              ? matrix(a)
              : horizontal
                ? transpose(x)
                : x;
          if (!fresh.every((row) => row.every(Number.isFinite))) return error();
          if (x[0].length === 1)
            return SimpleRangeValue.onlyValues(
              fresh.map((row) => row.map((v) => convert(model.predict([v])))),
            );
          const rows = horizontal ? transpose(fresh) : fresh;
          if (rows[0].length !== x[0].length) return error(ErrorType.NA);
          const result = rows.map((row) => [convert(model.predict(row))]);
          return SimpleRangeValue.onlyValues(
            horizontal ? transpose(result) : result,
          );
        } catch (e) {
          return e instanceof CellError ? e : error();
        }
      },
    );
  }
}
HyperFormula.registerFunctionPlugin(Regression, {
  enGB: Object.fromEntries(
    Object.keys(Regression.implementedFunctions).map((k) => [k, k]),
  ),
});
