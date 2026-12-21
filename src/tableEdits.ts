import { inside, intersects, rectangle } from "./ranges";
import { column, letter, rowNum } from "./coordinates";
import { TableReferences } from "./tableReferences";
import { protectedSheet } from "./sheetProtection";
import { editing, setChecked } from "./workbookTools";

const at = (x, y) => letter(x) + (y + 1);
const empty = (v) => v == null || v === "";
const structured = (v) =>
  typeof v === "string" &&
  v.startsWith("=") &&
  /\[(?:@|\[#This Row\])/i.test(v);
// Copy only row-relative table formulas. An A1 reference outside a
// structured selector would require address translation on each row.
function reusable(v) {
  return (
    structured(v) &&
    !/(?:\$?[A-Z]{1,3}\$?\d+\b|!)/i.test(
      v.replace(/"(?:[^"]|"")*"|\[[^\[\]]*\]/g, ""),
    )
  );
}
function rename(data, idx, key, table, box, value) {
  const current = data[idx].cells[key];
  const title = String(value ?? "");
  if (!title.trim() || title.length > 255 || title.startsWith("="))
    throw Error("Enter a text header of 1–255 characters");
  for (let x = box.x; x <= box.right; x++) {
    const k = at(x, box.y);
    if (
      k !== key &&
      String(data[idx].cells[k]).toLowerCase() === title.toLowerCase()
    )
      throw Error("Choose a distinct column name");
  }
  const references = new TableReferences(data);
  return data.map((s, sheet) => {
    let cells = sheet === idx ? { ...s.cells, [key]: title } : s.cells;
    for (const [k, v] of Object.entries<string>(s.cells)) {
      if (
        typeof v !== "string" ||
        !v.startsWith("=") ||
        !v.includes("[") ||
        s.formats?.[k] === "@"
      )
        continue;
      const next = references.rename(
        v,
        { sheet, col: column(k), row: rowNum(k) - 1 },
        table.name,
        String(current),
        title,
      );
      if (next === v) continue;
      editing(s, rectangle(k));
      if (cells === s.cells) cells = { ...cells };
      cells[k] = next;
    }
    return cells === s.cells ? s : { ...s, cells };
  });
}

export function tableEdit(data, idx, key, value, patch, spill, validFormula) {
  const s = data[idx],
    x = column(key),
    y = rowNum(key) - 1;
  if (!s.tables?.length || protectedSheet(s)) return;
  const tables = s.tables.map((table) => ({
    table,
    box: rectangle(table.ref),
  }));
  const local = tables.find((t) => inside(t.box, x, y));
  if (local && local.box.y === y)
    return rename(data, idx, key, local.table, local.box, value);
  const join = tables.find(
    (t) =>
      !t.table.totalsRow &&
      t.box.bottom + 1 === y &&
      x >= t.box.x &&
      x <= t.box.right,
  );
  if (!local && !join) return;
  if (local && (!reusable(value) || s.formats?.[key] === "@")) return;
  const { box: bounds, table } = local ?? join;
  if (table.totalsRow && y === bounds.bottom) return;
  const box = table.totalsRow
    ? { ...bounds, bottom: bounds.bottom - 1 }
    : bounds;
  const cells = { ...patch.cells };
  const finish = (extra) =>
    data.map((a, i) => (i === idx ? { ...s, ...patch, ...extra, cells } : a));
  if (!local) {
    if (empty(value) || !empty(s.cells[key])) return;
    const row = rectangle(at(box.x, y) + ":" + at(box.right, y));
    if (
      tables.some((t) => intersects(t.box, row)) ||
      box.size + row.size > 20000
    )
      return;
    for (let c = box.x; c <= box.right; c++)
      if (!empty(s.cells[at(c, y)]) || spill(at(c, y))) return;
    try {
      editing(s, row);
    } catch {
      return;
    }
    const styles = { ...s.styles },
      formats = { ...(patch.formats ?? s.formats) };
    for (let c = box.x; c <= box.right; c++) {
      const source = at(c, y - 1),
        dest = at(c, y);
      if (styles[dest] == null && styles[source])
        styles[dest] = { ...styles[source] };
      if (formats[dest] == null && formats[source])
        formats[dest] = formats[source];
      const formula = s.cells[source];
      if (c === x || !reusable(formula) || formats[dest] === "@") continue;
      let uniform = true;
      for (let r = box.y + 1; r < box.bottom; r++)
        if (s.cells[at(c, r)] !== formula) {
          uniform = false;
          break;
        }
      if (uniform && validFormula(formula, idx, source))
        setChecked(s, cells, dest, formula);
    }
    return finish({
      styles,
      formats,
      tables: s.tables.map((t) =>
        t === table ? { ...t, ref: box.a + ":" + row.b } : t,
      ),
    });
  }

  if (!validFormula(value, idx, key)) return;
  const old = s.cells[key];
  if (!empty(old) && !reusable(old)) return;
  for (let r = box.y + 1; r <= box.bottom; r++) {
    const k = at(x, r);
    if (
      spill(k) ||
      s.formats?.[k] === "@" ||
      (!empty(s.cells[k]) && s.cells[k] !== old)
    )
      return;
  }
  editing(s, rectangle(at(x, box.y + 1) + ":" + at(x, box.bottom)));
  for (let r = box.y + 1; r <= box.bottom; r++)
    setChecked(s, cells, at(x, r), value);
  return finish({});
}
