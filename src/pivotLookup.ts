import {
  CellError,
  ErrorType,
  FunctionArgumentType as A,
  FunctionPlugin,
  HyperFormula,
} from "hyperformula";
import { column, letter, rowNum } from "./coordinates";
import { pivotValues } from "./pivotConfig";
import { subtotalSources } from "./subtotal";

const key = (v: any) => String(v ?? "").toLowerCase();
const ref = () => new CellError(ErrorType.REF);
function add(index: Map<string, number>, label: any, position: number) {
  const name = key(label);
  if (name) index.set(name, index.has(name) ? -1 : position);
}
// Index the visible report snapshot. Looking at source records here would
// bypass slicers and silently mix refreshed and unrefreshed values.
function layout(sheet, view?) {
  const cfg = view ? view.config : sheet.pivot;
  if (
    !cfg ||
    cfg.secondary >= 0 ||
    !Number.isInteger(cfg.row) ||
    cfg.row < 0 ||
    cfg.row >= 16384 ||
    !Number.isInteger(cfg.column) ||
    cfg.column < -1 ||
    cfg.column >= 16384
  )
    return;
  const measures = pivotValues(cfg),
    stride = measures.length;
  let x = 0,
    y = 0,
    right = 0,
    bottom = 0,
    first = 1;
  const cells = sheet.cells;
  const read = (col, row) => cells[letter(col) + (row + 1)];
  if (view) {
    const r = view.lookup;
    if (
      !r ||
      ![r.x, r.y, r.right, r.bottom, r.first].every(Number.isSafeInteger)
    )
      return;
    ({ x, y, right, bottom, first } = r);
    if (
      x < 0 ||
      y < 0 ||
      right >= 16384 ||
      bottom >= 1048576 ||
      first < 1 ||
      first > 32 ||
      right <= x ||
      bottom < y + first ||
      (bottom - y + 1) * (right - x + 1) > 500000
    )
      return;
  } else {
    while (right < 16383 && read(right + 1, 0) != null) right++;
    while (bottom < 250001 && read(0, bottom + 1) != null) bottom++;
  }
  const start = y + first,
    last = bottom - Number(!!cfg.totals);
  if (last < start || right <= x || (right - x) % stride) return;
  const rows = new Map<string, number>(),
    cols = new Map<string, number>();
  for (let i = start; i <= last; i++) add(rows, read(x, i), i);
  if (cfg.column >= 0) {
    if (view && first < (stride > 1 ? 3 : 2)) return;
    const end = view?.lookup.rowTotals ? right - stride : right;
    if (end <= x) return;
    for (let i = x + 1; i <= end; i += stride) {
      let label = read(i, start - (view && stride > 1 ? 2 : 1));
      if (!view && stride > 1) {
        const suffix = " · " + measures[0].op + " of ";
        const at = String(label).lastIndexOf(suffix);
        if (at < 0) return;
        label = String(label).slice(0, at);
      }
      add(cols, label, i);
    }
  } else if (right - x !== stride) return;
  return { cfg, measures, rows, cols, read, x, y, right, bottom, view };
}
const indexes = new WeakMap<object, ReturnType<typeof layout>[]>();
function lookup(sheets, anchor, field, args) {
  const sheet = sheets?.[anchor.sheet];
  if (!sheet) return ref();
  let reports = indexes.get(sheet);
  if (!reports) {
    reports = sheet.pivot
      ? [layout(sheet)]
      : (sheet.nativeViews ?? []).map((v) => layout(sheet, v));
    indexes.set(sheet, reports);
  }
  const hits = reports.filter(
    (r) =>
      r &&
      r.x <= anchor.col &&
      anchor.col <= r.right &&
      r.y <= anchor.row &&
      anchor.row <= r.bottom,
  );
  if (hits.length !== 1) return ref();
  const { cfg, measures, rows, cols, read, x, right, bottom, view } = hits[0];
  const src = sheets.find((s) => s.name === cfg.source);
  const header = (n: number) => {
    const addr = letter(n) + ((cfg.bounds?.top ?? 0) + 1);
    return view
      ? view.headers.find((pair) => pair[0] === addr)?.[1]
      : src?.cells[addr];
  };
  const matches = measures.flatMap((m, i) => {
    const title = header(m.value);
    return title &&
      [title, m.op + " of " + title, view?.lookup.captions?.[i]].some(
        (v) => v && key(v) === key(field),
      )
      ? [i]
      : [];
  });
  if (matches.length !== 1) return ref();
  let row = cfg.totals ? bottom : -1,
    col =
      cfg.column < 0
        ? x + 1
        : view?.lookup.rowTotals
          ? right - measures.length + 1
          : -1;
  const used = new Set();
  for (let i = 0; i < args.length; i += 2) {
    const name = key(args[i]),
      item = key(args[i + 1]);
    if (!name || used.has(name)) return ref();
    used.add(name);
    const isRow = name === key(header(cfg.row)),
      isColumn = cfg.column >= 0 && name === key(header(cfg.column));
    if (isRow === isColumn) return ref();
    if (isRow) row = rows.get(item) ?? -1;
    else col = cols.get(item) ?? -1;
  }
  if (row < 0 || col < 0) return ref();
  const result = read(col + matches[0], row);
  return result == null || result === ""
    ? 0
    : typeof result === "number" && Number.isFinite(result)
      ? result
      : ref();
}
class PivotLookup extends FunctionPlugin {
  static implementedFunctions: any = {
    GETPIVOTDATA: {
      method: "pivot",
      parameters: [
        { argumentType: A.STRING },
        { argumentType: A.ANY },
        { argumentType: A.STRING },
        { argumentType: A.SCALAR },
      ],
      repeatLastArgs: 2,
      isVolatile: true,
      vectorizationForbidden: true,
    },
  };
  pivot(ast, state) {
    const args = ast.args;
    if (
      args.length < 2 ||
      args.length > 254 ||
      args.length % 2 ||
      args[1].type !== "CELL_REFERENCE"
    )
      return ref();
    const anchor = args[1].reference.toSimpleCellAddress(state.formulaAddress);
    const values = [];
    for (let i = 0; i < args.length; i++) {
      if (i === 1) continue;
      const value = this.coerceToType(
        this.evaluateAst(args[i], state),
        { argumentType: i % 2 ? A.SCALAR : A.STRING },
        state,
      );
      if (value instanceof CellError) return value;
      values.push(value);
    }
    try {
      return lookup(
        this.dependencyGraph[subtotalSources],
        anchor,
        values[0],
        values.slice(1),
      );
    } catch {
      return ref();
    }
  }
}
HyperFormula.registerFunctionPlugin(PivotLookup, {
  enGB: { GETPIVOTDATA: "GETPIVOTDATA" },
});

// Native export appends real Excel tables on separate sheets. Rewrite
// only direct sheet-qualified pivot anchors, leaving other references alone.
export function nativeAnchors(
  formula: string,
  targets: Map<string, { name: string; sheet: any }>,
) {
  if (!/GETPIVOTDATA\s*\(/i.test(formula)) return formula;
  return formula.replace(
    /"(?:""|[^"])*"|'(?:''|[^'])*'|\bGETPIVOTDATA\s*\(\s*(?:"(?:""|[^"])*"|(?:'(?:''|[^'])*'!|[\p{L}_][\p{L}\p{N}_.]*!)?\$?[a-z]{1,3}\$?\d+)\s*,\s*('(?:''|[^'])*'|[\p{L}_][\p{L}\p{N}_.]*)!\$?[a-z]{1,3}\$?\d+(?=\s*[,\)])/giu,
    (part, name) => {
      if (!name) return part;
      const plain = name.startsWith("'")
        ? name.slice(1, -1).replaceAll("''", "'")
        : name;
      const target = targets.get(key(plain));
      if (!target) return part;
      const addr = part
        .slice(part.lastIndexOf("!") + 1)
        .replaceAll("$", "")
        .toUpperCase();
      // Do not turn a broken reference outside the report into a valid one.
      const cells = target.sheet.cells;
      if (
        cells[letter(column(addr)) + "1"] == null ||
        cells["A" + rowNum(addr)] == null
      )
        return part;
      return (
        part.slice(0, part.lastIndexOf(name + "!")) +
        "'" +
        target.name +
        "'!$A$1"
      );
    },
  );
}
