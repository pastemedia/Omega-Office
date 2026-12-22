import { column, letter, COLUMNS } from "./coordinates";
import { each, editing, setChecked, checkRange } from "./workbookTools";
import { region, requireRange } from "./vbaRanges";
import { protectedSheet } from "./sheetProtection";
import { intersects, rectangle } from "./ranges";

export function localFormula(value: unknown): asserts value is string {
  if (
    typeof value !== "string" ||
    !value.startsWith("=") ||
    /\[|\]|[!|]|https?:|\b(?:WEBSERVICE|HYPERLINK|DDE|RTD|CALL|EXEC)\s*\(/i.test(
      value,
    )
  )
    throw Error("Use a local formula");
}

// Preserve spelling and whitespace. Quoted strings, numeric exponents,
// dotted names and function calls like LOG10 must never move as cells.
export function relocate(value: string, dx: number, dy: number) {
  localFormula(value);
  const token =
    /"(?:[^"]|"")*"|"|(?<![\p{L}\p{N}_.$\\])(?:\$?[a-z]{1,3}\$?[1-9]\d{0,6}|\$?[a-z]{1,3}\s*:\s*\$?[a-z]{1,3}|\$?[1-9]\d{0,6}\s*:\s*\$?[1-9]\d{0,6})(?![\p{L}\p{N}_.$\\]|\s*\()/giu;
  const moved = value.replace(token, (part) => {
    if (part === '"') throw Error("Unclosed string in copied formula");
    if (part.startsWith('"')) return part;
    // Names such as XFE1 are valid defined names beyond the last column.
    const a1 = /^\$?([A-Z]+)\$?(\d+)$/i.exec(part);
    if (a1 && (column(a1[1].toUpperCase()) >= COLUMNS || +a1[2] > 1048576))
      return part;
    return part.replace(/\$?[a-z]+|\$?\d+/gi, (ref) => {
      const fixed = ref.startsWith("$"),
        name = fixed ? ref.slice(1) : ref;
      const horizontal = /^[A-Z]/i.test(name);
      const origin = horizontal ? column(name.toUpperCase()) : Number(name) - 1;
      const limit = horizontal ? COLUMNS : 1048576;
      if (origin >= limit || fixed) return ref;
      const next = origin + (horizontal ? dx : dy);
      if (next < 0 || next >= limit)
        throw Error("Copied formula reference outside worksheet");
      return horizontal ? letter(next) : String(next + 1);
    });
  });
  localFormula(moved);
  return moved;
}

export function copyRange(source, destination, operation, state) {
  const { s, cells, styles, formats, values, changed, writes, nav, spend } =
    state;
  const r = requireRange(source);
  checkRange(r);
  const w = r.right - r.x + 1,
    h = r.bottom - r.y + 1;
  let from = r,
    to = r;
  if (operation === "copy") {
    const dest = requireRange(destination);
    to = dest.size === 1 ? region(dest.x, dest.y, w, h).rect : dest;
    if ((to.right - to.x + 1) % w || (to.bottom - to.y + 1) % h)
      throw Error("Use one destination cell or a multiple of the source range");
  } else {
    const vertical = operation === "filldown" || operation === "fillup";
    if ((vertical ? h : w) < 2) return;
    const up = operation === "fillup",
      left = operation === "fillleft";
    from = region(
      left ? r.right : r.x,
      up ? r.bottom : r.y,
      vertical ? w : 1,
      vertical ? 1 : h,
    ).rect;
    to = region(
      r.x + Number(operation === "fillright"),
      r.y + Number(operation === "filldown"),
      vertical ? w : w - 1,
      vertical ? h - 1 : h,
    ).rect;
  }
  if (protectedSheet(s))
    throw Error("Unprotect the sheet before copying formats");
  if (s.merges?.some((m) => intersects(rectangle(m), from)))
    throw Error("Unmerge the source cells first");
  editing(s, to);
  // Snapshot before writing so overlapping ranges always read the original.
  const snapshot = [];
  each(from, (key, x, y) => {
    spend();
    if (s.cells[key] == null && values[y]?.[x] != null)
      throw Error("Cannot copy a spill result");
    snapshot.push({
      x,
      y,
      value: cells[key],
      style: styles[key],
      format: formats[key],
    });
  });
  const width = from.right - from.x + 1,
    height = from.bottom - from.y + 1;
  each(to, (key, x, y) => {
    spend();
    if (s.cells[key] == null && values[y]?.[x] != null)
      throw Error("Cannot change a spill result");
    const item = snapshot[((y - to.y) % height) * width + ((x - to.x) % width)];
    let value = item.value;
    if (
      typeof value === "string" &&
      value.startsWith("=") &&
      item.format !== "@"
    ) {
      for (let i = 0; i < value.length; i += 128) spend();
      value = relocate(value, x - item.x, y - item.y);
    }
    setChecked(s, cells, key, value);
    if (item.style) styles[key] = { ...item.style };
    else delete styles[key];
    if (item.format != null) formats[key] = item.format;
    else delete formats[key];
    changed.add(key);
    writes.add(key);
    nav.invalidate(key);
  });
}
