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
  const links = tables.find(
    (t) => t.kind === "metadata" && t.name === "Relationships",
  );
  if (links)
    for (const row of links.rows) {
      const get = (k) => row[links.headers.indexOf(k)];
      const src = sources.get(get("FromTableName")),
        dst = sources.get(get("ToTableName"));
      if (
        !src ||
        !dst ||
        !get("IsActive") ||
        get("Cardinality") !== "M:1" ||
        src === dst
      )
        continue;
      const many = src.headers.indexOf(get("FromColumnName")),
        one = dst.headers.indexOf(get("ToColumnName"));
      if (
        many < 0 ||
        one < 0 ||
        [src, dst].some(
          (t) =>
            t.headers.length > 100 ||
            !t.rows.length ||
            (t.rows.length + 1) * t.headers.length > 50000,
        )
      )
        continue;
      const preset = (src.s.importedLinks ??= { ref: src.ref });
      if (!preset.related)
        Object.assign(preset, {
          related: dst.s.name,
          relatedRef: dst.ref,
          one,
          many,
          group:
            dst.headers.findIndex(
              (_, i) => i !== one && typeof dst.rows[0]?.[i] === "string",
            ) === -1
              ? one
              : dst.headers.findIndex(
                  (_, i) => i !== one && typeof dst.rows[0]?.[i] === "string",
                ),
        });
      else if (!preset.secondary && preset.related !== dst.s.name)
        Object.assign(preset, {
          secondary: dst.s.name,
          secondaryRef: dst.ref,
          one2: one,
          many2: many,
        });
    }
  for (const { s, ref, headers, rows } of sources.values()) {
    if (
      headers.length <= 100 &&
      rows.length &&
      (rows.length + 1) * headers.length <= 50000
    ) {
      s.importedLinks ??= { ref };
      s.importedLinks.measures =
        "Rows = COUNTROWS('" + s.name.replaceAll("'", "''") + "')";
    }
  }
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
