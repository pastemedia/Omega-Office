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
type Band = { labels: any[]; ids: number[] };
const label = (v) => (v === EmptyValue ? 0 : v);
const normalized = (v) =>
  typeof v === "string"
    ? v.normalize().toUpperCase()
    : v === EmptyValue
      ? null
      : raw(v);

// Retain source row indices at every level. An average or median of the
// child summaries is generally not the statistic for their parent.
function axis(
  source: SimpleRangeValue,
  ids: number[],
  depth: number,
  sort: number,
  limit: number,
): Band[] | null {
  const size = source.width(),
    nested = Math.abs(depth) === 2;
  if (nested && size > 32) return null;
  const result: Band[] = [];
  function visit(members: number[], level: number): boolean {
    const labels = source.data[members[0]].slice(0, level).map(label);
    const leaf = level === size;
    const output = leaf || depth !== 0;
    if (output && result.length >= limit) return false;
    if (!leaf) labels.push("Total", ...Array(size - level - 1).fill(""));
    const band = { labels, ids: members };
    if (leaf || depth < 0) result.push(band);
    if (leaf) return true;
    const groups = new Map<string, number[]>();
    for (const id of members) {
      const row = source.data[id];
      const key = JSON.stringify(
        nested ? normalized(row[level]) : row.map(normalized),
      );
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(id);
    }
    const by = nested ? level : Math.abs(sort) - 1;
    const direction = Math.abs(sort) - 1 === by ? Math.sign(sort) : 1;
    const sorted = [...groups.values()];
    if (by < size)
      sorted.sort((a, b) => {
        const x = source.data[a[0]],
          y = source.data[b[0]];
        const diff = direction * compare(x[by], y[by]);
        if (diff || nested) return diff;
        for (let i = 0; i < size; i++) {
          const d = compare(x[i], y[i]);
          if (d) return d;
        }
        return 0;
      });
    for (const group of sorted)
      if (!visit(group, nested ? level + 1 : size)) return false;
    if (depth > 0) result.push(band);
    return result.length <= limit;
  }
  return visit(ids, 0) ? result : null;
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
    const cw = cols?.width() ?? 0;
    if (pivot && vw !== 1) return bad();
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
      ![depth, colDepth].every((n) => [-2, -1, 0, 1, 2].includes(n)) ||
      (Math.abs(depth) === 2 &&
        (rw < 2 || (!pivot && option(5, 0) !== 0) || Math.abs(sort) > rw)) ||
      (Math.abs(colDepth) === 2 && cw < 2) ||
      !Number.isInteger(sort) ||
      !sort ||
      Math.abs(sort) > rw + (pivot ? 0 : vw) ||
      (pivot &&
        (!Number.isInteger(colSort) || !colSort || Math.abs(colSort) > cw)) ||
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
    const selected: number[] = [];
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
      selected.push(i);
    }
    if (!selected.length) return bad();
    const columns = pivot
      ? axis(cols, selected, colDepth, colSort, 16384 - rw)
      : [];
    if (!columns) return bad();
    const width = rw + (pivot ? columns.length : vw);
    if (width > 16384) return bad();
    const bands = axis(
      rows,
      selected,
      depth,
      sort,
      Math.floor(100000 / width) - (pivot ? cw : Number(show)),
    );
    if (!bands) return bad();
    const rowHead = skip
      ? rows.data[0].map(label)
      : Array.from({ length: rw }, (_, i) => "Row" + (i + 1));
    const result: any[][] = [];
    if (pivot) {
      const membership = Array.from({ length: height }, () => [] as number[]);
      columns.forEach(({ ids }, j) => {
        for (const id of ids) membership[id].push(j);
      });
      for (let i = 0; i < cw; i++) {
        result.push([
          ...(show && i === cw - 1 ? rowHead : Array(rw).fill("")),
          ...columns.map((col) => col.labels[i]),
        ]);
      }
      for (const { labels, ids } of bands) {
        const buckets = columns.map(() => [] as any[]);
        for (const id of ids) {
          for (const j of membership[id]) buckets[j].push(values.data[id][0]);
        }
        result.push(
          labels.concat(
            buckets.map((bucket) =>
              bucket.length ? aggregate(bucket, fn) : "",
            ),
          ),
        );
      }
    } else {
      if (show)
        result.push([
          ...rowHead,
          ...(skip
            ? values.data[0].map(label)
            : Array.from({ length: vw }, (_, i) => "Value" + (i + 1))),
        ]);
      const lines = bands.map(({ labels, ids }) =>
        labels.concat(
          Array.from({ length: vw }, (_, j) =>
            aggregate(
              ids.map((i) => values.data[i][j]),
              fn,
            ),
          ),
        ),
      );
      if (Math.abs(sort) > rw) {
        const by = Math.abs(sort) - 1;
        const total =
          depth > 0 ? lines.pop() : depth < 0 ? lines.shift() : null;
        lines.sort((a, b) => {
          const diff = Math.sign(sort) * compare(a[by], b[by]);
          if (diff) return diff;
          for (let i = 0; i < rw; i++) {
            const d = compare(a[i], b[i]);
            if (d) return d;
          }
          return 0;
        });
        if (total) depth > 0 ? lines.push(total) : lines.unshift(total);
      }
      for (const line of lines) result.push(line);
    }
    return SimpleRangeValue.onlyValues(result);
  }
}
HyperFormula.registerFunctionPlugin(GroupBy, {
  enGB: { GROUPBY: "GROUPBY", PIVOTBY: "PIVOTBY" },
});
