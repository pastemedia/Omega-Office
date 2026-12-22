import "./pivotLookup";
import { exponentSyntax } from "./precise";
import "./groupBy";
import { groupFormula } from "./groupFormula";
import { expandTrim } from "./spillReferences";
import { spillNames, spillAnchor } from "./spillNames";
import { arrayFormula } from "./spillReferences";
export { arrayFormula };
import "./textSplit";
import "./trimRange";
import "./recursiveLambda";
import { functionScopes, isFunctionArray } from "./workbookFunctions";
import { helpers } from "./arrayHelpers";
import { localFormula } from "./localFormula";
import { subtotalSources } from "./subtotal";
import { TableReferences } from "./tableReferences";
import { DynamicReferences } from "./indirect";
import "./sheetLookup";
import "./sheetInformation";
import "./database";
import "./regression";
import "./statistics";
import "./bonds";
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
    MDETERM: { method: "matrix", parameters: [range] },
    MINVERSE: {
      method: "matrix",
      parameters: [range],
      sizeOfResultArrayMethod: "source",
      vectorizationForbidden: true,
    },
    PERCENTOF: { method: "percentOf", parameters: [range, range] },
    UNIQUE: {
      method: "unique",
      parameters: [
        range,
        { argumentType: A.BOOLEAN, defaultValue: false },
        { argumentType: A.BOOLEAN, defaultValue: false },
      ],
      sizeOfResultArrayMethod: "source",
    },
    SORTBY: {
      method: "sortBy",
      parameters: [range, range, num],
      repeatLastArgs: 2,
      vectorizationForbidden: true,
      sizeOfResultArrayMethod: "source",
    },
    VALUETOTEXT: {
      method: "asText",
      parameters: [{ argumentType: A.SCALAR }, { ...num, defaultValue: 0 }],
    },
    ARRAYTOTEXT: {
      method: "asText",
      parameters: [range, { ...num, defaultValue: 0 }],
      vectorizationForbidden: true,
    },
    SORT: {
      method: "sort",
      parameters: [
        range,
        num,
        num,
        { argumentType: A.BOOLEAN, defaultValue: false },
      ],
      vectorizationForbidden: true,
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
  percentOf(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("PERCENTOF"),
      (part, whole) => {
        const sums = [];
        for (const r of [part, whole]) {
          if (r.width() * r.height() > 100000) return invalid();
          let total = 0;
          for (const row of r.data)
            for (const v of row) {
              if (v instanceof CellError) return v;
              if (typeof v === "number") total += v;
            }
          sums.push(total);
        }
        return sums[1] === 0
          ? new CellError(ErrorType.DIV_BY_ZERO)
          : sums[0] / sums[1];
      },
    );
  }
  matrix(ast, state) {
    const inverse = ast.procedureName === "MINVERSE";
    return this.runFunction(
      ast.args,
      state,
      this.metadata(ast.procedureName),
      (r) => {
        const n = r.width();
        if (n !== r.height() || n > 128) return invalid();
        const a = [];
        for (let i = 0; i < n; i++) {
          const row = r.data[i];
          for (const v of row) {
            if (v instanceof CellError) return v;
            if (!Number.isFinite(v)) return invalid();
          }
          a.push([
            ...row,
            ...(inverse
              ? Array.from({ length: n }, (_, j) => Number(i === j))
              : []),
          ]);
        }
        let determinant = 1;
        // Partial pivoting keeps the largest available divisor in each column.
        for (let i = 0; i < n; i++) {
          let pivot = i;
          for (let j = i + 1; j < n; j++)
            if (Math.abs(a[j][i]) > Math.abs(a[pivot][i])) pivot = j;
          if (!a[pivot][i]) return inverse ? new CellError(ErrorType.NUM) : 0;
          if (pivot !== i) {
            [a[pivot], a[i]] = [a[i], a[pivot]];
            determinant *= -1;
          }
          const divisor = a[i][i];
          determinant *= divisor;
          for (let k = i; k < a[i].length; k++) a[i][k] /= divisor;
          for (let j = inverse ? 0 : i + 1; j < n; j++) {
            if (i === j) continue;
            const factor = a[j][i];
            for (let k = i; k < a[i].length; k++) a[j][k] -= factor * a[i][k];
          }
        }
        if (!inverse)
          return Number.isFinite(determinant)
            ? determinant
            : new CellError(ErrorType.NUM);
        const values = a.map((row) => row.slice(n));
        return values.every((row) => row.every(Number.isFinite))
          ? SimpleRangeValue.onlyValues(values)
          : new CellError(ErrorType.NUM);
      },
    );
  }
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
  asText(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata(ast.procedureName),
      (input, mode) => {
        if (mode !== 0 && mode !== 1) return invalid();
        const text = (v) => {
          if (v === EmptyValue) return "";
          if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
          if (v instanceof CellError)
            return (
              {
                NA: "#N/A",
                VALUE: "#VALUE!",
                DIV_BY_ZERO: "#DIV/0!",
                REF: "#REF!",
                NUM: "#NUM!",
                NAME: "#NAME?",
                SPILL: "#SPILL!",
              }[v.type] ?? "#VALUE!"
            );
          if (typeof v === "string" && mode)
            return '"' + v.replaceAll('"', '""') + '"';
          return String(v);
        };
        if (!(input instanceof SimpleRangeValue)) return text(input);
        if (input.width() * input.height() > 100000) return invalid();
        let result = mode ? "{" : "";
        for (let y = 0; y < input.height(); y++) {
          for (let x = 0; x < input.width(); x++) {
            if (y || x) result += mode ? (x ? "," : ";") : ", ";
            result += text(input.data[y][x]);
            if (result.length > 32767 - mode) return invalid();
          }
        }
        return result + (mode ? "}" : "");
      },
    );
  }
  sortBy(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("SORTBY"),
      (input, ...args) => {
        if (input.width() * input.height() > 100000 || !args.length)
          return invalid();
        const horizontal = args[0].height() === 1 && args[0].width() > 1;
        const length = horizontal ? input.width() : input.height();
        const keys = [];
        for (let i = 0; i < args.length; i += 2) {
          const r = args[i],
            order = args[i + 1] ?? 1;
          if (
            Math.abs(order) !== 1 ||
            r.width() !== (horizontal ? length : 1) ||
            r.height() !== (horizontal ? 1 : length)
          )
            return invalid();
          const values = r.data.flat();
          const error = values.find((v) => v instanceof CellError);
          if (error) return error;
          keys.push({ values, order });
        }
        return this.sorted(input, horizontal, keys);
      },
    );
  }
  private sorted(input, horizontal, keys) {
    const collator = new Intl.Collator(undefined, { sensitivity: "base" });
    const length = horizontal ? input.width() : input.height();
    const indices = Array.from({ length }, (_, i) => i);
    indices.sort((a, b) => {
      for (const { values, order } of keys) {
        const x = values[a],
          y = values[b];
        if (x === y) continue;
        if (x === EmptyValue || y === EmptyValue)
          return x === EmptyValue ? 1 : -1;
        const rank = (v) =>
          typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2;
        const diff =
          rank(x) - rank(y) ||
          (typeof x === "string"
            ? collator.compare(x, y)
            : Number(x) - Number(y));
        if (diff) return order * diff;
      }
      return a - b;
    });
    const data = input.data;
    const result = horizontal
      ? data.map((row) => indices.map((i) => row[i]))
      : indices.map((i) => data[i]);
    return SimpleRangeValue.onlyValues(
      result.map((row) => row.map((v) => (v === EmptyValue ? 0 : v))),
    );
  }
  sort(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("SORT"),
      (r, i, order, horizontal) => {
        if (
          !Number.isInteger(i) ||
          i < 1 ||
          i > (horizontal ? r.height() : r.width()) ||
          Math.abs(order) !== 1 ||
          r.width() * r.height() > 100000
        )
          return invalid();
        const values = horizontal
          ? r.data[i - 1]
          : r.data.map((row) => row[i - 1]);
        const error = values.find((v) => v instanceof CellError);
        if (error) return error;
        return this.sorted(r, horizontal, [{ values, order }]);
      },
    );
  }
  sequence(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("SEQUENCE"),
      (h, w, start, step) => {
        if ([h, w].some((n) => !Number.isInteger(n) || n < 1) || h * w > 100000)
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
  enGB: Object.fromEntries(
    Object.keys(Functions.implementedFunctions).map((name) => [name, name]),
  ),
});
export const formulaNames = [
  ...HF.getRegisteredFunctionNames("enGB"),
  ...helpers,
  "INDIRECT",
  "LET",
  "LAMBDA",
  "ISOMITTED",
]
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
  h.dependencyGraph[subtotalSources] = sheets;
  sheets.forEach((s) => h.addSheet(s.name));
  h.addNamedExpression("TRUE", "=TRUE()");
  h.addNamedExpression("FALSE", "=FALSE()");
  for (const s of sheets)
    for (const [name, ref] of Object.entries<string>(s.names || {})) {
      if (spillAnchor(ref)) continue;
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
// Keep hints outside persisted data. Direct edits and their inverse can share a key.
const edits = new WeakMap<object, { prior: WeakRef<object>; key: string }>();
export function editedCells(cells, key, value) {
  const next = { ...cells, [key]: value };
  edits.set(next, { prior: new WeakRef(cells), key });
  return next;
}
export function populate(
  h,
  sheets,
  previous = [],
  dynamic?: DynamicReferences,
  calculateLocals = !!dynamic,
) {
  const scopes = functionScopes(sheets);
  const expandNames = spillNames(sheets);
  const write = (addr, value) => {
    if (typeof value === "string" && value.startsWith("=")) value = groupFormula(expandTrim(value), "calculate");
    if (dynamic) value = dynamic.tables.expand(value, addr);
    if (calculateLocals && typeof value === "string" && value.startsWith("="))
      value = localFormula(
        value,
        "calculate",
        scopes.global,
        false,
        scopes.sheets,
        sheets[addr.sheet].name.toUpperCase(),
      );
    if (typeof value === "string" && value.startsWith("=")) value = exponentSyntax(value);
    value = expandNames(value);
    value = dynamic?.track(addr, value) ?? value;
    h.setCellContents(addr, value);
  };
  return h.batch(() => {
    if (
      previous.length &&
      sheets.some(
        (s, i) =>
          s.cells !== previous[i]?.cells || s.formats !== previous[i]?.formats,
      )
    )
      dynamic?.releaseSpills(h, ({ sheet, col, row }) => {
        const key = letter(col) + (row + 1);
        return input(previous[sheet], key) === input(sheets[sheet], key);
      });
    sheets.forEach((s, i) => {
      const prev = previous[i];
      if (prev?.cells === s.cells && prev.formats === s.formats) return;
      if (prev && prev.formats === s.formats) {
        const forward = edits.get(s.cells),
          undo = edits.get(prev.cells);
        const key =
          forward?.prior.deref() === prev.cells
            ? forward.key
            : undo?.prior.deref() === s.cells
              ? undo.key
              : undefined;
        if (key !== undefined) {
          const next = input(s, key);
          if (next !== input(prev, key)) write(address(i, key), next);
          return;
        }
      }
      // Process deletions separately to avoid allocating a union of both key sets.
      if (prev)
        for (const key of Object.keys(prev.cells)) {
          if (
            !Object.prototype.hasOwnProperty.call(s.cells, key) &&
            input(prev, key) !== null
          )
            write(address(i, key), null);
        }
      for (const key of Object.keys(s.cells)) {
        const next = input(s, key);
        if (!prev || next !== input(prev, key)) write(address(i, key), next);
      }
    });
  });
}
export function calculator() {
  let dynamic = new DynamicReferences();
  let h,
    previous = [],
    result = [];
  return {
    validTableFormula(value, idx, key) {
      try {
        const expanded = dynamic.tables.expand(value, address(idx, key));
        return (
          expanded !== value &&
          !expanded.includes("#REF!") &&
          h.validateFormula(expanded)
        );
      } catch {
        return false;
      }
    },
    trace(idx, cell, dependents) {
      const read = (a) =>
        dependents ? h.getCellDependents(a) : h.getCellPrecedents(a);
      const queue = read(address(idx, cell)),
        seen = new Set(),
        out = [];
      const key = (a) => letter(a.col) + (a.row + 1);
      for (let i = 0; i < queue.length && i < 5000 && out.length < 100; i++) {
        const item = queue[i],
          a = item.start || item;
        if (
          !previous[a.sheet] ||
          !Number.isFinite(a.col) ||
          !Number.isFinite(a.row)
        )
          continue;
        const k = key(a),
          b = item.end;
        const ref =
          b && Number.isFinite(b.col) && Number.isFinite(b.row)
            ? k + ":" + key(b)
            : undefined;
        const id = a.sheet + "!" + (ref || k);
        if (seen.has(id)) continue;
        seen.add(id);
        if (dependents && b) {
          for (const n of read(item)) {
            if (queue.length >= 5000) break;
            queue.push(n);
          }
        } else out.push({ i: a.sheet, k, ref });
      }
      return out;
    },
    arrays() {
      const refs = previous.map(() => ({}));
      const scopes = functionScopes(previous);
      const expandNames = spillNames(previous);
      for (const vertex of h.arrayMapping.arrayMapping.values()) {
        const range = vertex.getRangeOrUndef();
        if (!range) continue;
        const { start: a, end: b } = range,
          key = letter(a.col) + (a.row + 1);
        if (
          (arrayFormula.test(expandNames(previous[a.sheet]?.cells[key] || "")) ||
            isFunctionArray(
              previous[a.sheet]?.cells[key],
              scopes,
              previous[a.sheet].name,
            )) &&
          (b.row - a.row + 1) * (b.col - a.col + 1) <= 100000
        ) {
          let last = b.row;
          // MODE.MULT reserves the maximum possible output while calculating.
          // Save only the actual numeric modes, including a final zero.
          if (/^=MODE\.MULT\(/i.test(previous[a.sheet].cells[key])) {
            while (last > a.row && result[a.sheet][last]?.[a.col] == null)
              last--;
          }
          refs[a.sheet][key] = key + ":" + letter(b.col) + (last + 1);
        }
      }
      return refs;
    },
    dispose() {
      dynamic = new DynamicReferences();
      h?.destroy();
      h = null;
      previous = [];
      result = [];
    },
    run(sheets) {
      const tables = new TableReferences(sheets);
      if (
        tables.signature !== dynamic.tables.signature ||
        !h ||
        previous.length !== sheets.length ||
        previous.some(
          (s, i) =>
            s.name !== sheets[i].name ||
            s.names !== sheets[i].names ||
            s.functions !== sheets[i].functions ||
            s.localFunctions !== sheets[i].localFunctions ||
            s.rowSettings !== sheets[i].rowSettings ||
            s.filteredRows !== sheets[i].filteredRows,
        )
      ) {
        this.dispose();
        dynamic = new DynamicReferences(tables);
        h = createEngine(sheets);
        result = sheets.map(() => [[]]);
      }
      h.dependencyGraph[subtotalSources] = sheets;
      const changes = populate(h, sheets, previous, dynamic);
      dynamic.refresh(h, sheets, changes);
      const next = result.slice(),
        modified = new Set();
      // HyperFormula reports only the new output when an array shrinks.
      // Clear the previous contiguous mode results before applying the batch.
      if (previous.length && h.arrayMapping.arrayMapping.size) {
        for (const { address: a } of changes) {
          if (!a || a.sheet < 0 || result[a.sheet][a.row]?.[a.col] == null)
            continue;
          const range = h.arrayMapping.getArrayByCorner(a)?.getRangeOrUndef();
          if (
            !range ||
            !/^=MODE\.MULT\(/i.test(
              previous[a.sheet].cells[letter(a.col) + (a.row + 1)],
            )
          )
            continue;
          for (
            let row = a.row + 1;
            row <= range.end.row && result[a.sheet][row]?.[a.col] != null;
            row++
          ) {
            update({ sheet: a.sheet, row, col: a.col }, null);
          }
        }
      }
      for (const { address, newValue } of changes) update(address, newValue);
      function update(a, v) {
        if (!a || a.sheet < 0) return;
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
