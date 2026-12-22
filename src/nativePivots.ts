import { nativeAnchors } from "./pivotLookup";
import type JSZip from "jszip";
import type { Workbook } from "exceljs";
import { summary } from "./analysis";
import { letter } from "./coordinates";
import { pivotDefinition, nativeOperations, pivotValues } from "./pivotConfig";

const ns = "http://schemas.openxmlformats.org/";
const rel = ns + "officeDocument/2006/relationships";
const main = 'xmlns="' + ns + 'spreadsheetml/2006/main" xmlns:r="' + rel + '"';
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escapeXML = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\n", "&#10;")
    .replaceAll("\r", "&#13;")
    .replaceAll("\t", "&#9;");
export type PivotParts = {
  sheet: number;
  cache: string;
  records: string;
  table: string;
};

// Append a separate view: Excel needs a second header row for column fields.
// Moving the original result down would invalidate other sheets' references.
export function preparePivots(wb: Workbook, sheets: any[], values: any[][][]) {
  const parts: PivotParts[] = [];
  const targets = new Map<string, { name: string; sheet: any }>();
  const names = new Set<string>(sheets.map((s) => s.name));
  let budget = 250000,
    textBudget = 8000000;
  for (const s of sheets) {
    if (!s.pivot) continue;
    const cfg = pivotDefinition(s.pivot, s.name, names);
    const { source, end, totals } = cfg;
    const left = cfg.bounds?.left ?? 0,
      top = cfg.bounds?.top ?? 0;
    const row = cfg.row - left,
      column = cfg.column < 0 ? -1 : cfg.column - left;
    const measures = pivotValues(cfg).map((m) => ({
      ...m,
      value: m.value - left,
    }));
    const valuesUsed = new Set(measures.map((m) => m.value));
    const multi = measures.length > 1;
    const input = sheets.findIndex((t) => t.name === source);
    const fail = (why: string): never => {
      throw Error(
        s.name +
          " — " +
          why +
          ". Use XLSX with Omega reports to keep this configuration.",
      );
    };
    if (
      measures.some((m) => !nativeOperations.includes(m.op)) ||
      cfg.period !== "None" ||
      cfg.secondary >= 0
    )
      fail(
        "Choose a single ungrouped row field and Sum, Average, Count, Min, Max or Product",
      );
    if (row === column || valuesUsed.has(row) || valuesUsed.has(column))
      fail("Use different fields for rows, columns and values");
    if (Object.values<string[]>(cfg.filters || {}).some((list) => list.length))
      fail("Clear slicers before creating native PivotTables");
    const sourceSheet = wb.getWorksheet(source);
    const grid = values[input],
      width = cfg.bounds ? cfg.bounds.right - left + 1 : grid[0]?.length || 0;
    if (
      width > 100 ||
      width <= Math.max(row, column, ...valuesUsed) ||
      (budget -= width * (end - top)) < 0
    )
      fail(
        "Check source fields and limit combined source ranges to 100 columns and 250,000 cells",
      );
    const headers = Array.from(
      { length: width },
      (_, x) => grid[top]?.[x + left],
    );
    const isText = (v: any) =>
      typeof v === "string" &&
      v.trim() !== "" &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
    if (
      !headers.every((v) => isText(v) && v.length <= 180) ||
      new Set(headers.map((v) => v.trim().toLowerCase())).size !== width
    )
      fail("Supply unique text headings in the source header row");
    const shared = headers.map(() => new Map<string, number>());
    const ranges = headers.map(() => ({
      min: Infinity,
      max: -Infinity,
      blank: false,
      text: false,
    }));
    const records: string[] = [];
    for (let y = top + 1; y < end; y++) {
      let record = "";
      for (let x = 0; x < width; x++) {
        const v = grid[y]?.[x + left],
          range = ranges[x],
          key = letter(x + left) + (y + 1);
        if (typeof v === "string" && (textBudget -= v.length) < 0)
          fail("Reduce source text to 8 million characters across all caches");
        if (
          typeof v === "number" &&
          typeof sourceSheet.getCell(key).value === "string"
        )
          fail(
            "Convert numeric text at " + key + " to a number before exporting",
          );
        if (x === row || x === column) {
          if (!isText(v)) fail("Use nonempty text categories at " + key);
          const map = shared[x];
          if (!map.has(v)) map.set(v, map.size);
          record += '<x v="' + map.get(v) + '"/>';
        } else if (v == null || v === "") {
          range.blank = true;
          record += "<m/>";
        } else if (Number.isFinite(v)) {
          range.min = Math.min(range.min, v);
          range.max = Math.max(range.max, v);
          record += '<n v="' + v + '"/>';
        } else if (isText(v) && !valuesUsed.has(x)) {
          range.text = true;
          record += '<s v="' + escapeXML(v) + '"/>';
        } else fail("Check the value at " + key + " and use numeric measures");
      }
      records.push("<r>" + record + "</r>");
    }
    for (const x of [row, column].filter((x) => x >= 0)) {
      const labels = [...shared[x].keys()];
      if (
        new Set(labels.map((v) => v.trim().toLowerCase())).size !==
        labels.length
      )
        fail("Use distinct category names regardless of case");
    }
    const id = parts.length + 1;
    const result = summary(sheets, cfg, s.name, values);
    const hasCols = column >= 0,
      matrix = hasCols && multi,
      offset = matrix ? 2 : hasCols ? 1 : 0;
    const rows = shared[row].size,
      cols = (hasCols ? shared[column].size : 1) * measures.length;
    const captions = measures.map((m) => m.op + " of " + headers[m.value]);
    const caption = captions[0];
    const labels = [...headers, ...captions].map((h) => h.toLowerCase());
    if (new Set(labels).size !== labels.length)
      fail("Rename duplicate pivot captions in the source");
    const dataFields = measures
      .map(
        (m, i) =>
          '<dataField name="' +
          escapeXML(captions[i]) +
          '" fld="' +
          m.value +
          '" subtotal="' +
          m.op.toLowerCase() +
          '"/>',
      )
      .join("");
    // The -2 field is Excel's Values axis. Later measures within a
    // category reuse the first field from the previous column item.
    const valueAxis = multi
      ? '<colFields count="' +
        (matrix ? 2 : 1) +
        '">' +
        (matrix ? '<field x="' + column + '"/>' : "") +
        '<field x="-2"/></colFields><colItems count="' +
        cols +
        '">' +
        Array.from({ length: cols }, (_, x) => {
          const i = x % measures.length;
          const prefix =
            matrix && !i
              ? '<x v="' + Math.floor(x / measures.length) + '"/>'
              : "";
          return (
            '<i i="' +
            i +
            '"' +
            (matrix && i ? ' r="1"' : "") +
            ">" +
            prefix +
            '<x v="' +
            i +
            '"/></i>'
          );
        }).join("") +
        "</colItems>"
      : '<colItems count="1"><i t="data"><x/></i></colItems>';
    let n = id;
    while (
      wb.worksheets.some((ws) => ws.name.toLowerCase() === "excel pivot " + n)
    )
      n++;
    const ws = wb.addWorksheet("Excel Pivot " + n);
    targets.set(s.name.toLowerCase(), { name: ws.name, sheet: s });
    const nr = rows + 1 + offset + Number(totals);
    if (matrix) {
      ws.addRow([null, headers[column]]);
      const groups = [...shared[column].keys()];
      ws.addRow([
        null,
        ...groups.flatMap((label) =>
          measures.map((_, i) => (i ? null : label)),
        ),
      ]);
    } else if (hasCols) ws.addRow([caption, headers[column]]);
    const rowOrder: number[] = [];
    for (let y = 1; y <= nr - offset; y++) {
      const line = Array.from(
        { length: cols + 1 },
        (_, x) => result.cells[letter(x) + y] ?? null,
      );
      if (matrix && y === 1)
        for (let i = 1; i <= cols; i++)
          line[i] = captions[(i - 1) % measures.length];
      if (!hasCols && y === 1) line[1] = caption;
      if (y > 1 && y <= rows + 1) rowOrder.push(shared[row].get(line[0])!);
      ws.addRow(line);
    }
    ws.columns.forEach((c, i) => {
      c.width = i ? 21 : 30;
    });
    for (const y of [
      1,
      ...(matrix ? [2, 3] : hasCols ? [2] : []),
      ...(totals ? [nr] : []),
    ]) {
      const line = ws.getRow(y);
      line.font = { bold: true, color: { argb: "FFFFFFFF" } };
      line.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: y === 1 ? "FF175465" : "FF247568" },
      };
    }
    const fields = headers
      .map((name, x) => {
        const r = ranges[x],
          num = Number.isFinite(r.min),
          items = shared[x];
        const attrs = items.size
          ? 'count="' + items.size + '"'
          : 'containsBlank="' +
            Number(r.blank) +
            '" containsString="' +
            Number(r.text) +
            '" containsMixedTypes="' +
            Number(num && r.text) +
            '" containsSemiMixedTypes="' +
            Number(r.text || r.blank) +
            '"' +
            (num
              ? ' containsNumber="1" minValue="' +
                r.min +
                '" maxValue="' +
                r.max +
                '"'
              : "");
        return (
          '<cacheField name="' +
          escapeXML(name) +
          '"><sharedItems ' +
          attrs +
          ">" +
          [...items.keys()]
            .map((v) => '<s v="' + escapeXML(v) + '"/>')
            .join("") +
          "</sharedItems></cacheField>"
        );
      })
      .join("");
    const pivotFields = shared
      .map((map, x) => {
        if (!map.size)
          return (
            '<pivotField showAll="0"' +
            (valuesUsed.has(x) ? ' dataField="1"' : "") +
            "/>"
          );
        const order = x === row ? rowOrder : [...map.values()];
        return (
          '<pivotField axis="' +
          (x === row ? "axisRow" : "axisCol") +
          '" showAll="0"><items count="' +
          (order.length + 1) +
          '">' +
          order.map((i) => '<item x="' + i + '"/>').join("") +
          '<item t="default"/></items></pivotField>'
        );
      })
      .join("");
    function axis(tag: string, x: number, size: number, grand: boolean) {
      return (
        "<" +
        tag +
        'Fields count="1"><field x="' +
        x +
        '"/></' +
        tag +
        "Fields><" +
        tag +
        'Items count="' +
        (size + Number(grand)) +
        '">' +
        Array.from(
          { length: size },
          (_, i) => '<i><x v="' + i + '"/></i>',
        ).join("") +
        (grand ? '<i t="grand"><x/></i>' : "") +
        "</" +
        tag +
        "Items>"
      );
    }
    const versions = ' createdVersion="6" minRefreshableVersion="3"';
    parts.push({
      sheet: ws.id,
      records:
        xml +
        "<pivotCacheRecords " +
        main +
        ' count="' +
        records.length +
        '">' +
        records.join("") +
        "</pivotCacheRecords>",
      cache:
        xml +
        "<pivotCacheDefinition " +
        main +
        ' r:id="rId1" refreshedVersion="6"' +
        versions +
        ' recordCount="' +
        records.length +
        '"><cacheSource type="worksheet"><worksheetSource ref="' +
        letter(left) +
        (top + 1) +
        ":" +
        letter(left + width - 1) +
        end +
        '" sheet="' +
        escapeXML(source) +
        '"/></cacheSource><cacheFields count="' +
        width +
        '">' +
        fields +
        "</cacheFields></pivotCacheDefinition>",
      table:
        xml +
        "<pivotTableDefinition " +
        main +
        ' name="OmegaPivot' +
        id +
        '" cacheId="' +
        id +
        '" dataCaption="Values" updatedVersion="6"' +
        versions +
        ' compact="0" compactData="0" rowGrandTotals="0" colGrandTotals="' +
        Number(totals) +
        '"><location ref="A1:' +
        letter(cols) +
        nr +
        '" firstHeaderRow="1" firstDataRow="' +
        (1 + offset) +
        '" firstDataCol="1"/><pivotFields count="' +
        width +
        '">' +
        pivotFields +
        "</pivotFields>" +
        axis("row", row, rows, totals) +
        (hasCols && !multi ? axis("col", column, cols, false) : valueAxis) +
        '<dataFields count="' +
        measures.length +
        '">' +
        dataFields +
        '</dataFields><pivotTableStyleInfo name="PivotStyleMedium9" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0"/></pivotTableDefinition>',
    });
  }
  for (const s of sheets) {
    const ws = wb.getWorksheet(s.name);
    for (const [addr, v] of Object.entries(s.cells)) {
      if (typeof v !== "string" || !/^=.*GETPIVOTDATA\s*\(/i.test(v)) continue;
      const cell = ws.getCell(addr);
      const current = cell.value;
      if (!current || typeof current !== "object" || !("formula" in current))
        continue;
      const formula = nativeAnchors(current.formula, targets);
      if (formula !== current.formula) cell.value = { ...current, formula };
    }
  }
  return parts;
}

export async function writePivots(
  z: JSZip,
  parts: PivotParts[],
  types: string,
) {
  const book = "xl/workbook.xml",
    links = "xl/_rels/workbook.xml.rels";
  let refs = await z.file(links).async("string"),
    caches = "";
  const link = (type: string, target: string, id = "rId1") =>
    '<Relationship Id="' +
    id +
    '" Type="' +
    rel +
    "/" +
    type +
    '" Target="' +
    target +
    '"/>';
  const relationships = (content: string) =>
    xml +
    '<Relationships xmlns="' +
    ns +
    'package/2006/relationships">' +
    content +
    "</Relationships>";
  parts.forEach(({ sheet, table, cache, records }, i) => {
    const id = i + 1,
      def = "pivotCacheDefinition" + id + ".xml",
      rec = "pivotCacheRecords" + id + ".xml",
      tab = "pivotTable" + id + ".xml";
    const rid = "rIdOmegaPivot" + id;
    refs = refs.replace(
      "</Relationships>",
      link("pivotCacheDefinition", "pivotCache/" + def, rid) +
        "</Relationships>",
    );
    caches += '<pivotCache cacheId="' + id + '" r:id="' + rid + '"/>';
    z.file(
      "xl/worksheets/_rels/sheet" + sheet + ".xml.rels",
      relationships(link("pivotTable", "../pivotTables/" + tab)),
    );
    z.file(
      "xl/pivotTables/_rels/" + tab + ".rels",
      relationships(link("pivotCacheDefinition", "../pivotCache/" + def)),
    );
    z.file(
      "xl/pivotCache/_rels/" + def + ".rels",
      relationships(link("pivotCacheRecords", rec)),
    );
    for (const [path, body, kind] of [
      ["pivotTables/" + tab, table, "pivotTable"],
      ["pivotCache/" + def, cache, "pivotCacheDefinition"],
      ["pivotCache/" + rec, records, "pivotCacheRecords"],
    ]) {
      z.file("xl/" + path, body);
      types = types.replace(
        "</Types>",
        '<Override PartName="/xl/' +
          path +
          '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' +
          kind +
          '+xml"/></Types>',
      );
    }
  });
  z.file(links, refs);
  z.file(
    book,
    (await z.file(book).async("string")).replace(
      /<(?:extLst\b|\/workbook>)/,
      (tag) => "<pivotCaches>" + caches + "</pivotCaches>" + tag,
    ),
  );
  return types;
}
