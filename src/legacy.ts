import * as X from "@e965/xlsx";
import { sheet, project } from "./model";
import { letter } from "./coordinates";
export async function legacy(file, name, ext) {
  let book;
  if (ext === "json") {
    const a = JSON.parse(await file.text());
    if (
      !Array.isArray(a) ||
      !a.length ||
      !a.every(
        (row) =>
          row &&
          typeof row === "object" &&
          Object.values(row).every(
            (v) =>
              v == null || ["string", "number", "boolean"].includes(typeof v),
          ),
      )
    )
      throw Error("Choose a JSON array of flat records");
    book = X.utils.book_new();
    X.utils.book_append_sheet(
      book,
      Array.isArray(a[0]) ? X.utils.aoa_to_sheet(a) : X.utils.json_to_sheet(a),
      "Records",
    );
  } else
    book = X.read(await file.arrayBuffer(), {
      cellNF: true,
      bookVBA: false,
      cellHTML: false,
    });
  if (!book.SheetNames.length) throw Error("No readable sheets");
  return project(
    1,
    name,
    book.SheetNames.map((title) => {
      const s: any = sheet(title),
        ws = book.Sheets[title];
      s.formats = {};
      for (const [k, c] of Object.entries<any>(ws)) {
        if (k.startsWith("!")) continue;
        const { r, col, c: x } = X.utils.decode_cell(k) as any;
        if (r >= 1048576 || x >= 16384)
          throw Error("Worksheet exceeds Excel dimensions");
        s.cells[k] = c.f
          ? "=" + c.f
          : c.t === "e"
            ? c.w
            : typeof c.v === "string" && c.v.startsWith("=")
              ? "'" + c.v
              : (c.v ?? "");
        if (c.z) s.formats[k] = c.z;
      }
      s.merges = ws["!merges"]?.map((r) => X.utils.encode_range(r)) || [];
      s.warning =
        "Converted " +
        ext.toUpperCase() +
        " · Check formulas and formatting. Macros and embedded objects are omitted.";
      return s;
    }),
  );
}
export function ods(data, values) {
  const wb = X.utils.book_new();
  for (const [i, s] of data.entries()) {
    const ws: any = {};
    let right = 0,
      bottom = 0;
    for (const [k, v] of Object.entries<any>(s.cells)) {
      const { r, c } = X.utils.decode_cell(k);
      right = Math.max(right, c);
      bottom = Math.max(bottom, r);
      const formula =
        typeof v === "string" && v.startsWith("=") && s.formats?.[k] !== "@";
      const value = formula ? (values[i][r]?.[c] ?? "") : v;
      ws[k] = {
        v: value,
        t:
          typeof value === "number"
            ? "n"
            : typeof value === "boolean"
              ? "b"
              : "s",
        z: s.formats?.[k],
      };
      if (formula) ws[k].f = v.slice(1);
    }
    if ((right + 1) * (bottom + 1) > 2000000)
      throw Error("This sheet is too wide or tall for ODS export. Use XLSX.");
    ws["!ref"] = "A1:" + letter(right) + (bottom + 1);
    ws["!merges"] = (s.merges || []).map((r) => X.utils.decode_range(r));
    X.utils.book_append_sheet(wb, ws, s.name);
  }
  return new Blob([X.write(wb, { type: "array", bookType: "ods" })]);
}
