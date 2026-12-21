import { letter } from "./coordinates";
import { rectangle, intersects } from "./ranges";
import { editing, setChecked } from "./workbookTools";

export const totalFunctions = [
  ["none", "None", 0],
  ["sum", "Sum", 109],
  ["average", "Average", 101],
  ["count", "Count", 103],
  ["countNums", "Count numbers", 102],
  ["max", "Maximum", 104],
  ["min", "Minimum", 105],
  ["stdDev", "Standard deviation", 107],
  ["var", "Variance", 110],
] as const;
const at = (x, y) => letter(x) + (y + 1);
export function totalFormula(t, header, kind) {
  const code = totalFunctions.find((a) => a[0] === kind)?.[2];
  return code
    ? "=SUBTOTAL(" +
        code +
        "," +
        t.name +
        "[" +
        String(header).replace(/['#@\[\]]/g, (c) => "'" + c) +
        "])"
    : "";
}
export function totalKind(t, header, value) {
  if (value == null || value === "") return "none";
  if (typeof value !== "string" || !value.startsWith("=")) return "label";
  return (
    totalFunctions.find(
      ([k]) => totalFormula(t, header, k).toLowerCase() === value.toLowerCase(),
    )?.[0] ?? "custom"
  );
}
export function totalColumns(s, t) {
  const r = rectangle(t.ref);
  return Array.from({ length: r.right - r.x + 1 }, (_, i) => {
    const x = r.x + i,
      header = s.cells[at(x, r.y)],
      key = at(x, r.bottom),
      value = s.cells[key];
    return { x, key, header, value, kind: totalKind(t, header, value) };
  });
}
export function totalsPatch(
  s,
  t,
  values,
  selection?: { x: number; kind: string },
) {
  const r = rectangle(t.ref),
    cells = { ...s.cells };
  const bottom = t.totalsRow ? r.bottom : r.bottom + 1;
  const row = rectangle(at(r.x, bottom) + ":" + at(r.right, bottom));
  editing(s, row);
  if (selection) {
    const key = at(selection.x, bottom);
    setChecked(
      s,
      cells,
      key,
      totalFormula(t, s.cells[at(selection.x, r.y)], selection.kind),
    );
    return { cells };
  }
  const enable = !t.totalsRow;
  if (enable) {
    if (
      r.size + row.size > 20000 ||
      s.tables.some((v) => intersects(row, rectangle(v.ref)))
    )
      throw Error(
        "Keep the totals row within 20,000 cells and outside other tables",
      );
    for (let x = r.x; x <= r.right; x++) {
      const k = at(x, bottom);
      if ((cells[k] != null && cells[k] !== "") || values[bottom]?.[x] != null)
        throw Error("Leave a blank row below the table for totals");
    }
    if (r.x !== r.right) setChecked(s, cells, at(r.x, bottom), "Total");
    const header = s.cells[at(r.right, r.y)];
    setChecked(s, cells, at(r.right, bottom), totalFormula(t, header, "sum"));
  } else {
    // Preserve custom content when removing the totals definition.
    for (const col of totalColumns(s, t)) {
      if (
        col.kind === "custom" ||
        (col.kind === "label" && col.value !== "Total")
      )
        continue;
      delete cells[col.key];
    }
  }
  return {
    cells,
    tables: s.tables.map((a) =>
      a === t
        ? {
            ...t,
            totalsRow: enable,
            ref: r.a + ":" + at(r.right, r.bottom + (enable ? 1 : -1)),
          }
        : a,
    ),
  };
}
