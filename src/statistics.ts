import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  CellError,
  ErrorType,
  ArraySize,
  SimpleRangeValue,
  EmptyValue,
} from "hyperformula";
const r = { argumentType: A.RANGE },
  n = { argumentType: A.NUMBER },
  s = { argumentType: A.STRING },
  b = { argumentType: A.BOOLEAN, defaultValue: false };
const fail = (type = ErrorType.VALUE) => new CellError(type);
const names = [
  "PERCENTILE",
  "PERCENTILE.INC",
  "PERCENTILE.EXC",
  "QUARTILE",
  "QUARTILE.INC",
  "QUARTILE.EXC",
];
const methods = (list, method, parameters) =>
  Object.fromEntries(list.map((x) => [x, { method, parameters }]));
function read(range) {
  if (range.width() * range.height() > 100000) throw fail();
  const list = range.valuesFromTopLeftCorner();
  for (const x of list) if (x instanceof CellError) throw x;
  return list;
}
class Statistics extends FunctionPlugin {
  static implementedFunctions: any = {
    ...methods(names, "stat", [r, n]),
    ...methods(["RANK", "RANK.EQ", "RANK.AVG"], "stat", [
      n,
      r,
      { ...n, defaultValue: 0 },
    ]),
    ...methods(["MODE", "MODE.SNGL"], "stat", [r]),
    ...methods(["FORECAST", "FORECAST.LINEAR"], "stat", [n, r, r]),
    ...methods(["INTERCEPT"], "stat", [r, r]),
    XIRR: { method: "stat", parameters: [r, r, { ...n, defaultValue: 0.1 }] },
    NUMBERVALUE: {
      method: "stat",
      parameters: [s, { ...s, defaultValue: "." }, { ...s, defaultValue: "," }],
    },
    ...Object.fromEntries(
      ["TOROW", "TOCOL"].map((name) => [
        name,
        {
          method: "flatten",
          parameters: [r, { ...n, defaultValue: 0 }, b],
          sizeOfResultArrayMethod: "dimensions",
          vectorizationForbidden: true,
        },
      ]),
    ),
  };
  dimensions(ast, state) {
    if (!ast.args.length) return ArraySize.error();
    const size = this.arraySizeForAst(ast.args[0], state),
      len = size.width * size.height;
    if (len > 100000) return ArraySize.error();
    return ast.procedureName === "TOROW"
      ? new ArraySize(len, 1)
      : new ArraySize(1, len);
  }
  flatten(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata(ast.procedureName),
      (range, ignore, cols) => {
        if (
          ![0, 1, 2, 3].includes(ignore) ||
          range.width() * range.height() > 100000
        )
          return fail();
        const out = [];
        for (let j = 0; j < range.height() * range.width(); j++) {
          const x = cols ? Math.floor(j / range.height()) : j % range.width(),
            y = cols ? j % range.height() : Math.floor(j / range.width());
          const v = range.data[y][x];
          if (
            (ignore & 1 && v === EmptyValue) ||
            (ignore & 2 && v instanceof CellError)
          )
            continue;
          out.push(v === EmptyValue ? 0 : v);
        }
        if (!out.length) return fail();
        return SimpleRangeValue.onlyValues(
          ast.procedureName === "TOROW" ? [out] : out.map((x) => [x]),
        );
      },
    );
  }
  stat(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(ast.args, state, this.metadata(name), (a, b, c) => {
      try {
        if (name === "NUMBERVALUE") {
          if (!b || !c || b[0] === c[0]) return fail();
          const t = a.replace(/\s/g, ""),
            pct = t.match(/%+$/)?.[0].length || 0;
          const parts = t.slice(0, t.length - pct).split(b[0]);
          if (parts.length > 2 || parts[1]?.includes(c[0])) return fail();
          parts[0] = parts[0].split(c[0]).join("");
          const v = parts.join(".");
          return v === ""
            ? 0
            : /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(v)
              ? Number(v) / 100 ** pct
              : fail();
        }
        if (names.includes(name)) {
          const sorted = read(a)
              .filter(Number.isFinite)
              .sort((a, b) => a - b),
            exclusive = name.endsWith(".EXC");
          const p = name.startsWith("QUARTILE") ? Math.trunc(b) / 4 : b;
          const pos = exclusive
            ? p * (sorted.length + 1) - 1
            : p * (sorted.length - 1);
          if (
            !sorted.length ||
            p < 0 ||
            p > 1 ||
            pos < 0 ||
            pos > sorted.length - 1
          )
            return fail(ErrorType.NUM);
          const lo = Math.floor(pos);
          return (
            sorted[lo] + (sorted[Math.ceil(pos)] - sorted[lo]) * (pos - lo)
          );
        }
        if (name.startsWith("RANK")) {
          const items = read(b).filter(Number.isFinite);
          const ties = items.filter((x) => x === a).length;
          return ties
            ? 1 +
                items.filter((x) => (c ? x < a : x > a)).length +
                (name === "RANK.AVG" ? (ties - 1) / 2 : 0)
            : fail(ErrorType.NA);
        }
        if (name.startsWith("MODE")) {
          const counts = new Map();
          for (const x of read(a).filter(Number.isFinite))
            counts.set(x, (counts.get(x) || 0) + 1);
          let best = 1,
            result: any = fail(ErrorType.NA);
          for (const [v, k] of counts)
            if (k > best) {
              best = k;
              result = v;
            }
          return result;
        }
        if (name === "XIRR") {
          const v = read(a),
            d = read(b);
          if (
            !v.length ||
            v.length !== d.length ||
            !v.every(Number.isFinite) ||
            !d.every((x) => Number.isFinite(x) && x >= d[0]) ||
            !v.some((x) => x > 0) ||
            !v.some((x) => x < 0) ||
            c <= -1
          )
            return fail(ErrorType.NUM);
          const years = d.map((x) => (Math.trunc(x) - Math.trunc(d[0])) / 365);
          let rate = c;
          for (let j = 0; j < 80; j++) {
            let sum = 0,
              derivative = 0;
            for (let i = 0; i < v.length; i++) {
              const amount = v[i] / (1 + rate) ** years[i];
              sum += amount;
              derivative -= (amount * years[i]) / (1 + rate);
            }
            if (!Number.isFinite(sum) || !derivative) break;
            if (Math.abs(sum) < 1e-8) return rate;
            rate -= sum / derivative;
            if (rate <= -1 || !Number.isFinite(rate)) break;
          }
          return fail(ErrorType.NUM);
        }
        const forecast = name.startsWith("FORECAST"),
          ys = read(forecast ? b : a),
          xs = read(forecast ? c : b);
        if (ys.length !== xs.length) return fail(ErrorType.NA);
        let count = 0,
          mx = 0,
          my = 0,
          xx = 0,
          xy = 0,
          yy = 0;
        xs.forEach((x, i) => {
          const y = ys[i];
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;
          count++;
          const dx = x - mx,
            dy = y - my;
          mx += dx / count;
          my += dy / count;
          xx += dx * (x - mx);
          xy += dx * (y - my);
          yy += dy * (y - my);
        });
        if (!xx) return fail(ErrorType.DIV_BY_ZERO);
        const slope = xy / xx;
        if (forecast) return my + (a - mx) * slope;
        return my - mx * slope;
      } catch (err) {
        return err instanceof CellError ? err : fail();
      }
    });
  }
}
HyperFormula.registerFunctionPlugin(Statistics, {
  enGB: Object.fromEntries(
    Object.keys(Statistics.implementedFunctions).map((k) => [k, k]),
  ),
});
