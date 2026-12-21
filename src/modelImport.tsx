import { importCatalog } from "./modelCatalog";
import React, { useState } from "react";
import { Database } from "lucide-react";
import { letter } from "./coordinates";
import { sheet, project } from "./model";

export function makeWorkbook({ name, tables }) {
  const used = new Set<string>();
  const sources = new Map<string, any>();
  const sheets = tables.map((t) => {
    const base =
      t.name
        .replace(/[\\/?*:\[\]\x00-\x1f]/g, " ")
        .replace(/^'+|'+$/g, "")
        .trim()
        .slice(0, 31) || "Data";
    let title = base;
    for (let i = 2; used.has(title.toLowerCase()); i++)
      title = base.slice(0, 25) + " " + i;
    used.add(title.toLowerCase());
    const s = { ...sheet(title), formats: {} } as any;
    const ref = "A1:" + letter(t.headers.length - 1) + (1 + t.rows.length);
    if (t.kind === "table") sources.set(t.name, { ...t, s, ref });
    [t.headers, ...t.rows].forEach((row, y) =>
      row.forEach((v, x) => {
        if (v === null) return;
        const k = letter(x) + (y + 1);
        s.cells[k] = v;
        // Imported text, including DAX and formula-like values, is always inert.
        if (typeof v === "string") s.formats[k] = "@";
        if (!y)
          s.styles[k] = {
            fontWeight: "bold",
            background: "#10725a",
            color: "#ffffff",
          };
      }),
    );
    return s;
  });
  importCatalog(tables, sources);
  return project(1, name + " · Data model", sheets);
}
export function ImportModel({ open, notice }) {
  const [busy, set] = useState(false);
  if (!(window as any).office?.importModel) return null;
  return (
    <button
      disabled={busy}
      title="Read stored tables, relationships and DAX definitions from an XLSX or XLSM without Excel"
      onClick={async () => {
        set(true);
        try {
          const model = await (window as any).office.importModel();
          if (!model) return;
          open(makeWorkbook(model));
          notice(
            "Imported a model snapshot. Open Data → Data model on a table to build a report.",
          );
        } catch (e) {
          notice(e.message);
        } finally {
          set(false);
        }
      }}
    >
      <Database />
      {busy ? "Reading model…" : "Import Power Pivot"}
    </button>
  );
}
