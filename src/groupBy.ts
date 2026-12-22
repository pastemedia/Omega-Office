import {
  HyperFormula,
  FunctionPlugin,
  SimpleRangeValue,
  CellError,
  ErrorType,
  EmptyValue,
  FunctionArgumentType as A,
} from "hyperformula";
const bad = () => new CellError(ErrorType.VALUE);
const collator = new Intl.Collator("en", { sensitivity: "accent" });
function raw(x: any) {
  return typeof x?.val === "number" ? x.val : x;
}
function compare(a, b) {
  a = raw(a);
  b = raw(b);
  if (a === b) return 0;
  const rank = (x) =>
    x === EmptyValue
      ? 3
      : typeof x === "number"
        ? 0
        : typeof x === "string"
          ? 1
          : 2;
  return (
    rank(a) - rank(b) ||
    (typeof a === "string" ? collator.compare(a, b) : Number(a) - Number(b))
  );
}
function aggregate(data: any[], fn: string) {
  if (fn === "COUNTA") return data.filter((x) => x !== EmptyValue).length;
  const nums = data.map(raw).filter((x) => typeof x === "number");
  if (fn === "COUNT") return nums.length;
  const error = data.find((x) => x instanceof CellError);
  if (error) return error;
  const n = nums.length;
  switch (fn) {
    case "SUM":
      return nums.reduce((a, b) => a + b, 0);
    case "PRODUCT":
      return n ? nums.reduce((a, b) => a * b, 1) : 0;
    case "MIN":
      return n ? nums.reduce((a, b) => Math.min(a, b)) : 0;
    case "MAX":
      return n ? nums.reduce((a, b) => Math.max(a, b)) : 0;
    case "AVERAGE":
      return n
        ? nums.reduce((a, b) => a + b, 0) / n
        : new CellError(ErrorType.DIV_BY_ZERO);
    case "MEDIAN":
      if (!n) return new CellError(ErrorType.NUM);
      nums.sort((a, b) => a - b);
      return (nums[Math.floor((n - 1) / 2)] + nums[Math.floor(n / 2)]) / 2;
    case "STDEV.S":
    case "STDEV.P":
    case "VAR.S":
    case "VAR.P": {
      const divisor = n - Number(fn.endsWith(".S"));
      if (divisor <= 0) return new CellError(ErrorType.DIV_BY_ZERO);
      const mean = nums.reduce((a, b) => a + b, 0) / n;
      const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / divisor;
      return fn.startsWith("VAR") ? variance : Math.sqrt(variance);
    }
    default:
      return bad();
  }
}
const any = { argumentType: A.ANY };
const implementation = {
  method: "summary",
  parameters: [any, any, any],
  repeatLastArgs: 1,
  vectorizationForbidden: true,
};
class GroupBy extends FunctionPlugin {
  static implementedFunctions: any = {
    GROUPBY: implementation,
    PIVOTBY: implementation,
  };
  summary(ast, state) {
    const pivot = ast.procedureName === "PIVOTBY";
    const slot = pivot ? 3 : 2;
    if (ast.args.length <= slot || ast.args.length > (pivot ? 11 : 8))
      return bad();
    const args = ast.args.map((node) =>
      node.type === "EMPTY"
        ? undefined
        : this.evaluateAst(node, { ...state, arraysFlag: true }),
    );
    const fn = args[slot];
    if (typeof fn !== "string") return bad();
    const ranges = args.slice(0, slot);
    if (
      ranges.some(
        (r) =>
          !(r instanceof SimpleRangeValue) ||
          r.width() * r.height() > 100000 ||
          r.height() !== ranges[0].height(),
      )
    )
      return bad();
    const rows = ranges[0],
      values = ranges.at(-1),
      cols = pivot ? ranges[1] : null;
    const height = rows.height(),
      rw = rows.width(),
      vw = values.width();
    if (pivot && (cols.width() !== 1 || vw !== 1)) return bad();
    const option = (i: number, fallback: number) =>
      raw(args[slot + i] ?? fallback);
    const headers = option(1, -1),
      depth = option(2, 1),
      sort = option(3, 1);
    const colDepth = pivot ? option(4, 1) : 0,
      colSort = pivot ? option(5, 1) : 1;
    const filter = args[slot + (pivot ? 6 : 4)];
    if (
      ![-1, 0, 1, 2, 3].includes(headers) ||
      ![depth, colDepth].every((n) => [-1, 0, 1].includes(n)) ||
      !Number.isInteger(sort) ||
      !sort ||
      Math.abs(sort) > rw + (pivot ? 0 : vw) ||
      ![1, -1].includes(colSort) ||
      (!pivot && ![0, 1].includes(option(5, 0))) ||
      (pivot && option(7, 0) !== 0)
    )
      return bad();
    if (
      filter !== undefined &&
      (!(filter instanceof SimpleRangeValue) ||
        filter.height() !== height ||
        filter.width() !== 1)
    )
      return bad();
    const skip =
      headers === -1
        ? typeof values.data[0][0] === "string" &&
          typeof raw(values.data[1]?.[0]) === "number"
        : !!(headers & 1);
    const show = headers >= 2;
    const rowGroups = new Map<string, number[]>(),
      colGroups = new Map<string, number[]>();
    const selected: number[] = [];
    const colKeys: string[] = [];
    function group(map: Map<string, number[]>, fields: any[], i: number) {
      const key = JSON.stringify(
        fields.map((v) =>
          typeof v === "string"
            ? v.normalize().toUpperCase()
            : v === EmptyValue
              ? null
              : raw(v),
        ),
      );
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(i);
      return key;
    }
    for (let i = Number(skip); i < height; i++) {
      if (filter) {
        const flag = raw(filter.data[i][0]);
        if (flag instanceof CellError) return flag;
        if (!flag || flag === EmptyValue) continue;
      }
      const error = [...rows.data[i], ...(cols?.data[i] ?? [])].find(
        (v) => v instanceof CellError,
      );
      if (error) return error;
      group(rowGroups, rows.data[i], i);
      if (pivot) colKeys[i] = group(colGroups, cols.data[i], i);
      selected.push(i);
    }
    const width = rw + (pivot ? colGroups.size + Number(!!colDepth) : vw);
    if (
      !selected.length ||
      width > 16384 ||
      width *
        (rowGroups.size + Number(!!depth) + Number(show) + Number(pivot)) >
        100000
    )
      return bad();
    const columns = [...colGroups.keys()].sort(
      (a, b) =>
        colSort *
        compare(
          cols.data[colGroups.get(a)[0]][0],
          cols.data[colGroups.get(b)[0]][0],
        ),
    );
    const label = (v) => (v === EmptyValue ? 0 : v);
    const withTotal = (items: any[], value: any, d: number) =>
      d < 0 ? [value, ...items] : d > 0 ? [...items, value] : items;
    function line(ids: number[], total = false) {
      const keys = total
        ? ["Total", ...Array(rw - 1).fill("")]
        : rows.data[ids[0]].map(label);
      if (!pivot)
        return keys.concat(
          Array.from({ length: vw }, (_, j) =>
            aggregate(
              ids.map((i) => values.data[i][j]),
              fn,
            ),
          ),
        );
      const buckets = new Map<string, any[]>();
      for (const i of ids) {
        const k = colKeys[i];
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(values.data[i][0]);
      }
      const cells = columns.map((k) =>
        buckets.has(k) ? aggregate(buckets.get(k), fn) : "",
      );
      return keys.concat(
        withTotal(
          cells,
          aggregate(
            ids.map((i) => values.data[i][0]),
            fn,
          ),
          colDepth,
        ),
      );
    }
    let result = [...rowGroups.values()].map((ids) => line(ids));
    const by = Math.abs(sort) - 1;
    result.sort((a, b) => {
      const diff = Math.sign(sort) * compare(a[by], b[by]);
      if (diff) return diff;
      for (let i = 0; i < rw; i++) {
        const d = compare(a[i], b[i]);
        if (d) return d;
      }
      return 0;
    });
    if (depth) result = withTotal(result, line(selected, true), depth);
    const rowHead = skip
      ? rows.data[0].map(label)
      : Array.from({ length: rw }, (_, i) => "Row" + (i + 1));
    if (pivot) {
      result.unshift([
        ...(show ? rowHead : Array(rw).fill("")),
        ...withTotal(
          columns.map((k) => label(cols.data[colGroups.get(k)[0]][0])),
          "Total",
          colDepth,
        ),
      ]);
    } else if (show)
      result.unshift([
        ...rowHead,
        ...(skip
          ? values.data[0].map(label)
          : Array.from({ length: vw }, (_, i) => "Value" + (i + 1))),
      ]);
    return SimpleRangeValue.onlyValues(result);
  }
}
HyperFormula.registerFunctionPlugin(GroupBy, {
  enGB: { GROUPBY: "GROUPBY", PIVOTBY: "PIVOTBY" },
});
