import { spillAnchor, qualifiedSpill } from "./spillNames";
import { bindSpills, hasSpill } from "./spillReferences";
import { TableReferences } from "./tableReferences";
import { column, letter } from "./coordinates";
import type { HyperFormula, SimpleCellAddress } from "hyperformula";

// Only emit verified worksheet names and grid coordinates. Text from a cell
// is an address, never an expression to pass to the formula evaluator.
function resolve(text: string, a1: boolean, origin: SimpleCellAddress, sheets) {
  const split = text.lastIndexOf("!");
  let sheet = origin.sheet,
    ref = text.slice(split + 1);
  if (split >= 0) {
    const name = text.slice(0, split);
    const plain = /^'(?:[^']|'')+'$/.test(name)
      ? name.slice(1, -1).replaceAll("''", "'")
      : name;
    sheet = sheets.findIndex(
      (s) => s.name.toLowerCase() === plain.toLowerCase(),
    );
    if (sheet < 0) return "#REF!";
  }
  const parts = ref.split(":");
  if (parts.length > 2) return "#REF!";
  function cell(raw: string) {
    const m = a1
      ? /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(raw)
      : /^R(\[-?\d+\]|[1-9]\d*)?C(\[-?\d+\]|[1-9]\d*)?$/i.exec(raw);
    if (!m) return;
    const axis = (part: string, n: number) =>
      !part
        ? n
        : part.startsWith("[")
          ? n + Number(part.slice(1, -1))
          : Number(part) - 1;
    const x = a1 ? column(m[1].toUpperCase()) : axis(m[2], origin.col);
    const y = a1 ? Number(m[2]) - 1 : axis(m[1], origin.row);
    if (!(x >= 0 && x < 16384 && y >= 0 && y < 1048576)) return;
    return { x, y };
  }
  let start = cell(parts[0]),
    end = cell(parts.at(-1));
  if (!start && parts.length === 1) {
    const target = split >= 0 ? [sheet] : sheets.map((_, i) => i);
    for (const i of target) {
      const names = sheets[i].names ?? {};
      const key = Object.keys(names).find(
        (k) => k.toLowerCase() === ref.toLowerCase(),
      );
      if (!key) continue;
      if (spillAnchor(names[key]))
        return qualifiedSpill(sheets[i].name, names[key]);
      const pair = String(names[key]).split(":");
      if (pair.length > 2) return "#REF!";
      a1 = true;
      start = cell(pair[0]);
      end = cell(pair.at(-1));
      sheet = i;
      break;
    }
  }
  if (!start || !end) return "#REF!";
  if (
    (Math.abs(end.x - start.x) + 1) * (Math.abs(end.y - start.y) + 1) >
    100000
  )
    return "#REF!";
  const id = ({ x, y }) => "$" + letter(x) + "$" + (y + 1);
  const prefix =
    sheet === origin.sheet
      ? ""
      : "'" + sheets[sheet].name.replaceAll("'", "''") + "'!";
  return (
    prefix +
    id(start) +
    (parts.length === 2 || start.x !== end.x || start.y !== end.y
      ? ":" + id(end)
      : "")
  );
}

// Tokenize only calls and delimiters. Ignore quoted strings, sheet names,
// escaped quotes and commas inside array constants and nested calls.
const variableArray =
  /\b(?:GROUPBY|PIVOTBY|TRIMRANGE|TEXTSPLIT|UNIQUE|SEQUENCE|RANDARRAY|FILTER)\s*\(/i;
const tokens = /"(?:[^"]|"")*"|'(?:[^']|'')*'|[A-Z_][A-Z0-9_.]*\s*\(|[(){},]/gi;
function bind(
  formula: string,
  h: HyperFormula,
  origin: SimpleCellAddress,
  sheets,
  tables: TableReferences,
) {
  const stack: { pos: number; open: number; name: string; commas: number[] }[] =
    [];
  let output = "";
  const spill = bindSpills(formula, h, origin, sheets);
  let measure = spill.found;
  formula = spill.expression;
  for (const part of formula.split(
    new RegExp("(" + tokens.source + ")", "gi"),
  )) {
    if (!part) continue;
    if (part.endsWith("(") || part === "{") {
      const name = part.slice(0, -1).trim().toUpperCase();
      stack.push({
        pos: output.length,
        open: output.length + part.length,
        name,
        commas: [],
      });
    } else if (part === ",") stack.at(-1)?.commas.push(output.length);
    else if (part === ")" || part === "}") {
      const call = stack.pop();
      if (!call) return formula;
      const { name, open, pos, commas } = call;
      if (
        (name === "ROW" || name === "COLUMN") &&
        !output.slice(open).trim() &&
        (stack.some((a) => a.name === "INDIRECT") ||
          variableArray.test(formula))
      ) {
        output =
          output.slice(0, pos) +
          String(1 + (name === "ROW" ? origin.row : origin.col));
        continue;
      }
      if (variableArray.test(name + "(")) measure = true;
      if (name === "INDIRECT") {
        if (commas.length > 1) return "=#VALUE!";
        const arg = output.slice(open, commas[0]);
        const mode = commas.length ? output.slice(commas[0] + 1) : "TRUE()";
        let replacement = "#REF!";
        try {
          const value = /^"(?:[^"]|"")*"$/.test(arg)
            ? arg.slice(1, -1).replaceAll('""', '"')
            : h.calculateFormula("=" + arg, origin.sheet);
          const flag = !commas.length
            ? true
            : h.calculateFormula("=" + mode, origin.sheet);
          if (
            typeof value === "string" &&
            (typeof flag === "boolean" || typeof flag === "number")
          )
            replacement =
              (flag ? tables.indirect(value, origin) : undefined) ??
              bindSpills(
                resolve(value, !!flag, origin, sheets),
                h,
                origin,
                sheets,
              ).expression;
          else if (
            value &&
            typeof value === "object" &&
            "value" in value &&
            /^#(DIV\/0!|N\/A|REF!|VALUE!|NUM!|NAME\?|NULL!)$/.test(
              String(value.value),
            )
          )
            replacement = String(value.value);
        } catch {
          /* Unresolved selectors remain #REF! */
        }
        output = output.slice(0, pos) + replacement;
        continue;
      }
    }
    output += part;
  }
  if (stack.length) return formula;
  if (!measure) return output;
  // Reserve the final rectangle, not the intermediate TEXTSPLIT result.
  // Only numeric dimensions enter the generated expression. User data
  // stays in worksheet cells and retains its normal dependency edges.
  const expr = spill.found
    ? "ARRAYFORMULA(" + output.slice(1) + ")"
    : output.slice(1);
  let width = 1,
    height = 1;
  try {
    const shape = h.calculateFormula(
      "=HF.RESULTSIZE(" + expr + ")",
      origin.sheet,
    );
    if (typeof shape === "string" && /^\d+,\d+$/.test(shape))
      [width, height] = shape.split(",").map(Number);
  } catch {
    // Evaluate invalid arguments in the original cell to retain its error.
  }
  if (width * height > 100000 || !width || !height) return "=#VALUE!";
  if (origin.col + width > 16384 || origin.row + height > 1048576)
    return "=#SPILL!";
  const cells = sheets[origin.sheet].cells;
  for (let x = 0; x < width; x++) {
    const col = letter(origin.col + x);
    for (let y = x ? 0 : 1; y < height; y++) {
      const value = cells[col + (origin.row + y + 1)];
      if (value != null && value !== "") return "=#SPILL!";
    }
  }
  return "=HF.RESULTGRID(" + width + "," + height + "," + expr + ")";
}

export class DynamicReferences {
  constructor(readonly tables = new TableReferences([])) {}
  private entries = new Map<
    string,
    { address: SimpleCellAddress; source: string; bound: string }
  >();
  track(address: SimpleCellAddress, value) {
    if (!this.entries.size && typeof value !== "string") return;
    const id = [address.sheet, address.row, address.col].join(":");
    const spill = hasSpill(value);
    if (
      typeof value === "string" &&
      value.startsWith("=") &&
      (/\bINDIRECT\s*\(/i.test(value) || variableArray.test(value) || spill)
    ) {
      // Defer unbounded results until all input and obstacle cells exist.
      const bound = variableArray.test(value) || spill ? "=#VALUE!" : value;
      this.entries.set(id, { address, source: value, bound });
      return bound;
    } else this.entries.delete(id);
  }
  releaseSpills(h: HyperFormula, unchanged: (a: SimpleCellAddress) => boolean) {
    // Detach dependent rectangles before resizing an array vertex. Rebind
    // after the edit batch so no formula reads a stale array mid-resize.
    for (const cell of this.entries.values()) {
      if (
        !unchanged(cell.address) ||
        !hasSpill(cell.source) ||
        cell.bound === "=#REF!"
      )
        continue;
      cell.bound = "=#REF!";
      h.setCellContents(cell.address, cell.bound);
    }
  }
  refresh(h: HyperFormula, sheets, changes) {
    // Rebind only changed targets. Direct references then participate in
    // ordinary calculation order, dependency tracing and cycle detection.
    for (let pass = 0; pass <= 16 && this.entries.size; pass++) {
      const pending = [];
      for (const cell of this.entries.values()) {
        const next = bind(cell.source, h, cell.address, sheets, this.tables);
        if (next !== cell.bound)
          pending.push({ cell, next: pass === 16 ? "=#REF!" : next });
      }
      if (!pending.length) break;
      const delta = h.batch(() => {
        for (const { cell, next } of pending) {
          h.setCellContents(cell.address, next);
          cell.bound = next;
        }
      });
      for (const c of delta) changes.push(c);
    }
  }
}
