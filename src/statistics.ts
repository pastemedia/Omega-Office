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
    ...methods(["PERCENTRANK", "PERCENTRANK.INC", "PERCENTRANK.EXC"], "stat", [
      r,
      n,
      { ...n, defaultValue: 3 },
    ]),
    ...methods(
      ["DISC", "INTRATE", "RECEIVED", "PRICEDISC", "YIELDDISC"],
      "discount",
      [n, n, n, n, { ...n, defaultValue: 0 }],
    ),
    ...methods(["PRICEMAT", "YIELDMAT"], "maturity", [
      n,
      n,
      n,
      n,
      n,
      { ...n, defaultValue: 0 },
    ]),
    AVERAGEIFS: {
      method: "averageifs",
      parameters: [r, r, { argumentType: A.NOERROR }],
      repeatLastArgs: 2,
    },
    TRIMMEAN: { method: "stat", parameters: [r, n] },
    PERMUTATIONA: { method: "stat", parameters: [n, n] },
    KURT: {
      method: "kurt",
      parameters: [{ argumentType: A.ANY }],
      repeatLastArgs: 1,
    },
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
  averageifs(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("AVERAGEIFS"),
      (range, ...criteria) => {
        if (range.width() * range.height() * criteria.length > 2000000)
          return fail();
        const checks = [];
        for (let i = 0; i < criteria.length; i += 2) {
          const filter = criteria[i];
          if (
            filter.width() !== range.width() ||
            filter.height() !== range.height()
          )
            return fail();
          const criterion = this.interpreter.criterionBuilder.fromCellValue(
            criteria[i + 1],
            this.arithmeticHelper,
          );
          if (!criterion) return fail();
          checks.push({
            values: filter.valuesFromTopLeftCorner(),
            test: criterion.lambda,
          });
        }
        let total = 0,
          count = 0;
        const values = range.valuesFromTopLeftCorner();
        for (let j = 0; j < values.length; j++) {
          if (!checks.every((c) => c.test(c.values[j]))) continue;
          if (values[j] instanceof CellError) return values[j];
          if (Number.isFinite(values[j])) {
            total += values[j];
            count++;
          }
        }
        return count ? total / count : fail(ErrorType.DIV_BY_ZERO);
      },
    );
  }
  kurt(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("KURT"),
      (...args) => {
        try {
          const nums: number[] = [];
          for (const arg of args) {
            if (arg instanceof SimpleRangeValue) {
              for (const v of read(arg))
                if (Number.isFinite(v)) nums.push(v as number);
            } else if (arg !== EmptyValue) {
              if (!Number.isFinite(Number(arg))) return fail();
              nums.push(Number(arg));
            }
          }
          const count = nums.length;
          if (count < 4) return fail(ErrorType.DIV_BY_ZERO);
          const mean = nums.reduce((a, b) => a + b, 0) / count;
          const variance =
            nums.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (count - 1);
          if (!variance) return fail(ErrorType.DIV_BY_ZERO);
          const fourth = nums.reduce(
            (sum, v) => sum + ((v - mean) / Math.sqrt(variance)) ** 4,
            0,
          );
          return (
            ((count * (count + 1) * fourth) / (count - 1) -
              3 * (count - 1) ** 2) /
            ((count - 2) * (count - 3))
          );
        } catch (err) {
          return err instanceof CellError ? err : fail();
        }
      },
    );
  }
  private fraction(a: number, b: number, basis: number) {
    const helper = this.dateTimeHelper;
    let start = helper.numberToSimpleDate(a),
      end = helper.numberToSimpleDate(b);
    let years = (b - a) / 360;
    if (basis === 1) years = (b - a) / helper.yearLengthForBasis(start, end);
    if (basis === 3) years = (b - a) / 365;
    if (basis === 0 || basis === 4) {
      if (!basis) [start, end] = helper.toBasisUS(start, end);
      years =
        (360 * (end.year - start.year) +
          30 * (end.month - start.month) +
          (basis === 4 ? Math.min(30, end.day) : end.day) -
          (basis === 4 ? Math.min(30, start.day) : start.day)) /
        360;
    }
    return years;
  }
  maturity(ast, state) {
    const price = ast.procedureName === "PRICEMAT";
    return this.runFunction(
      ast.args,
      state,
      this.metadata(ast.procedureName),
      (settlement, maturity, issue, rate, value, base) => {
        const a = Math.trunc(settlement),
          b = Math.trunc(maturity),
          c = Math.trunc(issue),
          basis = Math.trunc(base);
        if (
          c < 1 ||
          c >= a ||
          a >= b ||
          b > 2958465 ||
          rate < 0 ||
          value < 0 ||
          (!price && value === 0) ||
          basis < 0 ||
          basis > 4
        )
          return fail(ErrorType.NUM);
        const due = 100 * (1 + rate * this.fraction(c, b, basis));
        const accrued = 100 * rate * this.fraction(c, a, basis);
        const remaining = this.fraction(a, b, basis);
        if (price) return due / (1 + remaining * value) - accrued;
        if (!remaining) return fail(ErrorType.DIV_BY_ZERO);
        return (due / (value + accrued) - 1) / remaining;
      },
    );
  }
  discount(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(
      ast.args,
      state,
      this.metadata(name),
      (a, b, x, y, basis) => {
        a = Math.trunc(a);
        b = Math.trunc(b);
        basis = Math.trunc(basis);
        if (
          a < 1 ||
          a >= b ||
          b > 2958465 ||
          x <= 0 ||
          y <= 0 ||
          basis < 0 ||
          basis > 4
        )
          return fail(ErrorType.NUM);
        const years = this.fraction(a, b, basis);
        if (name === "PRICEDISC") return y * (1 - x * years);
        if (name === "RECEIVED")
          return y * years >= 1 ? fail(ErrorType.NUM) : x / (1 - y * years);
        if (!years) return fail(ErrorType.DIV_BY_ZERO);
        return (y - x) / (name === "DISC" ? y : x) / years;
      },
    );
  }
  stat(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(ast.args, state, this.metadata(name), (a, b, c) => {
      try {
        if (name === "PERMUTATIONA") {
          if (a < 0 || b < 0) return fail(ErrorType.NUM);
          const v = Math.trunc(a) ** Math.trunc(b);
          return Number.isFinite(v) ? v : fail(ErrorType.NUM);
        }
        if (name === "TRIMMEAN") {
          if (b < 0 || b >= 1) return fail(ErrorType.NUM);
          const nums = read(a)
            .filter(Number.isFinite)
            .sort((x, y) => x - y);
          if (!nums.length) return fail(ErrorType.DIV_BY_ZERO);
          const trim = Math.floor((nums.length * b) / 2);
          return (
            nums.slice(trim, nums.length - trim).reduce((x, y) => x + y, 0) /
            (nums.length - 2 * trim)
          );
        }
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
        if (name.startsWith("PERCENTRANK")) {
          const nums = read(a)
            .filter(Number.isFinite)
            .sort((x, y) => x - y);
          const digits = Math.trunc(c);
          if (digits < 1 || nums.length < 2) return fail(ErrorType.NUM);
          if (b < nums[0] || b > nums.at(-1)) return fail(ErrorType.NA);
          const i = nums.findIndex((x) => x >= b);
          const rank =
            nums[i] === b
              ? i
              : i - 1 + (b - nums[i - 1]) / (nums[i] - nums[i - 1]);
          const p = name.endsWith(".EXC")
            ? (rank + 1) / (nums.length + 1)
            : rank / (nums.length - 1);
          const factor = 10 ** Math.min(digits, 15);
          return Math.trunc(p * factor + 1e-12) / factor;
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
