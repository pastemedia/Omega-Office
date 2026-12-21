import { wildcard } from "./wildcard";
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
  number = { argumentType: A.NUMBER },
  str = { argumentType: A.STRING },
  any = { argumentType: A.ANY };
const bad = () => new CellError(ErrorType.VALUE);
const missing = () => new CellError(ErrorType.NA);
const arrays = [
  "WRAPROWS",
  "WRAPCOLS",
  "EXPAND",
  "TAKE",
  "DROP",
  "CHOOSEROWS",
  "CHOOSECOLS",
  "HSTACK",
  "VSTACK",
];
const integer = (ast) =>
  ast?.type === "NUMBER"
    ? ast.value
    : ast?.type === "MINUS_UNARY"
      ? -integer(ast.value)
      : NaN;
function dimensions(name, sizes, args) {
  if (!sizes.length) return null;
  const { width: w, height: h } = sizes[0];
  if (name.startsWith("WRAP")) {
    if (w > 1 && h > 1) return null;
    const count = args[0],
      other = Math.ceil((w * h) / count);
    return name === "WRAPROWS" ? [count, other] : [other, count];
  }
  if (name === "EXPAND") {
    const [height, width = w] = args;
    return width < w || height < h ? null : [width, height];
  }
  if (name === "HSTACK" || name === "VSTACK") {
    const vertical = name === "VSTACK";
    return sizes.reduce(
      ([x, y], s) =>
        vertical
          ? [Math.max(x, s.width), y + s.height]
          : [x + s.width, Math.max(y, s.height)],
      [0, 0],
    );
  }
  if (name === "CHOOSEROWS") return [w, args.length];
  if (name === "CHOOSECOLS") return [args.length, h];
  const length = (n, k) =>
    k == null
      ? n
      : name === "TAKE"
        ? Math.min(n, Math.abs(k))
        : Math.max(0, n - Math.abs(k));
  return [length(w, args[1]), length(h, args[0])];
}
class Modern extends FunctionPlugin {
  static implementedFunctions: any = {
    ...Object.fromEntries(
      arrays.map((name) => [
        name,
        {
          method: "array",
          sizeOfResultArrayMethod: "size",
          vectorizationForbidden: true,
          ...(name.startsWith("WRAP")
            ? {
                parameters: [
                  range,
                  number,
                  { argumentType: A.SCALAR, optionalArg: true },
                ],
              }
            : name === "EXPAND"
              ? {
                  parameters: [
                    range,
                    number,
                    { ...number, optionalArg: true },
                    { argumentType: A.SCALAR, optionalArg: true },
                  ],
                }
              : name.endsWith("STACK")
                ? { parameters: [range], repeatLastArgs: 1 }
                : name.startsWith("CHOOSE")
                  ? { parameters: [range, number], repeatLastArgs: 1 }
                  : {
                      parameters: [
                        range,
                        number,
                        { ...number, optionalArg: true },
                      ],
                    }),
        },
      ]),
    ),
    CONCAT: {
      method: "concat",
      parameters: [any],
      repeatLastArgs: 1,
      vectorizationForbidden: true,
    },
    ...Object.fromEntries(
      ["TEXTBEFORE", "TEXTAFTER"].map((name) => [
        name,
        {
          method: "textPart",
          parameters: [
            str,
            str,
            { ...number, defaultValue: 1 },
            { ...number, defaultValue: 0 },
            { ...number, defaultValue: 0 },
            { ...any, optionalArg: true },
          ],
        },
      ]),
    ),
    XMATCH: {
      method: "matchIndex",
      parameters: [
        { argumentType: A.SCALAR },
        range,
        { ...number, defaultValue: 0 },
        { ...number, defaultValue: 1 },
      ],
    },
  };
  size(ast, state) {
    const name = ast.procedureName;
    const sizes = (
      name.endsWith("STACK") ? ast.args : ast.args.slice(0, 1)
    ).map((a) => this.arraySizeForAst(a, state));
    const dims = dimensions(name, sizes, ast.args.slice(1).map(integer));
    if (
      !dims ||
      !dims.every((v) => Number.isInteger(v) && v > 0) ||
      dims[0] * dims[1] > 100000
    )
      return ArraySize.error();
    return new ArraySize(dims[0], dims[1]);
  }
  array(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(ast.args, state, this.metadata(name), (...args) => {
      const ranges = name.endsWith("STACK") ? args : [args[0]];
      if (ranges.some((r) => r.width() * r.height() > 100000)) return bad();
      const r = args[0],
        data = r.data,
        nums = args.slice(1);
      if (name === "EXPAND" || name.startsWith("WRAP")) {
        const dims = dimensions(
          name,
          [{ width: r.width(), height: r.height() }],
          nums,
        );
        if (
          !dims ||
          !dims.every((d) => Number.isInteger(d) && d > 0) ||
          dims[0] * dims[1] > 100000
        )
          return bad();
        const [w, h] = dims,
          pad = args[name === "EXPAND" ? 3 : 2] ?? missing();
        const vector = data.flat();
        return SimpleRangeValue.onlyValues(
          Array.from({ length: h }, (_, y) =>
            Array.from({ length: w }, (_, x) => {
              const v =
                name === "EXPAND"
                  ? data[y]?.[x]
                  : vector[name === "WRAPROWS" ? y * w + x : x * h + y];
              return v === EmptyValue ? 0 : (v ?? pad);
            }),
          ),
        );
      }
      if (ranges === args) {
        const [w, h] = dimensions(
          name,
          ranges.map((t) => ({ width: t.width(), height: t.height() })),
          [],
        );
        if (w * h > 100000) return bad();
        const rows = Array.from({ length: h }, () =>
          Array.from({ length: w }, () => missing() as any),
        );
        let x = 0,
          y = 0;
        for (const t of ranges) {
          t.data.forEach((row, j) =>
            row.forEach(
              (v, i) => (rows[y + j][x + i] = v === EmptyValue ? 0 : v),
            ),
          );
          if (name === "HSTACK") x += t.width();
          else y += t.height();
        }
        return SimpleRangeValue.onlyValues(rows);
      }
      if (nums.some((k) => k != null && !Number.isInteger(k))) return bad();
      function indices(n, rows) {
        const all = Array.from({ length: n }, (_, i) => i);
        if (name.startsWith("CHOOSE"))
          return (name === "CHOOSEROWS") === rows
            ? nums.map((k) => (k < 0 ? n + k : k - 1))
            : all;
        const k = nums[rows ? 0 : 1];
        if (k == null) return all;
        return name === "TAKE"
          ? k < 0
            ? all.slice(k)
            : all.slice(0, k)
          : k < 0
            ? all.slice(0, k)
            : all.slice(k);
      }
      const ys = indices(r.height(), true),
        xs = indices(r.width(), false);
      if (
        !ys.length ||
        !xs.length ||
        xs.length * ys.length > 100000 ||
        ys.some((i) => !data[i]) ||
        xs.some((i) => i < 0 || i >= r.width())
      )
        return bad();
      return SimpleRangeValue.onlyValues(
        ys.map((y) =>
          xs.map((x) => (data[y][x] === EmptyValue ? 0 : data[y][x])),
        ),
      );
    });
  }
  concat(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("CONCAT"),
      (...args) => {
        let out = "";
        for (const r of args) {
          if (r instanceof SimpleRangeValue && r.width() * r.height() > 100000)
            return bad();
          for (const v of r instanceof SimpleRangeValue
            ? r.valuesFromTopLeftCorner()
            : [r]) {
            if (v instanceof CellError) return v;
            if (v !== EmptyValue)
              out +=
                typeof v === "boolean" ? String(v).toUpperCase() : String(v);
            if (out.length > 32767) return bad();
          }
        }
        return out;
      },
    );
  }
  textPart(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata(ast.procedureName),
      (text, delim, n, mode, end, fallback) => {
        if (
          !Number.isInteger(n) ||
          !n ||
          ![0, 1].includes(mode) ||
          ![0, 1].includes(end)
        )
          return bad();
        const before = ast.procedureName === "TEXTBEFORE";
        if (!delim) return before === n > 0 ? "" : text;
        const s = mode ? text.toLowerCase() : text,
          d = mode ? delim.toLowerCase() : delim;
        let at = n > 0 ? 0 : s.length;
        for (let i = 0; i < Math.abs(n); i++) {
          const pos =
            n > 0
              ? s.indexOf(d, at)
              : at < d.length
                ? -1
                : s.lastIndexOf(d, at - d.length);
          if (pos < 0) {
            if (end && i === Math.abs(n) - 1)
              return before === n > 0 ? text : "";
            return fallback ?? missing();
          }
          if (i === Math.abs(n) - 1)
            return before ? text.slice(0, pos) : text.slice(pos + d.length);
          at = n > 0 ? pos + d.length : pos;
        }
      },
    );
  }
  matchIndex(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("XMATCH"),
      (needle, r, mode, order) => {
        if (
          Math.min(r.width(), r.height()) !== 1 ||
          ![-1, 0, 1, 2].includes(mode) ||
          (mode === 2 && Math.abs(order) === 2) ||
          ![1, -1, 2, -2].includes(order) ||
          r.height() * r.width() > 100000
        )
          return bad();
        const norm = (v) => (typeof v === "string" ? v.toLowerCase() : v);
        const key = norm(needle),
          values = r.valuesFromTopLeftCorner();
        if (mode === 2 && typeof key === "string") {
          let remaining = 2000000;
          const limit = bad();
          const matches = wildcard(key, () => {
            if (--remaining < 0) throw limit;
          });
          try {
            for (let j = 0; j < values.length; j++) {
              const i = order === -1 ? values.length - 1 - j : j;
              const item = values[i];
              if (item instanceof CellError) return item;
              if (typeof item === "string" && matches(norm(item))) return i + 1;
            }
          } catch (error) {
            if (error === limit) return limit;
            throw error;
          }
          return missing();
        }
        // Sorted search modes require ascending (2) or descending (-2) input.
        // Fall back to a scan if keys of different types impede comparison.
        if (Math.abs(order) === 2) {
          let lo = 0,
            hi = values.length - 1,
            nearest = -1;
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2),
              v = norm(values[mid]);
            if (typeof v !== typeof key) break;
            if (v === key) return mid + 1;
            if ((mode === 1 && v > key) || (mode === -1 && v < key))
              nearest = mid;
            if (v < key === (order === 2)) lo = mid + 1;
            else hi = mid - 1;
          }
          if (lo > hi) return nearest < 0 ? missing() : nearest + 1;
        }
        let best = -1;
        for (let j = 0; j < values.length; j++) {
          const i = order === -1 ? values.length - 1 - j : j,
            v = norm(values[i]);
          if (v instanceof CellError) return v;
          if (v === key) return i + 1;
          if (typeof v !== typeof key) continue;
          if (mode === 1 && v > key && (best < 0 || v < norm(values[best])))
            best = i;
          if (mode === -1 && v < key && (best < 0 || v > norm(values[best])))
            best = i;
        }
        return best < 0 ? missing() : best + 1;
      },
    );
  }
}
HyperFormula.registerFunctionPlugin(Modern, {
  enGB: Object.fromEntries(
    Object.keys(Modern.implementedFunctions).map((k) => [k, k]),
  ),
});
