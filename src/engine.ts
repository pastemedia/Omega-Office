import "./statistics";
import "./modern";
import {
  HyperFormula as HF,
  AlwaysSparse,
  FunctionPlugin,
  FunctionArgumentType as A,
  SimpleRangeValue,
  ArraySize,
  EmptyValue,
  CellError,
  ErrorType,
} from "hyperformula";
import { column, rowNum, letter } from "./coordinates";
const num = { argumentType: A.NUMBER, defaultValue: 1 },
  range = { argumentType: A.RANGE };
const invalid = () => new CellError(ErrorType.VALUE);
class Functions extends FunctionPlugin {
  static implementedFunctions: any = {
    UNIQUE: {
      method: "unique",
      parameters: [
        range,
        { argumentType: A.BOOLEAN, defaultValue: false },
        { argumentType: A.BOOLEAN, defaultValue: false },
      ],
      sizeOfResultArrayMethod: "source",
    },
    SORT: {
      method: "sort",
      parameters: [range, num, num],
      sizeOfResultArrayMethod: "source",
    },
    SEQUENCE: {
      method: "sequence",
      parameters: [num, num, num, num],
      sizeOfResultArrayMethod: "shape",
    },
    TEXTJOIN: {
      method: "join",
      parameters: [
        { argumentType: A.STRING },
        { argumentType: A.BOOLEAN },
        { argumentType: A.ANY },
      ],
      repeatLastArgs: 1,
      vectorizationForbidden: true,
    },
  };
  source(ast, state) {
    if (!ast.args.length) return ArraySize.error();
    const size = this.arraySizeForAst(ast.args[0], state);
    return size.width * size.height > 100000
      ? ArraySize.error()
      : new ArraySize(size.width, size.height);
  }
  shape(ast) {
    const [h, w] = [0, 1].map((i) => ast.args[i]?.value ?? 1);
    return Number.isInteger(w) &&
      Number.isInteger(h) &&
      w * h <= 100000 &&
      w > 0 &&
      h > 0
      ? new ArraySize(w, h)
      : ArraySize.error();
  }
  unique(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("UNIQUE"),
      (r, cols, once) => {
        if (r.width() * r.height() > 100000) return invalid();
        const transpose = (rows) =>
          rows[0]?.map((_, i) => rows.map((row) => row[i])) || [];
        const records = cols ? transpose(r.data) : r.data;
        const map = new Map<string, any>();
        for (const row of records) {
          const key = JSON.stringify(row).toLowerCase();
          if (!map.has(key)) map.set(key, row);
          else if (once) map.set(key, null);
        }
        const rows = Array.from(map.values()).filter(Boolean);
        return rows.length
          ? SimpleRangeValue.onlyValues(cols ? transpose(rows) : rows)
          : invalid();
      },
    );
  }
  sort(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("SORT"),
      (r, i, order) => {
        if (
          !Number.isInteger(i) ||
          i < 1 ||
          i > r.width() ||
          Math.abs(order) !== 1 ||
          r.width() * r.height() > 100000
        )
          return invalid();
        const collator = new Intl.Collator(undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return SimpleRangeValue.onlyValues(
          [...r.data].sort(
            (a, b) =>
              order *
              (typeof a[i - 1] === "number" && typeof b[i - 1] === "number"
                ? a[i - 1] - b[i - 1]
                : collator.compare(String(a[i - 1]), String(b[i - 1]))),
          ),
        );
      },
    );
  }
  sequence(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("SEQUENCE"),
      (h, w, start, step) => {
        if (
          [h, w].some((n) => !Number.isInteger(n) || n < 1) ||
          h * w > 100000 ||
          ast.args.slice(0, 2).some((a) => a.type !== "NUMBER")
        )
          return invalid();
        return SimpleRangeValue.onlyValues(
          Array.from({ length: h }, (_, y) =>
            Array.from({ length: w }, (_, x) => start + step * (y * w + x)),
          ),
        );
      },
    );
  }
  join(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("TEXTJOIN"),
      (sep, skip, ...args) => {
        const out = [];
        for (const v of args)
          for (const item of v instanceof SimpleRangeValue
            ? v.valuesFromTopLeftCorner()
            : [v]) {
            if (item instanceof CellError) return item;
            const str =
              item === EmptyValue
                ? ""
                : typeof item === "boolean"
                  ? String(item).toUpperCase()
                  : String(item);
            if (str || !skip) out.push(str);
          }
        return out.join(sep);
      },
    );
  }
}
HF.registerFunctionPlugin(Functions, {
  enGB: {
    UNIQUE: "UNIQUE",
    SEQUENCE: "SEQUENCE",
    SORT: "SORT",
    TEXTJOIN: "TEXTJOIN",
  },
});
export const formulaNames = HF.getRegisteredFunctionNames("enGB")
  .filter((n) => !n.startsWith("HF."))
  .sort();
export const address = (sheet, k) => ({
  sheet,
  col: column(k),
  row: rowNum(k) - 1,
});
export function createEngine(sheets) {
  const h = HF.buildEmpty({
    licenseKey: "gpl-v3",
    chooseAddressMappingPolicy: new AlwaysSparse(),
    maxRows: 1048576,
    maxColumns: 16384,
    undoLimit: 0,
  });
  sheets.forEach((s) => h.addSheet(s.name));
  h.addNamedExpression("TRUE", "=TRUE()");
  h.addNamedExpression("FALSE", "=FALSE()");
  for (const s of sheets)
    for (const [name, ref] of Object.entries<string>(s.names || {})) {
      const absolute = ref.replace(
        /([A-Z]+)(\d+)/g,
        (_, x, y) => "$" + x + "$" + y,
      );
      const expression = "='" + s.name.replaceAll("'", "''") + "'!" + absolute;
      if (h.isItPossibleToAddNamedExpression(name, expression))
        h.addNamedExpression(name, expression);
    }
  return h;
}
function input(s, k) {
  const v = s.cells[k];
  if (v == null || v === "") return null;
  if (typeof v === "string" && (/^0\d/.test(v) || s.formats?.[k] === "@"))
    return "'" + v;
  return v;
}
export function populate(h, sheets, previous = []) {
  return h.batch(() =>
    sheets.forEach((s, i) => {
      const prev = previous[i];
      if (prev?.cells === s.cells && prev.formats === s.formats) return;
      for (const k of new Set([
        ...Object.keys(prev?.cells || {}),
        ...Object.keys(s.cells),
      ])) {
        const next = input(s, k);
        if (!prev || next !== input(prev, k))
          h.setCellContents(address(i, k), next);
      }
    }),
  );
}
export function calculator() {
  let h,
    previous = [],
    result = [];
  return {
    arrays() {
      const refs = previous.map(() => ({}));
      for (const vertex of h.arrayMapping.arrayMapping.values()) {
        const range = vertex.getRangeOrUndef();
        if (!range) continue;
        const { start: a, end: b } = range,
          key = letter(a.col) + (a.row + 1);
        if (
          /^=(UNIQUE|FILTER|SORT|SEQUENCE|HSTACK|VSTACK|TAKE|DROP|CHOOSEROWS|CHOOSECOLS|WRAPROWS|WRAPCOLS|EXPAND|TOROW|TOCOL)\(/i.test(
            previous[a.sheet]?.cells[key] || "",
          ) &&
          (b.row - a.row + 1) * (b.col - a.col + 1) <= 100000
        )
          refs[a.sheet][key] = key + ":" + letter(b.col) + (b.row + 1);
      }
      return refs;
    },
    dispose() {
      h?.destroy();
      h = null;
      previous = [];
    },
    run(sheets) {
      if (
        !h ||
        previous.length !== sheets.length ||
        previous.some(
          (s, i) => s.name !== sheets[i].name || s.names !== sheets[i].names,
        )
      ) {
        this.dispose();
        h = createEngine(sheets);
        result = sheets.map(() => [[]]);
      }
      const changes = populate(h, sheets, previous);
      const next = result.slice(),
        modified = new Set();
      for (const { address: a, newValue: v } of changes) {
        if (!a || a.sheet < 0) continue;
        if (next[a.sheet] === result[a.sheet])
          next[a.sheet] = Object.assign([], next[a.sheet]);
        const id = a.sheet + ":" + a.row;
        if (!modified.has(id)) {
          next[a.sheet][a.row] = Object.assign([], next[a.sheet][a.row]);
          modified.add(id);
        }
        if (v == null) delete next[a.sheet][a.row][a.col];
        else
          next[a.sheet][a.row][a.col] = typeof v === "object" ? String(v) : v;
      }
      previous = sheets;
      result = next;
      return result;
    },
  };
}
export function autofill(data, idx, r, end) {
  const h = createEngine(data);
  try {
    populate(h, data);
    const from = { start: address(idx, r.a), end: address(idx, r.b) };
    const to = { start: from.start, end: address(idx, end) };
    return h.getFillRangeData(from, to);
  } finally {
    h.destroy();
  }
}
