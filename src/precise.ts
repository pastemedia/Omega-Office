import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  CellError,
  ErrorType,
  SimpleRangeValue,
} from "hyperformula";

// Regularized incomplete gamma at a=1/2. Sum the lower tail near zero
// and use a continued fraction for the upper tail to avoid losing erfc(8).
export function errorIntegral(x: number, complement: boolean) {
  const z = x * x;
  let lower: number, upper: number;
  if (z >= 750) {
    lower = 1;
    upper = 0;
  } else if (z < 1.5) {
    let term = 2,
      sum = term;
    for (let i = 1; i <= 100; i++) {
      term *= z / (i + 0.5);
      sum += term;
      if (term <= Number.EPSILON * sum) break;
    }
    lower = ((Math.abs(x) * Math.exp(-z)) / Math.sqrt(Math.PI)) * sum;
    upper = 1 - lower;
  } else {
    let b = z + 0.5,
      d = 1 / b,
      c = 1e300,
      fraction = d;
    for (let i = 1; i <= 200; i++) {
      const a = -i * (i - 0.5);
      b += 2;
      d = 1 / (b + a * d);
      c = b + a / c;
      const ratio = c * d;
      fraction *= ratio;
      if (Math.abs(ratio - 1) < 2 * Number.EPSILON) break;
    }
    upper = ((Math.exp(-z) * Math.abs(x)) / Math.sqrt(Math.PI)) * fraction;
    lower = 1 - upper;
  }
  return complement ? (x < 0 ? 2 - upper : upper) : x < 0 ? -lower : lower;
}

// Build a reversible width table only for Japanese halfwidth punctuation
// and kana. Never compatibility-normalize unrelated text such as ① or ㎜.
const wide = new Map<string, string>(),
  narrow = new Map<string, string>();
function pair(a: string, b: string) {
  wide.set(a, b);
  narrow.set(b, a);
}
pair(" ", "　");
for (let i = 33; i <= 126; i++)
  pair(String.fromCharCode(i), String.fromCharCode(i + 0xfee0));
for (let i = 0xff61; i <= 0xff9d; i++) {
  const k = String.fromCharCode(i);
  pair(k, k.normalize("NFKC"));
  for (const mark of ["ﾞ", "ﾟ"]) {
    const combined = (k + mark).normalize("NFKC");
    if (combined.length === 1) pair(k + mark, combined);
  }
}
pair("ﾞ", "゛");
pair("ﾟ", "゜");
function widen(s: string) {
  return s.replace(
    /[｡-ﾝ][ﾞﾟ]|[ -~｡-ﾟ]/g,
    (k) => wide.get(k) ?? wide.get(k[0]) + wide.get(k[1]),
  );
}
function shorten(s: string) {
  return s.replace(/[ァ-ヿ゛゜、。「」　！-～]/g, (k) => narrow.get(k) ?? k);
}
const text = { argumentType: A.STRING },
  number = { argumentType: A.NUMBER },
  one = { ...number, defaultValue: 1 };
class Precise extends FunctionPlugin {
  static implementedFunctions: any = {
    ASC: { method: "asc", parameters: [text] },
    JIS: { method: "jis", parameters: [text] },
    DBCS: { method: "dbcs", parameters: [text] },
    "ERF.PRECISE": { method: "erf", parameters: [number] },
    "ERFC.PRECISE": { method: "erfc", parameters: [number] },
    RANDARRAY: {
      method: "random",
      parameters: [
        one,
        one,
        { ...number, defaultValue: 0 },
        one,
        { argumentType: A.BOOLEAN, defaultValue: false },
      ],
      isVolatile: true,
      vectorizationForbidden: true,
    },
  };
  asc(ast, state) {
    return this.runFunction(ast.args, state, this.metadata("ASC"), shorten);
  }
  jis(ast, state) {
    return this.runFunction(ast.args, state, this.metadata("JIS"), widen);
  }
  dbcs(ast, state) {
    return this.runFunction(ast.args, state, this.metadata("DBCS"), widen);
  }
  erf(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("ERF.PRECISE"),
      (x) => errorIntegral(x, false),
    );
  }
  erfc(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("ERFC.PRECISE"),
      (x) => errorIntegral(x, true),
    );
  }
  random(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("RANDARRAY"),
      (rows, cols, min, max, whole) => {
        if (
          !Number.isInteger(rows) ||
          !Number.isInteger(cols) ||
          rows < 1 ||
          cols < 1 ||
          rows * cols > 100000 ||
          min > max
        )
          return new CellError(ErrorType.VALUE);
        const lo = Math.ceil(min),
          hi = Math.floor(max);
        if (
          whole &&
          (lo > hi || !Number.isSafeInteger(lo) || !Number.isSafeInteger(hi))
        )
          return new CellError(ErrorType.NUM);
        const draw = () => {
          const u = Math.random();
          if (whole) return Math.min(hi, lo + Math.floor(u * (hi - lo + 1)));
          return min === max
            ? min
            : min < 0 && max > 0
              ? min * (1 - u) + max * u
              : min + (max - min) * u;
        };
        return SimpleRangeValue.onlyValues(
          Array.from({ length: rows }, () =>
            Array.from({ length: cols }, draw),
          ),
        );
      },
    );
  }
}
HyperFormula.registerFunctionPlugin(Precise, {
  enGB: Object.fromEntries(
    Object.keys(Precise.implementedFunctions).map((k) => [k, k]),
  ),
});

// HyperFormula accepts lowercase e only. Keep the original workbook formula
// for display and export, including quoted strings and named references.
export function exponentSyntax(formula: string) {
  if (!/E[+-]?\d/.test(formula)) return formula;
  return formula.replace(
    /"(?:""|[^"])*"|'(?:''|[^'])*'|\[[^\]]*\]|(?<![\p{L}\p{N}_.\\])(?:\d+\.?\d*|\.\d+)E[+-]?\d+(?![\p{L}\p{N}_.!])/gu,
    (token) => (/^[.\d]/.test(token) ? token.replace("E", "e") : token),
  );
}
