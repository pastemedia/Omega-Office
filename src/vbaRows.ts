import { WorksheetArray } from "./vbaArray";
import { relocate } from "./vbaCopy";
import { reference, requireRange } from "./vbaRanges";
import { argumentsAt } from "./vbaStatements";
import { editing, keyAt, setChecked } from "./workbookTools";
import { protectedSheet } from "./sheetProtection";

export const rowConstants = new Map([
  ["xlyes", 1],
  ["xlno", 2],
  ["xlguess", 0],
  ["xlascending", 1],
  ["xldescending", 2],
  ["xltoptobottom", 1],
  ["xllefttoright", 2],
  ["xlsortnormal", 0],
  ["xlsorttextasnumbers", 1],
]);

// Preserve Excel's positional slots, including unsupported pivot and custom orders.
const sortArgs = [
  "key1",
  "order1",
  "",
  "key2",
  "order2",
  "key3",
  "order3",
  "header",
  "",
  "matchcase",
  "orientation",
  "",
  "dataoption1",
  "dataoption2",
  "dataoption3",
];
function options(raw: string, sort: boolean, evaluate) {
  const slots = sort ? sortArgs : ["columns", "header"];
  const { args, rest } = argumentsAt("(" + raw + ")");
  if (rest || args.length > slots.length) throw Error("Invalid row arguments");
  const opt = new Map<string, any>();
  let named = false;
  args.forEach((arg, i) => {
    if (!arg) return;
    const label = arg.match(/^([a-z_]\w*)\s*:=\s*(.*)$/i);
    if (!label && named) throw Error("Place positional arguments first");
    if (label) named = true;
    const name = label ? label[1].toLowerCase() : slots[i];
    if (!name || !slots.includes(name) || opt.has(name))
      throw Error("Unsupported or repeated row argument");
    opt.set(name, evaluate(label ? label[2] : arg));
  });
  return opt;
}
function compare(a, b, direction, collator) {
  if (a === b) return 0;
  // Empty cells remain at the bottom in either direction.
  if (a == null || b == null) return a == null ? 1 : -1;
  if (typeof a !== typeof b) {
    const rank = (v) =>
      typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2;
    return direction * (rank(a) - rank(b));
  }
  return (
    direction *
    (typeof a === "string" ? collator.compare(a, b) : Number(a) - Number(b))
  );
}

export function arrangeRows(source, operation, raw, state) {
  const {
    s,
    cells,
    styles,
    formats,
    extras,
    values,
    read,
    writes,
    changed,
    nav,
    spend,
    evaluate,
    scalar,
  } = state;
  const r = requireRange(source);
  editing(s, r);
  if (protectedSheet(s))
    throw Error("Unprotect the sheet before rearranging rows");
  const sort = operation === "sort";
  const opt = options(raw, sort, evaluate);
  const get = (name, defaultValue) =>
    opt.has(name) ? scalar(opt.get(name)) : defaultValue;
  const header = get("header", 2);
  if (header !== 1 && header !== 2) throw Error("Set Header to xlYes or xlNo");
  const first = r.y + Number(header === 1);
  if (first > r.bottom) throw Error("Select at least one data row");
  const keys: { x: number; direction: number; numeric: boolean }[] = [];
  if (sort) {
    if (get("orientation", 1) !== 1)
      throw Error("Only top-to-bottom sorting is supported");
    for (let i = 1; i <= 3; i++) {
      const key = opt.get("key" + i);
      if (
        key === undefined &&
        i > 1 &&
        !opt.has("order" + i) &&
        !opt.has("dataoption" + i)
      )
        continue;
      if (!key || keys.length !== i - 1)
        throw Error("Supply consecutive sort keys starting at Key1");
      const col = requireRange(typeof key === "string" ? reference(key) : key);
      if (
        col.x !== col.right ||
        col.x < r.x ||
        col.x > r.right ||
        col.y < r.y ||
        col.bottom > r.bottom
      )
        throw Error("Choose a key column inside the sort range");
      const order = get("order" + i, 1),
        mode = get("dataoption" + i, 0);
      if (![1, 2].includes(order) || ![0, 1].includes(mode))
        throw Error("Invalid sort order or data option");
      keys.push({
        x: col.x,
        direction: order === 1 ? 1 : -1,
        numeric: mode === 1,
      });
    }
  } else {
    const cols = opt.get("columns");
    if (cols instanceof WorksheetArray && cols.dimensions !== 1)
      throw Error("Use a one-dimensional column list");
    for (const item of cols instanceof WorksheetArray ? cols.items() : [cols]) {
      spend();
      const n = scalar(item);
      if (!Number.isInteger(n) || n < 1 || r.x + n - 1 > r.right)
        throw Error("Choose columns relative to the selected range");
      keys.push({ x: r.x + n - 1, direction: 1, numeric: false });
    }
    if (!keys.length) throw Error("Supply at least one duplicate column");
  }
  if (new Set(keys.map((k) => k.x)).size !== keys.length)
    throw Error("Repeated key column");
  const rows = [];
  for (let y = first; y <= r.bottom; y++) {
    const fields = keys.map(({ x, numeric }) => {
      spend();
      const value = read(keyAt(x, y), x, y);
      if (value == null || value === "") return null;
      if (typeof value === "string") {
        for (let n = 0; n < value.length; n += 128) spend();
        if (
          numeric &&
          /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()) &&
          Number.isFinite(Number(value))
        )
          return Number(value);
        if (!sort) return value.toUpperCase();
      }
      return value;
    });
    const entries = [];
    for (let x = r.x; x <= r.right; x++) {
      spend();
      const key = keyAt(x, y);
      if (s.cells[key] == null && values[y]?.[x] != null)
        throw Error("Cannot rearrange a spill result");
      entries.push({
        extra: extras[key],
        value: cells[key],
        format: formats[key],
        style: styles[key],
      });
    }
    rows.push({ y, fields, entries });
  }
  let ordered = rows;
  if (sort) {
    const collator = new Intl.Collator("en", {
      sensitivity: get("matchcase", false) ? "variant" : "accent",
    });
    rows.sort((a, b) => {
      spend();
      for (const [i, k] of keys.entries()) {
        const result = compare(a.fields[i], b.fields[i], k.direction, collator);
        if (result) return result;
      }
      return a.y - b.y;
    });
  } else {
    const seen = new Set<string>();
    ordered = rows.filter((row) => {
      const id = JSON.stringify(row.fields);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }
  // Always read the snapshot, including when a destination precedes its source.
  for (let y = first; y <= r.bottom; y++) {
    const row = ordered[y - first];
    for (let x = r.x; x <= r.right; x++) {
      spend();
      const key = keyAt(x, y),
        item = row?.entries[x - r.x];
      let value = item?.value;
      if (
        row &&
        row.y !== y &&
        typeof value === "string" &&
        value.startsWith("=") &&
        item.format !== "@"
      ) {
        for (let n = 0; n < value.length; n += 128) spend();
        value = relocate(value, 0, y - row.y);
      }
      if (!row || row.y !== y) {
        setChecked(s, cells, key, value);
        if (item?.extra) extras[key] = item.extra;
        else delete extras[key];
        if (item?.style) styles[key] = { ...item.style };
        else delete styles[key];
        if (item?.format != null) formats[key] = item.format;
        else delete formats[key];
        changed.add(key);
        nav.invalidate(key);
      }
      writes.add(key);
    }
  }
}
