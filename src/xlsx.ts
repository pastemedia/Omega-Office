import { spillDefinition } from "./spillNames";
import { validName } from "./localFormula";
import { pivotReader } from "./readPivot";
import { readFilter, writeFilter } from "./worksheetFilter";
import { totalColumns } from "./tableTotals";
import { readReports, saveReports } from "./reportPackage";
import { importSparks, exportSparks } from "./sparklines";
import JSZip from "jszip";
import { letter, column } from "./coordinates";
const ns = "http://schemas.openxmlformats.org/";
const rel = ns + "officeDocument/2006/relationships";
const chart = ns + "drawingml/2006/chart";
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function chartXml(s, rows) {
  const start = s.start ?? 1,
    count = Math.min(s.count ?? 5, 1048576 - start),
    labels = s.labels ?? 0;
  const sheet = "'" + esc(s.name.replaceAll("'", "''")) + "'!";
  function reference(x, numeric) {
    const type = numeric ? "num" : "str";
    const address =
      sheet +
      "$" +
      letter(x) +
      "$" +
      (start + 1) +
      ":$" +
      letter(x) +
      "$" +
      (start + count);
    const points = Array.from({ length: count }, (_, i) => {
      const val = rows[start + i]?.[x];
      if (val == null || (numeric && !Number.isFinite(+val))) return "";
      return (
        '<c:pt idx="' +
        i +
        '"><c:v>' +
        esc(numeric ? +val : val) +
        "</c:v></c:pt>"
      );
    }).join("");
    return (
      "<c:" +
      type +
      "Ref><c:f>" +
      address +
      "</c:f><c:" +
      type +
      'Cache><c:ptCount val="' +
      count +
      '"/>' +
      points +
      "</c:" +
      type +
      "Cache></c:" +
      type +
      "Ref>"
    );
  }
  const pie = s.chart === "Pie",
    bar = s.chart === "Bar",
    kind = pie ? "pieChart" : bar ? "barChart" : "lineChart";
  const series = [s.metric ?? 1, ...(!pie && s.compare >= 0 ? [s.compare] : [])]
    .map(
      (x, i) =>
        '<c:ser><c:idx val="' +
        i +
        '"/><c:order val="' +
        i +
        '"/><c:tx><c:v>' +
        esc(rows[0]?.[x] || letter(x)) +
        "</c:v></c:tx><c:cat>" +
        reference(labels, false) +
        "</c:cat><c:val>" +
        reference(x, true) +
        "</c:val></c:ser>",
    )
    .join("");
  const axes = pie
    ? ""
    : ["catAx", "valAx"]
        .map(
          (type, i) =>
            "<c:" +
            type +
            '><c:axId val="' +
            (i + 1) +
            '"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="' +
            (i ? "l" : "b") +
            '"/><c:crossAx val="' +
            (2 - i) +
            '"/></c:' +
            type +
            ">",
        )
        .join("");
  const style = pie
    ? '<c:varyColors val="1"/>'
    : bar
      ? '<c:barDir val="col"/><c:grouping val="clustered"/>'
      : '<c:grouping val="standard"/>';
  return (
    xml +
    '<c:chartSpace xmlns:c="' +
    chart +
    '"><c:chart><c:plotArea><c:layout/><c:' +
    kind +
    ">" +
    style +
    series +
    (pie ? "" : '<c:axId val="1"/><c:axId val="2"/>') +
    "</c:" +
    kind +
    ">" +
    axes +
    '</c:plotArea><c:legend><c:legendPos val="b"/></c:legend><c:plotVisOnly val="1"/></c:chart></c:chartSpace>'
  );
}
export async function workbook(
  buffer,
  sheets,
  values,
  arrays = [],
  withReports = false,
  functions: { name: string; formula: string; localSheetId?: number }[] = [],
  pivots: import("./nativePivots").PivotParts[] = [],
) {
  const totals = new Map<string, ReturnType<typeof totalColumns>>();
  for (const sheet of sheets)
    for (const t of sheet.tables ?? [])
      if (t.totalsRow) totals.set(t.name, totalColumns(sheet, t));
  const dynamic = arrays.some((a) => Object.keys(a).length);
  if (
    !functions.length &&
    !totals.size &&
    !withReports &&
    !dynamic &&
    !sheets.some(
      (s) =>
        s.filterRules?.length ||
        s.protect ||
        s.structure ||
        s.pictures?.length ||
        Object.keys(s.sparklines || {}).length ||
        s.chart ||
        Object.values<any>(s.extras || {}).some((e) => e.note),
    )
  )
    return new Blob([buffer]);
  const z = await JSZip.loadAsync(buffer);
  const read = (path) => z.file(path)?.async("string");
  if (totals.size)
    for (const path of Object.keys(z.files).filter((k) =>
      /^xl\/tables\/[^/]+\.xml$/i.test(k),
    )) {
      const doc = new DOMParser().parseFromString(
        await read(path),
        "application/xml",
      );
      const columns = totals.get(doc.documentElement.getAttribute("name"));
      if (!columns) continue;
      Array.from(doc.getElementsByTagNameNS("*", "tableColumn")).forEach(
        (node, i) => {
          const { kind, value } = columns[i];
          node.removeAttribute("totalsRowLabel");
          node.removeAttribute("totalsRowFunction");
          if (kind === "label")
            node.setAttribute("totalsRowLabel", String(value));
          else if (kind !== "none") {
            node.setAttribute("totalsRowFunction", kind);
            if (kind === "custom") {
              const formula = doc.createElementNS(
                node.namespaceURI,
                "totalsRowFormula",
              );
              formula.textContent = value.slice(1);
              node.appendChild(formula);
            }
          }
        },
      );
      z.file(path, new XMLSerializer().serializeToString(doc));
    }
  function element(name, attrs) {
    const pairs = Object.entries(attrs)
      .filter(
        ([k, v]) => /^[a-zA-Z][a-zA-Z0-9]*$/.test(k) && typeof v === "string",
      )
      .map(([k, v]) => k + '="' + esc(v).replaceAll('"', "&quot;") + '"');
    return "<" + name + " " + pairs.join(" ") + "/>";
  }
  if (functions.length) {
    const path = "xl/workbook.xml";
    const doc = new DOMParser().parseFromString(
      await read(path),
      "application/xml",
    );
    let names = doc.getElementsByTagNameNS("*", "definedNames")[0];
    const root = doc.documentElement;
    if (!names) {
      names = doc.createElementNS(root.namespaceURI, "definedNames");
      root.insertBefore(
        names,
        Array.from(root.children).find((el) =>
          [
            "calcPr",
            "oleSize",
            "customWorkbookViews",
            "pivotCaches",
            "extLst",
          ].includes(el.localName),
        ) ?? null,
      );
    }
    for (const f of functions) {
      const node = doc.createElementNS(root.namespaceURI, "definedName");
      node.setAttribute("name", f.name);
      if (f.localSheetId != null)
        node.setAttribute("localSheetId", String(f.localSheetId));
      node.textContent = f.formula;
      names.appendChild(node);
    }
    z.file(path, new XMLSerializer().serializeToString(doc));
  }
  if (sheets[0].structure) {
    const path = "xl/workbook.xml";
    z.file(
      path,
      (await read(path)).replace(
        /<(?:bookViews|sheets)\b/,
        (tag) => element("workbookProtection", sheets[0].structure) + tag,
      ),
    );
  }
  let types = await read("[Content_Types].xml");
  if (withReports) types = await saveReports(z, sheets, types);
  if (dynamic) {
    z.file(
      "xl/metadata.xml",
      xml +
        '<metadata xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>',
    );
    types = types.replace(
      "</Types>",
      '<Override PartName="/xl/metadata.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheetMetadata+xml"/></Types>',
    );
    const path = "xl/_rels/workbook.xml.rels";
    z.file(
      path,
      (await read(path)).replace(
        "</Relationships>",
        '<Relationship Id="rIdOmegaMetadata" Type="' +
          rel +
          '/sheetMetadata" Target="metadata.xml"/></Relationships>',
      ),
    );
  }
  for (const [i, s] of sheets.entries()) {
    if (s.filterRules?.length) {
      const path = "xl/worksheets/sheet" + (i + 1) + ".xml";
      const body = (await read(path)).replace(/<autoFilter\b[^>]*\/>/, (tag) =>
        writeFilter(tag, s.filterRules),
      );
      z.file(
        path,
        /<sheetPr\b/.test(body)
          ? body.replace(/<sheetPr\b/, '<sheetPr filterMode="1"')
          : body.replace(
              /<worksheet\b[^>]*>/,
              (tag) => tag + '<sheetPr filterMode="1"/>',
            ),
      );
    }
    if (s.protect) {
      const path = "xl/worksheets/sheet" + (i + 1) + ".xml";
      z.file(
        path,
        (await read(path)).replace(
          /<\/sheetData>|<sheetData\s*\/>/,
          (tag) => tag + element("sheetProtection", s.protect),
        ),
      );
    }
    if (arrays[i] && Object.keys(arrays[i]).length) {
      const path = "xl/worksheets/sheet" + (i + 1) + ".xml";
      z.file(
        path,
        (await read(path)).replace(/<c r="([A-Z]+[0-9]+)"/g, (tag, key) =>
          arrays[i][key] ? tag + ' cm="1"' : tag,
        ),
      );
    }
    if (Object.keys(s.sparklines || {}).length) {
      const path = "xl/worksheets/sheet" + (i + 1) + ".xml";
      z.file(path, exportSparks(await read(path), s));
    }
    const notes = "xl/comments" + (i + 1) + ".xml";
    if (z.file(notes)) {
      const doc = new DOMParser().parseFromString(
        await read(notes),
        "text/xml",
      );
      const authors = doc.getElementsByTagNameNS("*", "authors")[0];
      authors.replaceChildren();
      const names = new Map();
      for (const comment of Array.from(
        doc.getElementsByTagNameNS("*", "comment"),
      )) {
        const name =
          s.extras?.[comment.getAttribute("ref")]?.author || "Omega Office";
        if (!names.has(name)) {
          names.set(name, names.size);
          const author = doc.createElementNS(authors.namespaceURI, "author");
          author.textContent = name;
          authors.append(author);
        }
        comment.setAttribute("authorId", String(names.get(name)));
      }
      z.file(notes, new XMLSerializer().serializeToString(doc));
    }
    if (s.pictures?.some((pic) => pic.alt)) {
      const refs = await read(
        "xl/worksheets/_rels/sheet" + (i + 1) + ".xml.rels",
      );
      const part = refs?.match(
        /Target="\.\.\/(drawings\/drawing\d+\.xml)"/,
      )?.[1];
      if (part) {
        const path = "xl/" + part;
        let index = 0;
        z.file(
          path,
          (await read(path)).replace(/<xdr:cNvPr\b/g, (tag) => {
            const alt = s.pictures[index++]?.alt;
            return alt
              ? tag +
                  ' descr="' +
                  esc(alt).replaceAll('"', "&quot;").replaceAll("\n", "&#10;") +
                  '"'
              : tag;
          }),
        );
      }
    }
    if (!s.chart) continue;
    const n = i + 1,
      part = "xl/worksheets/sheet" + n + ".xml",
      rels = "xl/worksheets/_rels/sheet" + n + ".xml.rels";
    const prefix =
      xml + '<Relationships xmlns="' + ns + 'package/2006/relationships">';
    const links = (await read(rels)) || prefix + "</Relationships>";
    const existing = links.match(
      /Target="\.\.\/drawings\/drawing(\d+)\.xml"/,
    )?.[1];
    const id =
      existing ||
      String(sheets.some((t) => t.pictures?.length) ? sheets.length + n : n);
    const shape = "xl/drawings/drawing" + id + ".xml",
      drawingRels = "xl/drawings/_rels/drawing" + id + ".xml.rels",
      graph = "xl/charts/chart" + n + ".xml";
    if (!existing) {
      z.file(
        part,
        (await read(part)).replace(
          /<(?:legacyDrawing|tableParts|extLst)\b|<\/worksheet>/,
          '<drawing r:id="rIdOmega"/>$&',
        ),
      );
      z.file(
        rels,
        links.replace(
          "</Relationships>",
          '<Relationship Id="rIdOmega" Type="' +
            rel +
            '/drawing" Target="../drawings/drawing' +
            id +
            '.xml"/></Relationships>',
        ),
      );
      types = types.replace(
        "</Types>",
        '<Override PartName="/' +
          shape +
          '" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>',
      );
    }
    const drawing =
      (await read(shape)) ||
      xml +
        '<xdr:wsDr xmlns:xdr="' +
        ns +
        'drawingml/2006/spreadsheetDrawing"></xdr:wsDr>';
    const frame =
      '<xdr:oneCellAnchor xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:from><xdr:col>5</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="4572000" cy="2667000"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="1001" name="Chart"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="' +
      chart +
      '"><c:chart xmlns:c="' +
      chart +
      '" xmlns:r="' +
      rel +
      '" r:id="rIdOmegaChart"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>';
    z.file(shape, drawing.replace("</xdr:wsDr>", frame + "</xdr:wsDr>"));
    const refs = (await read(drawingRels)) || prefix + "</Relationships>";
    z.file(
      drawingRels,
      refs.replace(
        "</Relationships>",
        '<Relationship Id="rIdOmegaChart" Type="' +
          rel +
          '/chart" Target="../charts/chart' +
          n +
          '.xml"/></Relationships>',
      ),
    );
    z.file(graph, chartXml(s, values[i]));
    types = types.replace(
      "</Types>",
      '<Override PartName="/' +
        graph +
        '" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>',
    );
  }
  // ExcelJS emits editAs on one-cell anchors. Only two-cell anchors allow it.
  for (const part of Object.keys(z.files).filter((path) =>
    /^xl\/drawings\/drawing\d+\.xml$/.test(path),
  )) {
    const drawing = await read(part);
    z.file(
      part,
      drawing.replace(/(<xdr:oneCellAnchor\b[^>]*?) editAs="[^"]*"/g, "$1"),
    );
  }
  if (pivots.length)
    types = await (
      await import("./nativePivots")
    ).writePivots(z, pivots, types);
  z.file("[Content_Types].xml", types);
  return z.generateAsync({ type: "blob", compression: "DEFLATE" });
}
export async function chartsOf(bytes) {
  const z = await JSZip.loadAsync(bytes),
    charts = {};
  for (const part of Object.keys(z.files).filter((k) =>
    /^xl\/charts\/chart\d+.xml$/.test(k),
  )) {
    const doc = new DOMParser().parseFromString(
      await z.file(part).async("string"),
      "text/xml",
    );
    const tags = (el, k) =>
      Array.from<Element>(el?.getElementsByTagNameNS("*", k) ?? []);
    const formulas = tags(doc, "ser").map((s) => [
      tags(tags(s, "cat")[0], "f")[0]?.textContent,
      tags(tags(s, "val")[0], "f")[0]?.textContent,
    ]);
    const match = (f) =>
      f?.replaceAll("$", "").match(/^(.+)!([A-Z]+)(\d+):[A-Z]+(\d+)$/);
    const r = match(formulas[0]?.[1]),
      label = match(formulas[0]?.[0]),
      compare = match(formulas[1]?.[1]);
    if (!r || !label) continue;
    const name = r[1].replace(/^'|'$/g, "").replaceAll("''", "'");
    const kind = tags(doc, "barChart").length
      ? "Bar"
      : tags(doc, "pieChart").length
        ? "Pie"
        : tags(doc, "lineChart").length
          ? "Line"
          : null;
    if (kind)
      charts[name] = {
        chart: kind,
        labels: column(label[2]),
        metric: column(r[2]),
        start: +r[3] - 1,
        count: Math.min(1000, +r[4] - r[3] + 1),
        compare: compare ? column(compare[2]) : -1,
      };
  }
  return charts;
}

// Read classic Excel notes independently of VML layout and part naming.
export async function normalizeNotes(bytes: ArrayBuffer) {
  const zip = await JSZip.loadAsync(bytes),
    descriptions = new Map(),
    notes = {},
    sparks = new Map();
  let changed = false;
  const parse = async (path) =>
    new DOMParser().parseFromString(
      await zip.file(path).async("string"),
      "text/xml",
    );
  const tags = (node, name) =>
    Array.from<Element>(node.getElementsByTagNameNS("*", name));
  const book = await parse("xl/workbook.xml");
  // ExcelJS treats defined names as cell ranges. Extract workbook LAMBDAs
  // first to avoid losing them or creating bogus ranges from their bodies.
  const functions = [];
  const namedSpills = [];
  let skippedFunctions = false;
  const orderedSheets = tags(book, "sheet");
  for (const node of tags(book, "definedName")) {
    const formula = node.textContent.trim().replace(/^=/, "");
    const target = spillDefinition(formula);
    if (target) {
      const name = node.getAttribute("name");
      const sheet = orderedSheets
        .find(
          (s) =>
            s.getAttribute("name")?.toUpperCase() ===
            target.sheet.toUpperCase(),
        )
        ?.getAttribute("name");
      if (
        !node.hasAttribute("localSheetId") &&
        sheet &&
        name &&
        validName(name.toUpperCase()) &&
        namedSpills.length < 4096
      )
        namedSpills.push({ name, sheet, ref: target.ref });
      else skippedFunctions = true;
      node.remove();
      changed = true;
      continue;
    }
    if (!/^(?:_xlfn\.)?LAMBDA\s*\(/i.test(formula)) continue;
    const name = node.getAttribute("name");
    const id = node.getAttribute("localSheetId");
    const sheet =
      id == null ? undefined : orderedSheets[Number(id)]?.getAttribute("name");
    if (
      (id != null && (!/^\d+$/.test(id) || !sheet)) ||
      !name ||
      functions.length >= 4096 ||
      formula.length > 8191
    )
      skippedFunctions = true;
    else functions.push({ name, formula, sheet });
    node.remove();
    changed = true;
  }
  if (changed)
    zip.file("xl/workbook.xml", new XMLSerializer().serializeToString(book));
  const attrs = (el: Element) =>
    el &&
    Object.fromEntries(
      Array.from(el.attributes)
        .filter((a) => !a.namespaceURI)
        .map((a) => [a.name, a.value]),
    );
  const structure = attrs(tags(book, "workbookProtection")[0]),
    filters = new Map(),
    protections = new Map();
  const nativePivots = new Map<string, any[]>();
  const sheets = tags(book, "sheet");
  const rels = tags(await parse("xl/_rels/workbook.xml.rels"), "Relationship");
  const readPivot = pivotReader(zip, book, rels, sheets);
  for (const sheet of sheets) {
    const ref = rels
      .find((n) => n.getAttribute("Id") === sheet.getAttribute("r:id"))
      ?.getAttribute("Target");
    if (!ref) continue;
    const name = ref.split("/").pop(),
      path = "xl/worksheets/_rels/" + name + ".rels";
    const worksheet = zip.file("xl/worksheets/" + name);
    if (worksheet) {
      const body = await worksheet.async("string");
      if (body.includes("filterColumn")) {
        const root = new DOMParser().parseFromString(
          body,
          "application/xml",
        ).documentElement;
        const node = Array.from(root.children).find(
          (n) => n.localName === "autoFilter",
        );
        if (node) filters.set(sheet.getAttribute("name"), readFilter(node));
      }
      if (body.includes("sheetProtection")) {
        const doc = new DOMParser().parseFromString(body, "application/xml");
        protections.set(
          sheet.getAttribute("name"),
          attrs(tags(doc, "sheetProtection")[0]),
        );
      }
      if (body.includes("sparklineGroup")) {
        const title = sheet.getAttribute("name");
        sparks.set(
          title,
          importSparks(
            new DOMParser().parseFromString(body, "application/xml"),
            title,
          ),
        );
      }
    }
    if (!zip.file(path)) continue;
    const xml = await parse(path);
    let rewrite = false;
    for (const rel of tags(xml, "Relationship")) {
      const type = rel.getAttribute("Type")?.split("/").pop();
      if (type === "pivotTable") {
        const title = sheet.getAttribute("name");
        if (!nativePivots.has(title)) nativePivots.set(title, []);
        const view = await readPivot(rel);
        if (view) nativePivots.get(title).push(view);
      }
      if (type === "drawing" && rel.getAttribute("TargetMode") !== "External") {
        const part =
          "xl/drawings/" + rel.getAttribute("Target")?.split("/").pop();
        if (zip.file(part))
          descriptions.set(
            sheet.getAttribute("name"),
            tags(await parse(part), "pic").map(
              (pic) => tags(pic, "cNvPr")[0]?.getAttribute("descr") || "",
            ),
          );
      }
      if (!["comments", "vmlDrawing"].includes(type)) continue;
      if (
        type === "comments" &&
        rel.getAttribute("TargetMode") !== "External"
      ) {
        const target = rel.getAttribute("Target");
        const part = target.startsWith("/")
          ? target.slice(1)
          : "xl/" + target.replace(/^\.\.\//, "");
        if (zip.file(part)) {
          const comments = await parse(part),
            authors = tags(comments, "author");
          const map = (notes[sheet.getAttribute("sheetId")] = {});
          for (const c of tags(comments, "comment")) {
            const key = c.getAttribute("ref");
            if (/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(key))
              map[key] = {
                note: tags(c, "t")
                  .map((n) => n.textContent)
                  .join(""),
                author: authors[+c.getAttribute("authorId")]?.textContent,
              };
          }
        }
      }
      rel.remove();
      rewrite = true;
    }
    if (rewrite) {
      zip.file(path, new XMLSerializer().serializeToString(xml));
      changed = true;
    }
  }
  // ExcelJS expects flat tableColumn elements and an explicit header count.
  // Normalize its private input copy. Excel keeps the formulas in worksheet
  // cells as well, so the original archive and its calculated values are safe.
  for (const path of Object.keys(zip.files).filter((k) =>
    /^xl\/tables\/[^/]+\.xml$/i.test(k),
  )) {
    const doc = await parse(path),
      root = doc.documentElement;
    let rewrite = false;
    if (!root.hasAttribute("headerRowCount")) {
      root.setAttribute("headerRowCount", "1");
      rewrite = true;
    }
    for (const col of Array.from(
      doc.getElementsByTagNameNS("*", "tableColumn"),
    )) {
      if (!col.children.length) continue;
      col.replaceChildren();
      rewrite = true;
    }
    if (rewrite) {
      zip.file(path, new XMLSerializer().serializeToString(doc));
      changed = true;
    }
  }
  return {
    notes,
    namedSpills,
    functions,
    skippedFunctions,
    sparks,
    structure,
    protections,
    filters,
    descriptions,
    nativePivots,
    reportData: await readReports(zip, rels, sheets),
    embeddedModel: Object.keys(zip.files).some((p) =>
      /^xl\/model\/[^/]+\.data$/i.test(p),
    ),
    bytes: changed ? await zip.generateAsync({ type: "arraybuffer" }) : bytes,
  };
}
