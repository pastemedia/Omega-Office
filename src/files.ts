import { objectName } from "./morph";
import { groupFormula } from "./groupFormula";
import {needsSectionPdf,sectionPdf} from "./sectionPdf";
import { expandTrim } from "./spillReferences";
import { spillAnchor, qualifiedSpill, spillNames } from "./spillNames";
import { spillSyntax } from "./spillReferences";
import { runningParts, folioFormat, folioStart, readFooter } from "./folio";
import { applyFilter } from "./worksheetFilter";
import { slideSize, validSlideSize, wide } from "./slideSize";
import { groupXml } from "./slideGroups";
import { layoutReader, placeObject } from "./pptxLayout";
import { readColumns, gapTwips, tracks } from "./writerColumns";
import { addSound, readSound } from "./transitionSound";
import { selectTransition, readTransition, transitionXml } from "./transitions";
import { readSlideTiming, addSlideTiming } from "./pptxTiming";
import { sheetImages } from "./sheetPictures";
import { parseDrawing, saveDrawings, Drawing } from "./drawingModel";
import { saveSources, sourceTag } from "./bibliography";
import { stamp } from "./pageArt";
import { refreshLinks, resolved } from "./styleLinks";
import { rectangle } from "./ranges";
import { richWord, hex } from "./wordImport";
import { decoration } from "./model";
import { manuscript, thread } from "./review";
import { workbook, chartsOf, normalizeNotes } from "./xlsx";
import {
  letter,
  prefix,
  column as colNum,
  rowNum,
  sheetColumns,
  COLUMNS,
} from "./coordinates";
import { validate } from "./validate";
import {
  clean,
  project,
  sheet,
  slide,
  dataURL,
  download,
  renderSlide,
  scene,
} from "./model";
import Papa from "papaparse";
import JSZip from "jszip";
import { themeWriter } from "./themeExport";
import {
  validFunctions,
  workbookFunctions,
  functionScopes,
  isFunctionArray,
  functionLookup,
} from "./workbookFunctions";
import { localFormula } from "./localFormula";
import { arrayFormula, calculator } from "./engine";
export const addr = (x: number, y: number) => letter(x) + (y + 1);
function excelFormula(
  text: string,
  writing: boolean,
  functions?: ReadonlyMap<string, string>,
) {
  if (writing) text = expandTrim(text);
  text = spillSyntax(text, writing);
  text = localFormula(text, writing ? "write" : "read", functions);
  text = groupFormula(text, writing ? "write" : "read");
  // Excel writes the long form of a table's current-row selector to OOXML.
  if (writing && text.includes("[@"))
    text = text.replace(
      /"(?:""|[^"])*"|'(?:''|[^'])*'|\[@(?:\[([^\[\]]+)\]|([^\[\]]+))\]/g,
      (token, quoted, simple) =>
        token.startsWith("[@")
          ? "[[#This Row],[" + (quoted ?? simple) + "]]"
          : token,
    );

  return text.replace(
    /"(?:""|[^"])*"|\b(?:_xlfn\.(?:_xlws\.)?)?(?:AGGREGATE|SEQUENCE|RANDARRAY|DBCS|ERF\.PRECISE|ERFC\.PRECISE|PERCENTOF|UNIQUE|SORT|SORTBY|VALUETOTEXT|ARRAYTOTEXT|FILTER|TEXTJOIN|XLOOKUP|CONCAT|XMATCH|GROUPBY|PIVOTBY|TRIMRANGE|TEXTSPLIT|TEXTAFTER|TEXTBEFORE|HSTACK|VSTACK|TAKE|DROP|CHOOSEROWS|CHOOSECOLS|WRAPROWS|WRAPCOLS|EXPAND|TOROW|TOCOL|PERMUTATIONA|BINOM\.DIST\.RANGE|NUMBERVALUE|PERCENTRANK\.INC|PERCENTRANK\.EXC|PERCENTILE\.INC|PERCENTILE\.EXC|QUARTILE\.INC|QUARTILE\.EXC|MODE\.SNGL|MODE\.MULT|RANK\.EQ|RANK\.AVG|FORECAST\.LINEAR|LET|LAMBDA|ISOMITTED|MAP|BYROW|BYCOL|REDUCE|SCAN|MAKEARRAY|IFS|SWITCH|MAXIFS|MINIFS)(?=\()/gi,
    (token) => {
      if (token.startsWith('"')) return token;
      const fn = token.replace(/^_xlfn\.(?:_xlws\.)?/i, "").toUpperCase();
      return writing
        ? (/^(FILTER|SORT)$/.test(fn) ? "_xlfn._xlws." : "_xlfn.") + fn
        : fn;
    },
  );
}
export function grid(s: any) {
  const rows: any[][] = [[]];
  for (const [k, v] of Object.entries(s.cells)) {
    const y = rowNum(k) - 1,
      x = colNum(k);
    (rows[y] ??= [])[x] = v;
  }
  return rows;
}
export function calculate(sheets: any[], arrays?: any[]): any[][][] {
  if (
    !sheets.some((s) =>
      Object.values(s.cells).some(
        (v) => typeof v === "string" && v.startsWith("="),
      ),
    )
  )
    return sheets.map((s) => {
      const rows = grid(s);
      for (const key of Object.keys(rows))
        rows[key] = rows[key].map((v) =>
          typeof v === "string" && v.trim() !== "" && String(+v) === v ? +v : v,
        );
      return rows;
    });
  const engine = calculator();
  try {
    const result = engine.run(sheets);
    if (arrays) arrays.push(...engine.arrays());
    return result;
  } finally {
    engine.dispose();
  }
}
function csv(s) {
  const rows = grid(s),
    out = [],
    width = Math.max(
      1,
      Object.keys(s.cells).reduce((m, k) => Math.max(m, colNum(k) + 1), 0),
    );
  let pos = 0;
  for (const k of Object.keys(rows)) {
    const y = +k;
    if (y > pos) out.push("\r\n".repeat(y - pos));
    out.push(
      Papa.unparse([Array.from({ length: width }, (_, x) => rows[y][x] ?? "")]),
    );
    pos = y;
  }
  return new Blob(out);
}
async function readSlides(file: File) {
  let zip = await JSZip.loadAsync(file);
  const xml = async (path: string) =>
    new DOMParser().parseFromString(
      (await zip.file(path)?.async("string")) || "<root/>",
      "text/xml",
    );
  const tags = (n: any, t: string) =>
    Array.from<Element>(n.getElementsByTagNameNS("*", t));
  const attr = (e: any, k: string) => e?.getAttribute(k);
  const rels = async (p: string) =>
    Object.fromEntries(
      tags(await xml(p), "Relationship")
        .filter((e) => e.getAttribute("TargetMode") !== "External")
        .map((e) => [attr(e, "Id"), attr(e, "Target")]),
    );
  let pres = await xml("ppt/presentation.xml"),
    size = tags(pres, "sldSz")[0],
    dimensions = {
      width: +attr(size, "cx") / 12700,
      height: +attr(size, "cy") / 12700,
    },
    pageSize = validSlideSize(dimensions) ? dimensions : wide,
    sx = pageSize.width / (+attr(size, "cx") || 12192000),
    sy = pageSize.height / (+attr(size, "cy") || 6858000);
  const order = await rels("ppt/_rels/presentation.xml.rels");
  const soundCache = new Map<string, string>();
  const slides = [];
  const layoutFor = layoutReader(xml);
  const mediaCache = new Map<string, string>();
  const layerLinks = new Map<string, Awaited<ReturnType<typeof rels>>>();
  async function relationships(owner: string) {
    if (!layerLinks.has(owner))
      layerLinks.set(
        owner,
        await rels(owner.replace(/([^/]+)$/, "_rels/$1.rels")),
      );
    return layerLinks.get(owner);
  }
  for (const id of tags(pres, "sldId")) {
    let path = order[attr(id, "r:id")].replace(/^\/ppt\//, "");
    let doc = await xml("ppt/" + path),
      links = await rels("ppt/slides/_rels/" + path.split("/").pop() + ".rels");
    const inherited = await layoutFor("ppt/" + path, doc);
    const pic = async (el: any, refs = links) => {
      let target = refs[attr(tags(el, "blip")[0], "r:embed")];
      if (!target) return;
      const key = "ppt/media/" + target.split("/").pop();
      const f = zip.file(key);
      if (!f) return;
      if (!mediaCache.has(key)) {
        const type = /png$/i.test(target)
          ? "png"
          : /gif$/i.test(target)
            ? "gif"
            : "jpeg";
        mediaCache.set(
          key,
          "data:image/" + type + ";base64," + (await f.async("base64")),
        );
      }
      return mediaCache.get(key);
    };
    const s = { ...slide(), pageSize };
    if (inherited.bg) {
      const owner = inherited.backgroundPath;
      const refs = owner === "ppt/" + path ? links : await relationships(owner);
      s.bg =
        (await pic(inherited.bg, refs)) ||
        inherited.backgroundColor ||
        "#ffffff";
    }
    const targets = new Map();
    const artwork = [];
    for (const { shape, owner, frame } of [
      ...inherited.artwork,
      ...inherited.objects,
    ]) {
      const refs = owner ? await relationships(owner) : links;
      const style = inherited.shape(shape);
      const { pos, size } = style;
      if (
        owner &&
        (!pos || !size || +attr(size, "cx") <= 0 || +attr(size, "cy") <= 0)
      )
        continue;
      const underline = style.attr("u");
      let item: any = {
        ...placeObject(frame, style, sx, sy),
        bold: ["1", "true"].includes(style.attr("b")),
        italic: ["1", "true"].includes(style.attr("i")),
        underline: !!underline && underline !== "none",
        font: style.font || undefined,
        align: { ctr: "center", r: "right" }[style.align] || "left",
        objectName: objectName(attr(tags(shape, "cNvPr")[0], "name")),
        alt: attr(tags(shape, "cNvPr")[0], "descr") || "",
        size: +style.attr("sz") * 0.01 || 32,
        color: style.textColor || "#182236",
      };
      item.text = tags(shape, "p")
        .map((p) =>
          tags(p, "t")
            .map((t) => t.textContent)
            .join(""),
        )
        .join("\n");
      if (shape.localName === "pic") {
        if (
          owner &&
          !/\.(?:jpe?g|png|gif)$/i.test(
            refs[attr(tags(shape, "blip")[0], "r:embed")],
          )
        )
          continue;
        item.src = await pic(shape, refs);
        const media = links[attr(tags(shape, "videoFile")[0], "r:link")];
        if (media && /\.mp4$/i.test(media)) {
          const clip = zip.file("ppt/media/" + media.split("/").pop());
          if (clip)
            item.video =
              "data:video/mp4;base64," + (await clip.async("base64"));
        }
        if (!item.src) continue;
      } else if (!item.text) {
        if (!tags(shape, "solidFill").length) continue;
        if (
          owner &&
          (!style.fill ||
            !["rect", null, undefined].includes(
              attr(tags(shape, "prstGeom")[0], "prst"),
            ))
        )
          continue;
        item.shape = true;
        item.color = style.fill || item.color;
      }
      if (owner) {
        if (
          item.text &&
          style.fill &&
          attr(tags(shape, "prstGeom")[0], "prst") === "rect"
        )
          artwork.push({ ...item, text: "", shape: true, color: style.fill });
        artwork.push(item);
        continue;
      }
      const shapeId = attr(tags(shape, "cNvPr")[0], "id");
      if (shapeId) targets.set(shapeId, item);
      s.items.push(item);
    }
    if (artwork.length) Object.assign(s, { artwork });
    if (["0", "false", "off"].includes(attr(doc.documentElement, "show")))
      Object.assign(s, { hidden: true });
    readSlideTiming(doc, targets);
    const transition = selectTransition(tags(doc, "transition"));
    Object.assign(
      s,
      readTransition(transition),
      await readSound(transition, links, zip, soundCache),
    );
    const notes = Object.values(links).find(
      (v) => typeof v === "string" && v.includes("/notesSlides/"),
    );
    if (typeof notes === "string") {
      const doc = await xml("ppt/notesSlides/" + notes.split("/").pop());
      (s as any).notes = tags(doc, "sp")
        .filter((v) => attr(tags(v, "ph")[0], "type") === "body")
        .flatMap((v) =>
          tags(v, "p").map((p) =>
            tags(p, "t")
              .map((t) => t.textContent)
              .join(""),
          ),
        )
        .join("\n");
    }
    slides.push(s);
  }
  if (!slides.length) throw Error("No readable slides");
  return slides;
}
export async function openFile(file: File, retainModel?: (original:File)=>void) {
  const ext = file.name.split(".").pop()!.toLowerCase(),
    name = file.name.replace(/\.[^.]*$/, "");
  if (["xls", "ods", "json"].includes(ext))
    return (await import("./legacy")).legacy(file, name, ext);
  if (ext === "omega") {
    let p = JSON.parse(await file.text());
    validate(p);

    return project(p.type, String(p.name), p.data);
  }
  if (["rtf", "odt", "doc"].includes(ext))
    return project(0, name, {
      html: clean(await (await import("./exchange")).importText(file, ext)),
      margin: 70,
      warnings: [
        "Text conversion from " +
          ext.toUpperCase() +
          " may omit graphics and formatting. Keep your original.",
      ],
    });
  if (ext === "docx" || ext === "txt") {
    let html = "",
      layout: any = { margin: 70 };
    if (ext === "docx") {
      const m = (await import("mammoth/mammoth.browser.js")).default;
      const input = await file.arrayBuffer();
      const zip = await JSZip.loadAsync(input);
      const xml = new DOMParser().parseFromString(
        await zip.file("word/document.xml").async("string"),
        "text/xml",
      );
      const tag = (n) => xml.getElementsByTagNameNS("*", n)[0];
      const color = tag("background")?.getAttribute("w:color");
      if (/^[a-f0-9]{6}$/i.test(color || "")) layout.pageColor = "#" + color;
      const edge = tag("pgBorders")?.getElementsByTagNameNS("*", "top")[0];
      const border = edge?.getAttribute("w:color");
      if (
        /^[a-f0-9]{6}$/i.test(border || "") &&
        !["nil", "none"].includes(edge.getAttribute("w:val"))
      )
        layout.pageBorder = "#" + border;
      if (tag("lnNumType")) layout.lineNumbers = true;
      Object.assign(
        layout,
        readColumns(tag("sectPr")?.getElementsByTagNameNS("*", "cols")[0]),
      );
      const relsDoc = new DOMParser().parseFromString(
        (await zip.file("word/_rels/document.xml.rels")?.async("string")) ||
          "<r/>",
        "text/xml",
      );
      const parts = new Map(
        Array.from(relsDoc.getElementsByTagNameNS("*", "Relationship"), (e) => [
          e.getAttribute("Id"),
          e.getAttribute("Target"),
        ]),
      );
      const sectionNodes = Array.from(
        xml.getElementsByTagNameNS("*", "sectPr"),
      );
      const readPart = async (
        part,
        type = "default",
        section = sectionNodes[0],
        fields = layout,
      ) => {
        const ref = Array.from(section?.children ?? []).find(
          (n) =>
            n.localName === part + "Reference" &&
            n.getAttribute("w:type") === type,
        );
        if (!ref) return undefined;
        const target = parts.get(ref?.getAttribute("r:id"));
        const f = target
          ? zip.file(
              target.startsWith("/") ? target.slice(1) : "word/" + target,
            )
          : undefined;
        if (!f) return "";
        const x = new DOMParser().parseFromString(
          await f.async("string"),
          "text/xml",
        );
        if (part === "header") {
          const art = Array.from(x.getElementsByTagNameNS("*", "docPr")).find(
            (n) => n.getAttribute("name") === "OmegaWatermark",
          );
          if (art && fields === layout)
            layout.watermark = (art.getAttribute("descr") || "").slice(0, 80);
        }
        if (part === "footer") {
          const footer = readFooter(x);
          if (type === "default") {
            fields.numbers = footer.numbers;
            fields.pageCount = footer.pageCount;
            fields.sectionCount = footer.sectionCount;
          } else if(type==="first"){
            fields.firstNumbers=footer.numbers;
            fields.firstPageCount=footer.pageCount;
            fields.firstSectionCount=footer.sectionCount;
          } else if (type === "even") {
            fields.evenNumbers = footer.numbers;
            fields.evenPageCount = footer.pageCount;
            fields.evenSectionCount = footer.sectionCount;
          }
          return footer.footer;
        }
        return Array.from(x.getElementsByTagNameNS("*", "t"))
          .filter((el) => !el.closest("fldSimple"))
          .map((el) => el.textContent)
          .join("")
          .trimEnd();
      };
      function hasTitle(section:Element){
        const title=Array.from(section?.children??[]).find(n=>n.localName==="titlePg");
        return !!title&&!["0","false","off"].includes(title.getAttribute("w:val"));
      }
      layout.titlePage=hasTitle(sectionNodes[0]);
      layout.firstHeader=await readPart("header","first");
      layout.firstFooter=await readPart("footer","first");
      layout.header = await readPart("header");
      layout.footer = await readPart("footer");
      const settingsFile = zip.file("word/settings.xml");
      if (settingsFile) {
        const settings = new DOMParser().parseFromString(
          await settingsFile.async("string"),
          "text/xml",
        );
        for (const name of [
          "mirrorMargins",
          "gutterAtTop",
          "evenAndOddHeaders",
        ]) {
          const setting = settings.getElementsByTagNameNS("*", name)[0];
          if (
            setting &&
            !["0", "false", "off"].includes(
              setting.getAttributeNS(setting.namespaceURI, "val"),
            )
          )
            layout[name] = true;
        }
      }
      if (layout.evenAndOddHeaders) {
        layout.evenHeader = await readPart("header", "even");
        layout.evenFooter = await readPart("footer", "even");
      }
      const sectionText = [];
      for (const section of sectionNodes.slice(1)) {
        const attrs: Record<string, string> = {};
        if(hasTitle(section))attrs.titlePage="true";
        for (const [name, key, , numbers, total, local] of runningParts) {
          const even = name.startsWith("even");
          if (even && !layout.evenAndOddHeaders) continue;
          const fields = {};
          const text = await readPart(
            numbers ? "footer" : "header",
            even ? "even" : name.startsWith("first")?"first":"default",
            section,
            fields,
          );
          if (text === undefined) continue;
          attrs[key] = text;
          if (numbers) {
            attrs[numbers] = String(!!fields[numbers]);
            attrs[total] = String(!!fields[total]);
            attrs[local] = String(!!fields[local]);
          }
        }
        sectionText.push(attrs);
      }
      for (const name of ["header", "footer", "gutter"]) {
        const val = tag("pgMar")?.getAttribute("w:" + name);
        if (val != null && /^\d+$/.test(val) && Number(val) <= 14400)
          layout[name + "Twips"] = Number(val);
      }
      const margin = +tag("pgMar")?.getAttribute("w:left");
      if (margin > 0) layout.margin = Math.min(180, Math.round(margin / 15));
      const width = +tag("pgSz")?.getAttribute("w:w"),
        height = +tag("pgSz")?.getAttribute("w:h");
      layout.landscape =
        width > height || tag("pgSz")?.getAttribute("w:orient") === "landscape";
      layout.paper = Math.min(width, height) === 12240 ? "Letter" : "A4";
      if (tag("pgMar"))
        layout.insets = Object.fromEntries(
          ["left", "right", "top", "bottom"].map((side) => [
            side,
            Math.min(
              240,
              Math.abs(
                Number(tag("pgMar").getAttribute("w:" + side) ?? margin) / 15,
              ),
            ),
          ]),
        );

      const line = +tag("spacing")?.getAttribute("w:line");
      if (
        line >= 240 &&
        line <= 720 &&
        !["exact", "atLeast"].includes(
          tag("spacing")?.getAttribute("w:lineRule"),
        )
      )
        layout.spacing = line / 240;
      if (tag("ins") || tag("del")) {
        const version = (original: boolean) => {
          const doc = xml.cloneNode(true) as XMLDocument;
          for (const t of ["ins", "del"])
            for (const n of Array.from(doc.getElementsByTagNameNS("*", t))) {
              if ((t === "ins") === original) n.remove();
              else n.replaceWith(...Array.from(n.childNodes));
            }
          for (const n of Array.from(
            doc.getElementsByTagNameNS("*", "delText"),
          )) {
            const t = doc.createElementNS(n.namespaceURI, "w:t");
            t.textContent = n.textContent;
            n.replaceWith(t);
          }
          return doc;
        };
        layout.baseline = clean(
          await richWord(
            await JSZip.loadAsync(input),
            version(true),
            m,
            {},
            sectionText,
          ),
        );
        html = await richWord(zip, version(false), m, layout, sectionText);
        layout.warnings = [
          ...(layout.warnings || []),
          "Word text revisions became a review comparison. Original authors, dates and formatting revisions are omitted.",
        ];
      } else html = await richWord(zip, xml, m, layout, sectionText);
    } else {
      let pre = document.createElement("pre");
      pre.textContent = await file.text();
      html = pre.outerHTML;
    }
    return project(0, name, { html: clean(html), ...layout });
  }
  if (ext === "csv") {
    let s: any = sheet();
    Papa.parse<string[]>(await file.text(), {
      skipEmptyLines: false,
    }).data.forEach((row, y) =>
      row.forEach((v, x) => {
        if (x >= COLUMNS || y >= 1048576)
          throw Error("Limit of 16384 columns and 1048576 rows");
        s.cells[addr(x, y)] = v;
      }),
    );
    return project(1, name, [s]);
  }
  if (ext === "xlsx" || ext === "xlsm") {
    const Excel = (await import("exceljs")).default;
    const wb = new Excel.Workbook();
    const bytes = await file.arrayBuffer();
    const charts = await chartsOf(bytes);
    const normalized = await normalizeNotes(bytes);
    await wb.xlsx.load(normalized.bytes);
    // Keep an immutable snapshot for this tab only. Never put the original
    // workbook, model or VBA project in project JSON or autosave.
    if (normalized.embeddedModel && bytes.byteLength <= 64000000)
      retainModel?.(new File([bytes], file.name));
    const namedSheets = wb.worksheets.map((ws) => ({
      name: ws.name,
      names: Object.fromEntries(
        normalized.namedSpills
          .filter((f) => f.sheet === ws.name)
          .map((f) => [f.name, f.ref]),
      ),
    }));
    const expandNames = spillNames(namedSheets);
    const functions = [],
      locals = new Map<string, any[]>();
    for (const f of normalized.functions) {
      const item = {
        name: f.name,
        formula: "=" + excelFormula(f.formula, false),
      };
      const target = f.sheet ? (locals.get(f.sheet) ?? []) : functions;
      if (validFunctions([...target, item])) {
        target.push(item);
        if (f.sheet) locals.set(f.sheet, target);
      } else normalized.skippedFunctions = true;
    }
    const scopes = functionScopes(
      wb.worksheets.map((ws, i) => ({
        name: ws.name,
        functions: i ? undefined : functions,
        localFunctions: locals.get(ws.name),
      })),
    );
    if (!wb.worksheets.length) throw Error("Empty workbook");
    return project(
      1,
      name,
      wb.worksheets.map((ws, i) => {
        const s: any = { ...sheet(ws.name), ...charts[ws.name] };
        s.formats = {};
        s.pictures = sheetImages(ws, wb, normalized.descriptions.get(ws.name));
        if (!i && normalized.structure) s.structure = normalized.structure;
        s.protect = normalized.protections.get(ws.name);
        s.sparklines = normalized.sparks.get(ws.name) || {};
        s.extras = normalized.notes[ws.id] || {};
        s.rowSettings = {};
        const model = ws.model as any;
        if (ext === "xlsm")
          s.warning =
            "XLSM imported as a copy. Macros are omitted and never run.";
        if (normalized.embeddedModel)
          s.warning =
            (s.warning ? s.warning + " " : "") +
            "Power Pivot data is omitted from standard exports and Omega projects. " +
            (bytes.byteLength <= 64000000
              ? "For value edits use Export → Power Pivot copy while the original tab is open, or Edit a copy on the original file."
              : "The original exceeds the 64 MB limit for model-preserving copies.");
        if (normalized.nativePivots.has(ws.name)) {
          s.nativeViews = normalized.nativePivots.get(ws.name);
          s.warning =
            (s.warning ? s.warning + " " : "") +
            "Native PivotTables open as saved cells. " +
            (s.nativeViews.length
              ? "Use Copy pivot to rebuild a supported report on a new sheet. "
              : "Keep the original workbook for refresh. ") +
            "Standard XLSX export omits native pivot settings.";
        }
        const config = normalized.reportData.reports.get(ws.name);
        if (config) Object.assign(s, config);
        if (!i && normalized.reportData.skipped)
          s.warning =
            (s.warning ? s.warning + " " : "") +
            "Some custom workbook data could not be restored. Check report settings before saving.";
        if (!i && functions.length) s.functions = functions;
        if (locals.has(ws.name)) s.localFunctions = locals.get(ws.name);
        if (!i && normalized.skippedFunctions)
          s.warning =
            (s.warning ? s.warning + " " : "") +
            "Some unsupported names or functions were omitted.";
        s.names = namedSheets[i].names;
        for (const { name, ranges } of wb.definedNames.model) {
          if (ranges.length !== 1 || name.startsWith("_xlnm.")) continue;
          const ref = ranges[0],
            pos = ref.lastIndexOf("!"),
            range = rectangle(ref.slice(pos + 1).replaceAll("$", ""));
          if (
            pos > 0 &&
            ref.slice(0, pos).replace(/^'|'$/g, "").replaceAll("''", "'") ===
              s.name &&
            range?.size <= 20000
          )
            s.names[name] = range.ref;
        }
        s.tables = (ws as any)
          .getTables()
          .map((t) => t.model || t)
          .filter((t) => {
            const box = rectangle(t.tableRef || "");
            return (
              t.headerRow !== false &&
              box?.size <= 20000 &&
              (!t.totalsRow || box.bottom > box.y)
            );
          })
          .map((t) => ({
            name: t.name,
            ref: t.tableRef,
            totalsRow: !!t.totalsRow,
          }));
        s.printHeader = ws.headerFooter?.oddHeader?.replace(/^&C/, "");
        s.printFooter = ws.headerFooter?.oddFooter
          ?.replace(/^&L/, "")
          .replace(/&R&P$/, "");
        s.pageNumbers = ws.headerFooter?.oddFooter?.endsWith("&R&P");
        s.repeat = !!ws.pageSetup.printTitlesRow;
        s.merges = model.merges || [];
        s.autoFilter = ws.autoFilter;
        s.state = ws.state;
        s.hiddenColumns = (ws.columns || [])
          .filter((c) => c.hidden)
          .map((c) => c.number);
        s.printSettings = {
          orientation: ws.pageSetup.orientation,
          paperSize: ws.pageSetup.paperSize,
          margins: ws.pageSetup.margins,
          showGridLines: ws.pageSetup.showGridLines,
          showRowColHeaders: ws.pageSetup.showRowColHeaders,
          printArea: ws.pageSetup.printArea,
          fitToPage: ws.pageSetup.fitToPage,
          fitToWidth: ws.pageSetup.fitToWidth,
          fitToHeight: ws.pageSetup.fitToHeight,
        };
        model.rows.forEach((r) => {
          for (const c of r.cells || [])
            if (c.style?.protection?.locked === false)
              (s.editable ??= {})[c.address] = true;
          if (r.height || r.hidden)
            s.rowSettings[r.number] = { height: r.height, hidden: r.hidden };
        });

        s.rules = {};
        for (const block of (ws as any).conditionalFormattings ?? []) {
          const found = /^([A-Z]{1,3})2:\1(1048576|1000000)$/.exec(block.ref);
          if (!found) continue;
          for (const rule of block.rules) {
            const when = {
              greaterThan: "Above",
              lessThan: "Below",
              equal: "Equal",
            }[rule.operator];
            if (when && rule.type === "cellIs")
              s.rules[found[1]] = {
                when,
                target: rule.formulae[0],
                fill:
                  "#" +
                  (rule.style?.fill?.bgColor?.argb?.slice(-6) ?? "ffe199"),
              };
          }
        }
        s.widths = (ws.columns || [])
          .slice(0, COLUMNS)
          .map((col) => col?.width ?? 16);
        s.freeze = ws.views?.find((v) => v.state === "frozen") ?? null;
        const generated = new Set<string>();
        ws.eachRow((row) =>
          row.eachCell((c) => {
            if (+c.col > COLUMNS || +c.row > 1048576)
              throw Error("Limit of 16384 columns and 1048576 rows");
            if (c.isMerged && c.master.address !== c.address) return;
            const extra: any = s.extras[c.address] || {};
            if (c.border) extra.border = c.border;
            if (c.alignment) extra.alignment = c.alignment;
            if (c.font) extra.font = c.font;
            if (c.note) extra.note = c.note;
            if (c.hyperlink) extra.link = c.hyperlink;
            if (c.fill) extra.fill = c.fill;
            if (
              typeof c.value === "object" &&
              c.value &&
              ("richText" in c.value || "error" in c.value)
            ) {
              extra.original = c.value;
              extra.text = c.text;
            }
            if (Object.keys(extra).length) s.extras[c.address] = extra;
            s.cells[c.address] = c.formula
              ? "=" + excelFormula(c.formula, false)
              : c.value instanceof Date
                ? c.value.getTime() / 86400000 + 25569
                : typeof c.value === "boolean"
                  ? c.value
                  : typeof c.value === "string" && c.value.startsWith("=")
                    ? "'" + c.value
                    : typeof c.value === "number"
                      ? c.value
                      : c.text;
            const f = c.value as any;
            if (
              f?.shareType === "array" &&
              f.ref &&
              (arrayFormula.test(expandNames(s.cells[c.address])) ||
                isFunctionArray(s.cells[c.address], scopes, ws.name))
            ) {
              const r = rectangle(f.ref.replaceAll("$", ""));
              if (r?.size <= 100000 && r.a === c.address)
                for (let y = r.y; y <= r.bottom; y++)
                  for (let x = r.x; x <= r.right; x++)
                    if (x !== r.x || y !== r.y) generated.add(addr(x, y));
            }
            if (generated.has(c.address) && !c.formula)
              delete s.cells[c.address];
            if (c.dataValidation) {
              const v = c.dataValidation;
              if (
                v.type === "decimal" &&
                v.operator === "between" &&
                v.formulae?.length === 2
              )
                s.validations = {
                  ...s.validations,
                  [c.address]: {
                    check: "Number",
                    min: +v.formulae[0],
                    max: +v.formulae[1],
                  },
                };
              if (v.type === "list" && /^".*"$/.test(String(v.formulae?.[0])))
                s.validations = {
                  ...s.validations,
                  [c.address]: {
                    check: "List",
                    list: String(v.formulae[0]).slice(1, -1),
                  },
                };
            }
            if (c.numFmt) s.formats[c.address] = c.numFmt;
            s.styles[c.address] = {
              textAlign: ["left", "center", "right"].includes(
                c.alignment?.horizontal,
              )
                ? c.alignment.horizontal
                : undefined,
              textDecoration: c.font?.underline ? "underline" : undefined,
              ...(c.font?.name ? { fontFamily: c.font.name } : {}),
              ...(c.font?.size ? { fontSize: c.font.size + "pt" } : {}),
              ...(c.alignment?.wrapText ? { whiteSpace: "pre-wrap" } : {}),
              fontStyle: c.font?.italic ? "italic" : "normal",
              color: c.font?.color?.argb
                ? "#" + c.font.color.argb.slice(-6)
                : undefined,
              fontWeight: c.font?.bold ? "bold" : "normal",
              background:
                c.fill?.type === "pattern" && c.fill.fgColor?.argb
                  ? "#" + c.fill.fgColor.argb.slice(-6)
                  : undefined,
            };
          }),
        );
        if (normalized.filters.has(ws.name)) {
          const saved = normalized.filters.get(ws.name);
          try {
            if (!saved) throw Error();
            Object.assign(
              s,
              applyFilter(
                s,
                saved.ref,
                saved.rules,
                (y, x) => {
                  const c = ws.findRow(y + 1)?.findCell(x + 1);
                  return c?.formula
                    ? c.result
                    : typeof c?.value === "number"
                      ? c.value
                      : c?.text;
                },
                true,
              ),
            );
          } catch {
            s.warning =
              (s.warning ? s.warning + " " : "") +
              "Unsupported worksheet filter. Hidden rows are retained but criteria will be omitted on export.";
          }
        }
        return s;
      }),
    );
  }
  if (ext === "pptx") return project(2, name, await readSlides(file));
  if (file.type.startsWith("image/"))
    return project(3, name, {
      ratio: "16:9",
      scenes: [scene(await dataURL(file))],
    });
  throw Error(
    "Choose DOCX, TXT, XLSX, CSV, PPTX, an image or an Omega project",
  );
}
export async function word(d: any, reviewer = "") {
  const drawings = new Map<string, Drawing>();
  const themed = themeWriter(d);
  const parts: any[] = [];
  let revision = 0,
    bookmark = 0;
  const used = new Set<string>();
  const D = await import("docx"),
    el = manuscript(d);
  if (d.namedStyles?.length) refreshLinks(el, d.namedStyles);
  const footnotes = {};
  const comments = [];
  let number = 0;
  const lists = new Map();
  el.querySelector("[data-contents]")?.remove();
  let children: any[] = [];
  let options: any = {};
  const margin = Math.round(d.margin * 15);
  let runs: any[] = [];
  function twips(v: string) {
    if (!v || !Number.isFinite(parseFloat(v))) return undefined;
    return Math.round(parseFloat(v) * (v.endsWith("pt") ? 20 : 15));
  }
  // docx emits pageBreakBefore only for true. A direct false must remain
  // in the XML or a parent style can force the paragraph onto another page.
  class NoPageBreak extends D.Paragraph {
    prepForXml(context) {
      const xml = super.prepForXml(context);
      const properties = xml["w:p"].find((item) => item["w:pPr"])["w:pPr"];
      const marker = properties.find((item) => item["w:pageBreakBefore"]);
      Object.assign(
        marker,
        new D.OnOffElement("w:pageBreakBefore", false).prepForXml(context),
      );
      return xml;
    }
  }
  const flush = () => {
    const off = options.pageBreakBefore === false;
    const Paragraph = off ? NoPageBreak : D.Paragraph;
    if (runs.length)
      children.push(
        new Paragraph({
          ...options,
          pageBreakBefore: off || options.pageBreakBefore,
          spacing: {
            line:
              options.line ??
              (options.style
                ? undefined
                : Math.round((d.spacing ?? 1.55) * 240)),
            lineRule: options.lineRule,
            before: options.before,
            after: options.after,
          },
          children: runs,
        }),
      );
    runs = [];
  };
  async function walk(n: any, style: any = {}) {
    if (n.nodeType === 3) {
      runs.push(new D.TextRun({ ...style, text: themed.text(n) }));
      return;
    }
    const t = n.tagName,
      block = /^(P|DIV|LI|H[1-6]|PRE|TR|BLOCKQUOTE)$/.test(t);
    if (t === "HR" && n.dataset.section && n.parentElement === el) {
      flush();
      const margin = Math.round(
        (Math.max(5, Math.min(45, +n.dataset.margin || 18)) * 1440) / 25.4,
      );
      parts.push({
        at: children.length,
        restart: n.dataset.restart,
        numberFormat: n.dataset.numberFormat,
        runningText: n.dataset,
        columnTracks: tracks(n.dataset.coltracks, +n.dataset.cols),
        columnGapTwips: gapTwips(n.dataset.colgap),
        columnSeparator: n.dataset.colsep === "true",
        columns: [1, 2, 3].includes(+n.dataset.cols) ? +n.dataset.cols : 1,
        paper: n.dataset.paper || d.paper,
        sectionInsets: Object.fromEntries(
          [
            "top",
            "right",
            "bottom",
            "left",
            "header",
            "footer",
            "gutter",
          ].flatMap((k) => {
            const v = Number(n.dataset["twips" + k]);
            return Number.isInteger(v) && v >= 0 && v <= 14400 ? [[k, v]] : [];
          }),
        ),
        landscape: n.dataset.land === "true",
        type:
          {
            "Odd page": "oddPage",
            "Even page": "evenPage",
            Continuous: "continuous",
          }[n.dataset.section] || "nextPage",
        margin,
      });
      return;
    }
    if (t === "SPAN" && n.dataset.equation) {
      const run = (v) => [new D.MathRun(v || "")];
      const base = run(n.dataset.base),
        arg = run(n.dataset.arg);
      let m: any = base[0];
      switch (n.dataset.equation) {
        case "Fraction":
          m = new D.MathFraction({ numerator: base, denominator: arg });
          break;
        case "Root":
          m = new D.MathRadical({
            children: base,
            degree: n.dataset.arg ? arg : undefined,
          });
          break;
        case "Power":
          m = new D.MathSuperScript({ children: base, superScript: arg });
          break;
        case "Subscript":
          m = new D.MathSubScript({ children: base, subScript: arg });
          break;
      }
      runs.push(new D.Math({ children: [m] }));
      return;
    }
    if (t === "SPAN" && reviewer && n.dataset.revision) {
      const Run =
        n.dataset.revision === "insert" ? D.InsertedTextRun : D.DeletedTextRun;
      runs.push(
        new Run({
          ...style,
          text: n.textContent,
          author: reviewer,
          id: ++revision,
          date: new Date().toISOString(),
        }),
      );
      return;
    }
    if (
      t === "SPAN" &&
      n.dataset.merge &&
      /^[^"{}\\\r\n]{1,80}$/.test(n.dataset.merge)
    ) {
      runs.push(
        new D.SimpleField(
          'MERGEFIELD "' + n.dataset.merge + '"',
          n.textContent,
        ),
      );
      return;
    }
    if (t === "SPAN" && /^(Figure|Table|Equation)$/.test(n.dataset.caption)) {
      runs.push(
        new D.TextRun({ ...style, text: n.dataset.caption + " " }),
        new D.SimpleField(
          "SEQ " + n.dataset.caption + " \\* ARABIC",
          n.textContent.split(" ").pop(),
        ),
      );
      return;
    }
    if (
      t === "SPAN" &&
      /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(n.dataset.ref || "")
    ) {
      runs.push(
        new D.SimpleField("REF " + n.dataset.ref + " \\h", n.textContent),
      );
      return;
    }
    if (t === "SPAN" && n.dataset.comment) {
      const info = thread(n),
        id = comments.length;
      for (const [i, p] of info.posts.entries())
        comments.push({
          id: comments.length,
          author: p.author,
          children: [new D.Paragraph(p.text)],
          parentId: i ? id : undefined,
          resolved: !!info.resolved,
        });
      runs.push(new D.CommentRangeStart(id));
      for (const child of n.childNodes) await walk(child, style);
      runs.push(new D.CommentRangeEnd(id), new D.CommentReference(id));
      return;
    }
    if (
      t === "HR" &&
      (n.hasAttribute("data-break") || n.hasAttribute("data-column-break"))
    ) {
      flush();
      children.push(
        new D.Paragraph({
          children: [
            n.hasAttribute("data-column-break")
              ? new D.ColumnBreak()
              : new D.PageBreak(),
          ],
        }),
      );
      return;
    }
    if (
      t === "A" &&
      /^(https?:\/\/|mailto:)\S+$/i.test(n.getAttribute("href"))
    ) {
      const outer = runs;
      runs = [];
      for (const child of n.childNodes)
        await walk(child, { ...style, color: "1366CA", underline: {} });
      const inner = runs;
      runs = outer;
      runs.push(
        new D.ExternalHyperlink({
          link: n.getAttribute("href"),
          children: inner,
        }),
      );
      return;
    }
    if (
      t === "SPAN" &&
      n.dataset.cite &&
      sourceTag.test(n.dataset.cite) &&
      d.sources?.some((s) => s.tag === n.dataset.cite)
    ) {
      runs.push(new D.SimpleField("CITATION " + n.dataset.cite, n.textContent));
      return;
    }
    if (t === "OL") lists.set(n, "list" + lists.size);
    if (t === "SUP" && n.dataset.endnote) {
      runs.push(
        new D.EndnoteReferenceRun({
          children: n.dataset.endnote
            .split("\n")
            .map((line) => new D.Paragraph(line)),
        }),
      );
      return;
    }
    if (t === "SUP" && n.dataset.note) {
      const id = ++number;
      footnotes[id] = {
        children: n.dataset.note
          .split("\n")
          .map((line) => new D.Paragraph(line)),
      };
      runs.push(new D.FootnoteReferenceRun(id));
      return;
    }
    if (t === "TABLE") {
      flush();
      const tableStyle = themed.table(n);
      const outer = children,
        rows = [];
      for (const r of n.rows) {
        const cells = [];
        for (const c of r.cells) {
          children = [];
          if (
            /^(Sum|Average|Min|Max|Count) (above|left)$/.test(c.dataset.calc)
          ) {
            const [fn, dir] = c.dataset.calc.toUpperCase().split(" ");
            runs.push(
              new D.SimpleField("=" + fn + "(" + dir + ")", c.textContent),
            );
          } else
            for (const child of c.childNodes)
              await walk(child, { ...style, bold: c.tagName === "TH" });
          flush();
          cells.push(
            new D.TableCell({
              width: c.style.width
                ? { size: parseInt(c.style.width) * 15, type: D.WidthType.DXA }
                : undefined,
              borders: Object.fromEntries(
                ["top", "right", "bottom", "left"].flatMap((side) => {
                  const get = (k) =>
                    c.style.getPropertyValue("border-" + side + "-" + k);
                  const style = {
                    solid: "single",
                    double: "double",
                    dashed: "dashed",
                    dotted: "dotted",
                    none: "nil",
                  }[get("style")];
                  if (!style) return [];
                  const width = get("width");
                  return [
                    [
                      side,
                      {
                        style,
                        size: Math.round(
                          (parseFloat(width) || 1) *
                            (width.endsWith("pt") ? 8 : 6),
                        ),
                        color: hex(get("color")) || "000000",
                      },
                    ],
                  ];
                }),
              ),
              rowSpan: c.rowSpan > 1 ? c.rowSpan : undefined,
              columnSpan: c.colSpan,
              shading:
                (!tableStyle || c.dataset.fixedFill) &&
                hex(c.style.backgroundColor)
                  ? {
                      fill: hex(c.style.backgroundColor),
                      type: D.ShadingType.CLEAR,
                    }
                  : undefined,
              children: children.length ? children : [new D.Paragraph("")],
            }),
          );
        }
        rows.push(
          new D.TableRow({
            children: cells,
            height: r.style.height
              ? {
                  value: Math.round(
                    parseFloat(r.style.height) *
                      (r.style.height.endsWith("pt") ? 20 : 15),
                  ),
                  rule:
                    r.dataset.exactHeight === "yes"
                      ? D.HeightRule.EXACT
                      : D.HeightRule.ATLEAST,
                }
              : undefined,
            tableHeader: r.dataset.repeat === "yes",
            cantSplit: r.dataset.keepRow === "yes",
          }),
        );
      }
      children = outer;
      children.push(
        new D.Table({
          style: tableStyle,
          rows,
          width: { size: 100, type: D.WidthType.PERCENTAGE },
        }),
      );
      return;
    }
    const old = options;
    let mark = 0;
    const linked = n.dataset?.namedStyle
      ? resolved(d.namedStyles || [], n.dataset.namedStyle)
      : {};
    const override = (key, expected) =>
      n.style[key]
        ? n.style[key] === expected
        : n.dataset.styleOverrides?.split(" ").includes(key)
          ? false
          : undefined;
    if (block) {
      flush();
      options = {
        style: n.dataset.namedStyle || undefined,
        border:
          n.style.borderStyle === "solid" && hex(n.style.borderColor)
            ? Object.fromEntries(
                ["top", "bottom", "left", "right"].map((k) => [
                  k,
                  {
                    color: hex(n.style.borderColor),
                    style: D.BorderStyle.SINGLE,
                    size: 8,
                    space: 6,
                  },
                ]),
              )
            : undefined,
        shading: hex(n.style.backgroundColor)
          ? { type: D.ShadingType.CLEAR, fill: hex(n.style.backgroundColor) }
          : undefined,
        keepNext: override("breakAfter", "avoid"),
        keepLines: override("breakInside", "avoid"),
        pageBreakBefore: override("breakBefore", "page"),
        widowControl: n.style.widows
          ? +n.style.widows >= 2
          : linked.widows
            ? undefined
            : !!d.widows,
        before: twips(n.style.marginTop),
        after: twips(n.style.marginBottom),
        line: /(?:pt|px)$/.test(n.style.lineHeight)
          ? twips(n.style.lineHeight)
          : +n.style.lineHeight > 0
            ? Math.round(+n.style.lineHeight * 240)
            : undefined,
        lineRule: /(?:pt|px)$/.test(n.style.lineHeight)
          ? n.dataset.lineRule === "atLeast"
            ? "atLeast"
            : "exact"
          : undefined,
        indent:
          n.style.textIndent || n.style.marginLeft || n.style.marginRight
            ? {
                ...((twips(n.style.textIndent) || 0) < 0
                  ? { hanging: -twips(n.style.textIndent) }
                  : { firstLine: twips(n.style.textIndent) }),
                left: twips(n.style.marginLeft),
                right: twips(n.style.marginRight),
              }
            : undefined,
        alignment: {
          left: "left",
          right: "right",
          center: "center",
          justify: "both",
        }[n.style.textAlign || n.align],
        heading: /^H[1-6]$/.test(t)
          ? D.HeadingLevel["HEADING_" + t[1]]
          : undefined,
        bullet:
          t === "LI" && n.parentElement.tagName !== "OL"
            ? { level: 0 }
            : undefined,
        numbering:
          t === "LI" && lists.has(n.parentElement)
            ? { reference: lists.get(n.parentElement), level: 0 }
            : undefined,
      };
    }
    if (
      block &&
      /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(n.dataset.bookmark || "") &&
      !used.has(n.dataset.bookmark.toLowerCase())
    ) {
      used.add(n.dataset.bookmark.toLowerCase());
      mark = ++bookmark;
      runs.push(new D.BookmarkStart(n.dataset.bookmark, mark));
    }
    if (t === "BR") runs.push(new D.TextRun({ break: 1 }));
    if (t === "IMG" && n.src.startsWith("data:image")) {
      await n.decode();
      const drawing = parseDrawing(n.dataset.drawing);
      const picName = drawing
        ? "OmegaDrawing" + (drawings.size + 1)
        : "Picture";
      if (drawing) drawings.set(picName, drawing);
      const side = n.dataset.align || n.style.cssFloat,
        layered = ["front", "behind"].includes(n.dataset.flow),
        floating =
          layered ||
          side === "left" ||
          side === "right" ||
          n.dataset.flow === "top",
        gap = Math.round(
          Math.max(0, Math.min(50, +n.dataset.gap || 0)) * 36000,
        );
      let width = Math.min(
        n.style.width.endsWith("%") ? 570 : n.naturalWidth,
        Math.floor(
          (570 / (d.columns || 1)) *
            (n.style.width.endsWith("%")
              ? parseFloat(n.style.width) / 100
              : floating
                ? 0.43
                : 1),
        ),
      );
      let c = document.createElement("canvas");
      c.width = n.naturalWidth;
      c.height = n.naturalHeight;
      c.getContext("2d")!.drawImage(n, 0, 0);
      runs.push(
        new D.ImageRun({
          altText: {
            name: picName,
            description: n.alt || "",
            title: n.title || "",
          },
          type: "png",
          data: Uint8Array.from(atob(c.toDataURL().split(",")[1]), (s) =>
            s.charCodeAt(0),
          ),
          floating: floating
            ? {
                behindDocument: n.dataset.flow === "behind",
                allowOverlap: layered,
                zIndex: Math.min(
                  2147483646,
                  Math.max(1, Math.round(+n.dataset.layer) || 1),
                ),
                horizontalPosition: {
                  relative:
                    n.dataset.anchor === "page"
                      ? D.HorizontalPositionRelativeFrom.PAGE
                      : n.dataset.anchor === "margin"
                        ? D.HorizontalPositionRelativeFrom.MARGIN
                        : D.HorizontalPositionRelativeFrom.COLUMN,
                  align:
                    side === "center"
                      ? D.HorizontalPositionAlign.CENTER
                      : side === "left"
                        ? D.HorizontalPositionAlign.LEFT
                        : D.HorizontalPositionAlign.RIGHT,
                },
                verticalPosition: {
                  relative:
                    n.dataset.anchor === "page"
                      ? D.VerticalPositionRelativeFrom.PAGE
                      : n.dataset.anchor === "margin"
                        ? D.VerticalPositionRelativeFrom.MARGIN
                        : D.VerticalPositionRelativeFrom.PARAGRAPH,
                  offset: 0,
                },
                wrap: {
                  type: layered
                    ? D.TextWrappingType.NONE
                    : n.dataset.flow === "top"
                      ? D.TextWrappingType.TOP_AND_BOTTOM
                      : n.dataset.flow === "tight"
                        ? D.TextWrappingType.TIGHT
                        : D.TextWrappingType.SQUARE,
                },
                margins:
                  n.dataset.gap != null
                    ? { left: gap, right: gap, top: gap, bottom: gap }
                    : { left: 90000, right: 90000 },
              }
            : undefined,
          transformation: {
            width,
            height: Math.round((width * c.height) / c.width),
            rotation: (Number(n.dataset.rotation) || 0) % 360,
            flip: {
              horizontal: n.dataset.flipH === "1",
              vertical: n.dataset.flipV === "1",
            },
          },
        }),
      );
    }
    for (let child of n.childNodes)
      await walk(child, {
        ...style,
        style:
          t === "SPAN" && n.dataset.namedStyle
            ? n.dataset.namedStyle
            : style.style,
        smallCaps: n.style.fontVariant === "small-caps" || style.smallCaps,
        bold:
          n.style.fontWeight === "normal"
            ? false
            : n.style.fontWeight === "700" ||
              n.style.fontWeight === "bold" ||
              style.bold ||
              /^(STRONG|B|H[1-6])$/.test(t) ||
              undefined,
        italics:
          n.style.fontStyle === "normal"
            ? false
            : n.style.fontStyle === "italic" ||
              style.italics ||
              /^(I|EM)$/.test(t) ||
              undefined,
        size: n.style.fontSize?.endsWith("pt")
          ? Math.round(parseFloat(n.style.fontSize) * 2)
          : n.style.fontSize?.endsWith("px")
            ? Math.round(parseFloat(n.style.fontSize) * 1.5)
            : linked.fontSize
              ? undefined
              : /^H[1-6]$/.test(t)
                ? [0, 44, 36, 30, 26, 24, 22][+t[1]]
                : t === "FONT" && n.size
                  ? [0, 15, 20, 24, 27, 36, 48, 72][+n.size]
                  : style.size,
        font:
          n.face ||
          n.style.fontFamily?.replace(/["']/g, "") ||
          (linked.fontFamily ? undefined : style.font),
        strike: style.strike || ["S", "STRIKE", "DEL"].includes(t),
        subScript: t === "SUB" || style.subScript,
        superScript: t === "SUP" || style.superScript,
        shading: hex(n.style.backgroundColor)
          ? { type: D.ShadingType.CLEAR, fill: hex(n.style.backgroundColor) }
          : style.shading,
        color:
          hex(n.style.color) ||
          hex(n.color) ||
          (linked.color ? undefined : style.color),
        underline: t === "U" ? {} : style.underline,
      });
    if (mark) runs.push(new D.BookmarkEnd(mark));
    if (t === "TD") runs.push(new D.TextRun("    "));
    if (block) {
      flush();
      options = old;
    }
  }
  await walk(el, {
    font: d.font || "Arial",
    size: (d.points ?? 12) * 2,
    characterSpacing: Math.round((d.tracking ?? 0) * 15),
  });
  flush();
  const art = d.watermark
    ? new Uint8Array(await (await fetch(stamp(d.watermark))).arrayBuffer())
    : null;
  const footer = (text, numbers, total, local) =>
    new D.Footer({
      children: [
        new D.Paragraph({
          alignment: D.AlignmentType.CENTER,
          children: [
            new D.TextRun({
              children: [
                text || "",
                ...(numbers || local || total ? ["  "] : []),
                ...(numbers ? [D.PageNumber.CURRENT] : []),
                ...(numbers && (local || total) ? [" / "] : []),
                ...(local ? [D.PageNumber.TOTAL_PAGES_IN_SECTION] : []),
                ...(local && total ? [" · "] : []),
                ...(total ? [D.PageNumber.TOTAL_PAGES] : []),
                ...(local && total ? [" total"] : []),
              ],
            }),
          ],
        }),
      ],
    });
  const header = (text) =>
    new D.Header({
      children: [
        new D.Paragraph({
          children: [
            new D.TextRun(text),
            ...(art
              ? [
                  new D.ImageRun({
                    type: "png",
                    data: art,
                    altText: {
                      name: "OmegaWatermark",
                      title: "Watermark",
                      description: d.watermark,
                    },
                    transformation: { width: 610, height: 610 },
                    floating: {
                      behindDocument: true,
                      allowOverlap: true,
                      wrap: { type: D.TextWrappingType.NONE },
                      horizontalPosition: {
                        relative: D.HorizontalPositionRelativeFrom.PAGE,
                        align: D.HorizontalPositionAlign.CENTER,
                      },
                      verticalPosition: {
                        relative: D.VerticalPositionRelativeFrom.PAGE,
                        align: D.VerticalPositionAlign.CENTER,
                      },
                    },
                  }),
                ]
              : []),
          ],
        }),
      ],
    });
  let packed = await D.Packer.toBlob(
    new D.Document({
      evenAndOddHeaderAndFooters: d.evenAndOddHeaders || undefined,
      multiplePages: d.mirrorMargins
        ? { type: D.MultiplePagesType.MIRROR_MARGINS }
        : undefined,
      background: d.pageColor ? { color: d.pageColor.slice(1) } : undefined,
      styles: Object.fromEntries(
        ["paragraph", "character"].map((kind) => [
          kind + "Styles",
          (d.namedStyles || [])
            .filter((st) => st.kind === kind)
            .map((st) => {
              const v = st.values;
              return {
                id: st.id,
                name: st.name,
                basedOn: st.parent || undefined,
                run: {
                  font: v.fontFamily || undefined,
                  smallCaps: v.fontVariant === "small-caps" || undefined,
                  shading: hex(v.backgroundColor || "")
                    ? {
                        type: D.ShadingType.CLEAR,
                        fill: hex(v.backgroundColor),
                      }
                    : undefined,
                  size: v.fontSize
                    ? Math.round(
                        parseFloat(v.fontSize) *
                          (v.fontSize.endsWith("px") ? 1.5 : 2),
                      )
                    : undefined,
                  color: hex(v.color || ""),
                  bold: v.fontWeight
                    ? ["bold", "700"].includes(v.fontWeight)
                    : undefined,
                  italics: v.fontStyle ? v.fontStyle === "italic" : undefined,
                },
                ...(kind === "paragraph"
                  ? {
                      paragraph: {
                        alignment:
                          v.textAlign === "justify" ? "both" : v.textAlign,
                        keepNext: v.breakAfter
                          ? v.breakAfter === "avoid"
                          : undefined,
                        keepLines: v.breakInside
                          ? v.breakInside === "avoid"
                          : undefined,
                        // Emit a marker for both states and restore explicit
                        // style-level Off values after the package is built.
                        pageBreakBefore: v.breakBefore ? true : undefined,
                        widowControl: v.widows ? +v.widows >= 2 : undefined,
                        spacing: {
                          before: twips(v.marginTop),
                          after: twips(v.marginBottom),
                          line: /px$|pt$/.test(v.lineHeight)
                            ? twips(v.lineHeight)
                            : +v.lineHeight > 0
                              ? Math.round(+v.lineHeight * 240)
                              : undefined,
                          lineRule: /px$|pt$/.test(v.lineHeight)
                            ? "exact"
                            : undefined,
                        },
                        indent: {
                          left: twips(v.marginLeft),
                          right: twips(v.marginRight),
                          ...((twips(v.textIndent) || 0) < 0
                            ? { hanging: -twips(v.textIndent) }
                            : { firstLine: twips(v.textIndent) }),
                        },
                      },
                    }
                  : {}),
              };
            }),
        ]),
      ),
      numbering: {
        config: Array.from(lists.values(), (reference) => ({
          reference,
          levels: [
            {
              level: 0,
              format: D.LevelFormat.DECIMAL,
              text: "%1.",
              alignment: D.AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        })),
      },
      footnotes,
      comments: comments.length ? { children: comments } : undefined,
      features: { updateFields: true },
      sections: [
        {
          at: 0,
          columns: d.columns,
          columnTracks: tracks(d.columnTracks, d.columns),
          columnGapTwips: d.columnGapTwips,
          columnSeparator: d.columnSeparator,
          landscape: d.landscape,
          margin,
        },
        ...parts,
      ].map((part, i) => {
        const content = children.slice(part.at, parts[i]?.at);
        const ds = part.runningText ?? {};
        const margin = part.margin;
        return {
          children:
            !i && d.toc
              ? [
                  new D.TableOfContents("Contents", {
                    hyperlink: true,
                    headingStyleRange: "1-3",
                  }),
                  ...content,
                ]
              : content,
          headers: i
            ? {
                first: ds.sectionFirstHeader!==undefined ? header(ds.sectionFirstHeader):undefined,
                default:
                  ds.running !== undefined ? header(ds.running) : undefined,
                even:
                  d.evenAndOddHeaders && ds.runningEven !== undefined
                    ? header(ds.runningEven)
                    : undefined,
              }
            : d.header || d.titlePage || d.firstHeader!=null || d.evenAndOddHeaders || art
              ? {
                  first: d.titlePage||d.firstHeader!=null ? header(d.firstHeader || "") : undefined,
                  even: d.evenAndOddHeaders
                    ? header(d.evenHeader || "")
                    : undefined,
                  default: header(d.header || ""),
                }
              : undefined,
          properties: {
            type: part.type,
            lineNumbers: d.lineNumbers
              ? { countBy: 1, restart: D.LineNumberRestartFormat.NEW_PAGE }
              : undefined,
            titlePage: i ? ds.titlePage==="true" : d.titlePage,
            column: {
              count: part.columns ?? 1,
              space: gapTwips(part.columnGapTwips),
              separate: !!part.columnSeparator,
              equalWidth: !part.columnTracks,
              children: part.columnTracks?.map((track) => new D.Column(track)),
            },
            page: {
              borders: d.pageBorder
                ? Object.fromEntries(
                    ["Top", "Right", "Bottom", "Left"].map((side) => [
                      "pageBorder" + side,
                      {
                        style: D.BorderStyle.SINGLE,
                        size: 12,
                        space: 16,
                        color: d.pageBorder.slice(1),
                      },
                    ]),
                  )
                : undefined,
              pageNumbers:
                i &&
                (folioStart(part.restart) != null ||
                  folioFormat(part.numberFormat))
                  ? {
                      start: folioStart(part.restart),
                      formatType: folioFormat(part.numberFormat),
                    }
                  : !i && (d.pageStart != null || d.pageFormat)
                    ? {
                        start: d.pageStart ?? 1,
                        formatType: d.pageFormat ?? "decimal",
                      }
                    : undefined,
              size: {
                ...((part.paper || d.paper) === "Letter"
                  ? { width: 12240, height: 15840 }
                  : { width: 11906, height: 16838 }),
                orientation: part.landscape
                  ? D.PageOrientation.LANDSCAPE
                  : D.PageOrientation.PORTRAIT,
              },
              margin: {
                left: margin,
                right: margin,
                top: margin,
                bottom: margin,
                ...(!i
                  ? {
                      gutter: d.gutterTwips ?? 0,
                      header: d.headerTwips,
                      footer: d.footerTwips,
                    }
                  : part.sectionInsets),
                ...Object.fromEntries(
                  Object.entries<number>(i ? {} : d.insets || {}).map(
                    ([k, v]) => [k, Math.round(v * 15)],
                  ),
                ),
              },
            },
          },
          footers: i
            ? {
                first:ds.sectionFirstFooter!==undefined?footer(ds.sectionFirstFooter,ds.firstNumbers==="true",ds.firstPageCount==="true",ds.firstSectionCount==="true"):undefined,
                default:
                  ds.sectionFooter !== undefined
                    ? footer(
                        ds.sectionFooter,
                        ds.numbers === "true",
                        ds.pageCount === "true",
                        ds.sectionCount === "true",
                      )
                    : undefined,
                even:
                  d.evenAndOddHeaders && ds.sectionEvenFooter !== undefined
                    ? footer(
                        ds.sectionEvenFooter,
                        ds.evenNumbers === "true",
                        ds.evenPageCount === "true",
                        ds.evenSectionCount === "true",
                      )
                    : undefined,
              }
            : d.numbers || d.pageCount || d.sectionCount || d.footer || d.titlePage || d.firstFooter!=null || d.evenAndOddHeaders
              ? {
                  first: d.titlePage||d.firstFooter!=null?footer(d.firstFooter,d.firstNumbers,d.firstPageCount,d.firstSectionCount):undefined,
                  default: footer(d.footer, d.numbers, d.pageCount,d.sectionCount),
                  even: d.evenAndOddHeaders
                    ? footer(d.evenFooter, d.evenNumbers, d.evenPageCount,d.evenSectionCount)
                    : undefined,
                }
              : undefined,
        };
      }),
    }),
  );
  const disabledBreaks = new Set(
    (d.namedStyles || [])
      .filter(
        (st) => st.kind === "paragraph" && st.values.breakBefore === "auto",
      )
      .map((st) => st.id),
  );
  if (d.gutterAtTop || disabledBreaks.size) {
    const pkg = await JSZip.loadAsync(packed);
    if (disabledBreaks.size) {
      const path = "word/styles.xml";
      const styles = new DOMParser().parseFromString(
        await pkg.file(path).async("string"),
        "application/xml",
      );
      const ns = styles.documentElement.namespaceURI;
      for (const st of styles.getElementsByTagNameNS(ns, "style")) {
        if (!disabledBreaks.has(st.getAttributeNS(ns, "styleId"))) continue;
        const flag = st.getElementsByTagNameNS(ns, "pageBreakBefore")[0];
        flag?.setAttributeNS(ns, "w:val", "0");
      }
      pkg.file(path, new XMLSerializer().serializeToString(styles));
    }
    if (d.gutterAtTop) {
      const path = "word/settings.xml";
      const settings = await pkg.file(path).async("string");
      pkg.file(
        path,
        settings.replace(
          "<w:defaultTabStop",
          "<w:gutterAtTop/><w:defaultTabStop",
        ),
      );
    }
    packed = await pkg.generateAsync({
      type: "blob",
      mimeType: packed.type,
      compression: "DEFLATE",
    });
  }
  return saveDrawings(
    await saveSources(await themed.save(packed), d),
    drawings,
  );
}
export async function output(
  p: any,
  ext: string,
  index = 0,
  withReports: boolean | "pivots" = false,
) {
  let d = p.data,
    b: Blob;
  if (ext === "omega") b = new Blob([JSON.stringify(p)]);
  else if (["rtf", "odt", "epub"].includes(ext))
    b = await (await import("./exchange")).exportText(d, p.name, ext);
  else if (ext === "docx") b = await word(d);
  else if (ext === "txt")
    b = new Blob([(document.querySelector(".page") as HTMLElement).innerText]);
  else if (ext === "ods") b = (await import("./legacy")).ods(d, calculate(d));
  else if (ext === "csv") b = csv(d[index]);
  else if (ext === "xlsx") {
    const functions = functionLookup(d);
    const perSheet = d.map((s, i) =>
      s.localFunctions?.length ? functionLookup(d, i) : functions,
    );
    const Excel = (await import("exceljs")).default;
    let wb = new Excel.Workbook(),
      arrays = [],
      values = calculate(d, arrays);
    wb.calcProperties.fullCalcOnLoad = true;
    const activeTab = d.findIndex(
      (a) => !["hidden", "veryHidden"].includes(a.state),
    );
    if (activeTab > 0) wb.views = [{ activeTab, firstSheet: activeTab } as any];
    d.forEach((s, i) => {
      let ws = wb.addWorksheet(s.name);
      for (const pic of s.pictures || []) {
        const id = wb.addImage({
          base64: pic.src,
          extension: pic.src.startsWith("data:image/png") ? "png" : "jpeg",
        });
        ws.addImage(id, {
          tl: { col: colNum(pic.key), row: rowNum(pic.key) - 1 },
          ext: { width: pic.width, height: pic.height },
        });
      }
      if (s.printHeader || s.printFooter || s.pageNumbers)
        ws.headerFooter = {
          oddHeader: s.printHeader ? "&C" + s.printHeader : "",
          oddFooter:
            (s.printFooter ? "&L" + s.printFooter : "") +
            (s.pageNumbers ? "&R&P" : ""),
        };
      if (s.repeat) ws.pageSetup.printTitlesRow = "1:1";
      for (const [n, ref] of Object.entries(s.names || {}))
        if (!spillAnchor(ref))
          wb.definedNames.add("'" + s.name.replaceAll("'", "''") + "'!" + ref, n);
      if (s.state) ws.state = s.state;
      if (s.autoFilter) ws.autoFilter = s.autoFilter;
      if (s.printSettings) Object.assign(ws.pageSetup, s.printSettings);
      for (const n of s.hiddenColumns || []) ws.getColumn(n).hidden = true;
      for (const [y, props] of Object.entries<any>(s.rowSettings || {})) {
        const row = ws.getRow(+y);
        row.height = props.height;
        row.hidden = props.hidden || props.filtered;
      }
      if (s.freeze) ws.views = [s.freeze];
      for (const [col, r] of Object.entries<any>(s.rules ?? {})) {
        if (!/^[A-Z]{1,3}$/.test(col)) continue;
        if (
          ["Above", "Below", "Equal"].includes(r.when) &&
          Number.isFinite(+r.target)
        ) {
          ws.addConditionalFormatting({
            ref: col + "2:" + col + "1048576",
            rules: [
              {
                type: "cellIs",
                priority: 1,
                operator: {
                  Above: "greaterThan",
                  Below: "lessThan",
                  Equal: "equal",
                }[r.when],
                formulae: [+r.target],
                style: {
                  fill: {
                    type: "pattern",
                    pattern: "solid",
                    bgColor: { argb: "FF" + r.fill.slice(1) },
                  },
                },
              },
            ],
          });
        }
      }
      s.widths?.forEach((w, x) => {
        if (w) ws.getColumn(x + 1).width = w;
      });
      for (let key of new Set([
        ...Object.keys(s.cells),
        ...Object.keys(s.styles),
        ...Object.keys(s.formats || {}),
        ...Object.keys(s.extras || {}),
      ])) {
        let c = ws.getCell(key),
          v = s.cells[key],
          style = s.styles[key];
        const extra = s.extras?.[key] || {};
        if (extra.border) c.border = extra.border;
        if (style?.border)
          c.border =
            style.border === "none"
              ? {}
              : Object.fromEntries(
                  ["top", "bottom", "left", "right"].map((side) => [
                    side,
                    {
                      style: "thin",
                      color: { argb: "FF" + style.border.slice(-6) },
                    },
                  ]),
                );
        if (extra.note) c.note = extra.note;
        if (extra.fill) c.fill = extra.fill;
        if (extra.alignment || style?.textAlign || style?.whiteSpace)
          c.alignment = {
            ...extra.alignment,
            ...(style?.whiteSpace
              ? { wrapText: style.whiteSpace === "pre-wrap" }
              : {}),
            ...(style?.textAlign ? { horizontal: style.textAlign } : {}),
          };
        c.value =
          String(v).startsWith("=") && s.formats?.[key] !== "@"
            ? {
                formula: excelFormula(v.slice(1), true, perSheet[i]),
                ...(arrays[i]?.[key]
                  ? { ref: arrays[i][key], shareType: "array" as const }
                  : {}),
                result: values[i][+c.row - 1]?.[+c.col - 1],
              }
            : extra.original && v === extra.text
              ? extra.original
              : extra.link && v
                ? { text: String(v), hyperlink: extra.link }
                : typeof v === "string" && v.startsWith("'=")
                  ? v.slice(1)
                  : (v ?? null);
        const rule =
          s.rules?.[prefix(key)]?.check && rowNum(key) > 1
            ? s.rules[prefix(key)]
            : s.validations?.[key];
        if (rule?.check === "Number")
          c.dataValidation = {
            type: "decimal",
            operator: "between",
            allowBlank: true,
            showErrorMessage: true,
            formulae: [rule.min, rule.max],
          };
        if (rule?.check === "List")
          c.dataValidation = {
            type: "list",
            allowBlank: true,
            showErrorMessage: true,
            formulae: ['"' + rule.list.replaceAll('"', '""') + '"'],
          };
        if (s.formats?.[key]) c.numFmt = s.formats[key];
        if (style)
          c.font = {
            ...extra.font,
            ...(style.fontFamily ? { name: style.fontFamily } : {}),
            ...(style.fontSize ? { size: parseFloat(style.fontSize) } : {}),
            underline:
              style.textDecoration === "underline"
                ? extra.font?.underline || true
                : false,
            bold: style.fontWeight === "bold",
            italic: style.fontStyle === "italic",
            color: style.color
              ? { argb: "FF" + style.color.slice(1) }
              : extra.font?.color,
          };
        if (style?.background)
          c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF" + style.background.slice(1) },
          };
      }
      for (const ref of Object.values<string>(arrays[i] || {})) {
        const r = rectangle(ref);
        for (let y = r.y; y <= r.bottom; y++)
          for (let x = r.x; x <= r.right; x++) {
            const key = addr(x, y);
            if (
              key !== r.a &&
              (s.cells[key] == null || s.cells[key] === "") &&
              values[i][y]?.[x] != null
            )
              ws.getCell(key).value = values[i][y][x];
          }
      }
      for (const t of s.tables || []) {
        const r = rectangle(t.ref);
        const row = (y) =>
          Array.from(
            { length: r.right - r.x + 1 },
            (_, i) => ws.getCell(y + 1, r.x + i + 1).value,
          );
        const headers = row(r.y);
        if (
          headers.some((h) => typeof h !== "string" || !h.trim()) ||
          new Set(headers.map((h) => String(h).toLowerCase())).size !==
            headers.length
        )
          throw Error("Use distinct text headers for " + t.ref);
        const totals = t.totalsRow ? row(r.bottom) : null;
        ws.addTable({
          name: t.name,
          ref: r.a,
          headerRow: true,
          totalsRow: !!totals,
          columns: headers.map((h) => ({
            name: String(h),
            filterButton: true,
          })),
          rows: Array.from(
            { length: r.bottom - r.y - Number(!!totals) },
            (_, i) => row(r.y + i + 1),
          ),
          style: { theme: "TableStyleMedium4", showRowStripes: true },
        });
        // ExcelJS replaces the first total with a label and generates its own
        // formulas. Restore the actual worksheet values and cached results.
        totals?.forEach((value, j) => {
          ws.getCell(r.bottom + 1, r.x + j + 1).value = value;
        });
      }
      for (const ref of s.merges || []) ws.mergeCellsWithoutStyle(ref);
      for (const k of Object.keys(s.editable || {})) {
        const c = ws.getCell(k);
        c.style = {
          ...c.style,
          protection: { ...c.protection, locked: false, hidden: false },
        };
      }
    });
    const pivots = withReports === "pivots"
      ? (await import("./nativePivots")).preparePivots(wb, d, values)
      : [];
    b = await workbook(
      await wb.xlsx.writeBuffer(),
      d,
      values,
      arrays,
      !!withReports,
      [
        ...d.flatMap((s) =>
          Object.entries(s.names ?? {}).flatMap(([name, ref]) =>
            spillAnchor(ref)
              ? [{ name, formula: spillSyntax(qualifiedSpill(s.name, ref), true) }]
              : [],
          ),
        ),
        ...workbookFunctions(d).map((f) => ({
          name: f.name,
          formula: excelFormula(f.formula.slice(1), true, functions),
        })),
        ...d.flatMap((s, i) =>
          (s.localFunctions ?? []).map((f) => ({
            name: f.name,
            formula: excelFormula(f.formula.slice(1), true, perSheet[i]),
            localSheetId: i,
          })),
        ),
      ],
      pivots,
    );
  } else if (ext === "png")
    b = await (await fetch(await renderSlide(d[index]))).blob();
  else if (ext === "pptx") {
    const PPT = (await import("pptxgenjs")).default;
    let deck = new PPT();
    const { width, height } = slideSize(d[0]);
    deck.defineLayout({
      name: "OMEGA",
      width: width / 72,
      height: height / 72,
    });
    deck.layout = "OMEGA";
    for (let s of d) {
      let a = deck.addSlide();
      a.hidden = !!s.hidden;
      if (s.notes) a.addNotes(s.notes);
      a.background = s.bg.startsWith("data:")
        ? { data: s.bg }
        : { color: s.bg.replace("#", "") };
      for (let item of [...decoration(s), ...s.items]) {
        const opts = {
            objectName: objectName(item.objectName) || undefined,
            rotate: item.rotate || 0,
            flipH: !!item.flipH,
            flipV: !!item.flipV,
            x: item.x / 72,
            y: item.y / 72,
            w: item.w / 72,
            h: item.h / 72,
          },
          color = item.color?.replace("#", "").replace("white", "FFFFFF");
        if (item.video)
          a.addMedia({
            ...opts,
            type: "video",
            data: item.video,
            cover: item.src,
          });
        else if (item.src)
          a.addImage({ ...opts, data: item.src, altText: item.alt });
        else if (item.shape)
          a.addShape(deck.ShapeType.rect, {
            ...opts,
            fill: { color },
            line: { color },
          });
        else
          a.addText(item.text, {
            ...opts,
            fontSize: item.size,
            bold: item.bold !== false,
            italic: !!item.italic,
            underline: item.underline ? { style: "sng" } : undefined,
            align: item.align || "left",
            fontFace: item.font || "Arial",
            color,
            margin: 0,
            valign: "top",
          });
      }
    }
    const archive = await JSZip.loadAsync(
      (await deck.write({ outputType: "arraybuffer" })) as ArrayBuffer,
    );
    const soundCache = new Map<string, string>();
    for (let i = 0; i < d.length; i++) {
      const path = "ppt/slides/slide" + (i + 1) + ".xml";
      const xml = addSlideTiming(
        await archive.file(path).async("string"),
        d[i].items,
        decoration(d[i]).length,
      );
      archive.file(
        path,
        groupXml(xml, [...decoration(d[i]), ...d[i].items]).replace(
          /(<\/p:clrMapOvr>|<p:clrMapOvr[^>]*\/>)/,
          "$1" +
            transitionXml(
              d[i],
              await addSound(archive, i + 1, d[i], soundCache),
            ),
        ),
      );
    }
    b = await archive.generateAsync({ type: "blob", compression: "DEFLATE" });
  } else if (ext === "pdf") {
    if (!window.office) return window.print();
    const bytes = p.type === 0 && window.office.printBytes && needsSectionPdf(d)
      ? await sectionPdf(() => window.office.printBytes())
      : null;
    return window.office.save(p.name + ".pdf", bytes);
  } else throw Error("Unknown format");
  return download(p.name + "." + ext, b);
}
