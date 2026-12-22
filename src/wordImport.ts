import { folioFormat } from "./folio";
import { readColumns } from "./writerColumns";
import { restorePictures } from "./pictureLayout";
import { loadSources } from "./bibliography";
import { colorRef } from "./liveTheme";
import { resolveTheme, styleTables } from "./wordTheme";
import { wordStyles } from "./wordStyles";
import { equation } from "./manuscriptTools";
import { parse } from "./review";
const all = (node, name): Element[] =>
  Array.from(node?.getElementsByTagNameNS("*", name) ?? []);
const value = (node, name) => all(node, name)[0]?.getAttribute("w:val");
const rgb = (s) => (/^[a-f\d]{6}$/i.test(s) ? "#" + s : undefined);
// Temporary tokens carry Word run metadata through Mammoth's structural conversion.
export async function richWord(zip, xml, m, layout, sectionText = []) {
  await loadSources(zip, layout);
  const marks = [],
    token = "OO" + crypto.randomUUID().replaceAll("-", "");
  const mark = (entry) => token + marks.push(entry) + "Z";
  const warnings = [];
  if (all(xml, "sectPr").length > 1)
    warnings.push(
      "Check section breaks in Word. Writer approximates section margins, headers and page sizes.",
    );
  const sections = all(xml, "sectPr");
  const numbering = all(sections[0], "pgNumType")[0];
  if (numbering) {
    const start = Number(numbering.getAttribute("w:start") ?? 1);
    const format = numbering.getAttribute("w:fmt") ?? "decimal";
    if (Number.isInteger(start) && start >= 0 && start <= 32767)
      layout.pageStart = start;
    if (
      [
        "decimal",
        "lowerRoman",
        "upperRoman",
        "lowerLetter",
        "upperLetter",
      ].includes(format)
    )
      layout.pageFormat = format;
  }
  for (let i = 0; i < sections.length - 1; i++) {
    const p = sections[i].parentElement?.parentElement,
      next = sections[i + 1];
    if (p?.localName !== "p") continue;
    const section =
      { oddPage: "Odd page", evenPage: "Even page", continuous: "Continuous" }[
        value(next, "type")
      ] || "Next page";
    const run = xml.createElementNS(p.namespaceURI, "w:r"),
      t = xml.createElementNS(p.namespaceURI, "w:t");
    const columns = readColumns(all(next, "cols")[0]);
    t.textContent = mark({
      section,
      ...sectionText[i],
      paper:
        Math.min(
          ...["w", "h"].map((k) =>
            Number(all(next, "pgSz")[0]?.getAttribute("w:" + k)),
          ),
        ) === 12240
          ? "Letter"
          : "A4",
      ...Object.fromEntries(
        [
          "top",
          "right",
          "bottom",
          "left",
          "header",
          "footer",
          "gutter",
        ].flatMap((k) => {
          const value = all(next, "pgMar")[0]?.getAttribute("w:" + k);
          return value != null && /^\d+$/.test(value) && Number(value) <= 14400
            ? [["twips" + k, value]]
            : [];
        }),
      ),
      restart: all(next, "pgNumType")[0]?.getAttribute("w:start") ?? "",
      numberFormat:
        folioFormat(all(next, "pgNumType")[0]?.getAttribute("w:fmt")) ?? "",
      cols: String(columns.columns),
      ...(columns.columnTracks
        ? { coltracks: JSON.stringify(columns.columnTracks) }
        : {}),
      colgap: String(columns.columnGapTwips),
      colsep: String(columns.columnSeparator),
      land: String(
        all(next, "pgSz")[0]?.getAttribute("w:orient") === "landscape" ||
          Number(all(next, "pgSz")[0]?.getAttribute("w:w")) >
            Number(all(next, "pgSz")[0]?.getAttribute("w:h")),
      ),
      margin:
        Math.round(
          (+all(next, "pgMar")[0]?.getAttribute("w:left") * 25.4) / 1440,
        ) || 18,
    });
    run.append(t);
    p.append(run);
  }
  for (const m of all(xml, "oMath")) {
    const txt = (n) =>
      all(n, "t")
        .map((t) => t.textContent)
        .join("");
    const get = (k) => txt(all(m, k)[0]);
    let kind = "Expression",
      a = txt(m),
      b = "";
    if (all(m, "f").length) {
      kind = "Fraction";
      a = get("num");
      b = get("den");
    } else if (all(m, "rad").length) {
      kind = "Root";
      a = get("e");
      b = get("deg");
    } else if (all(m, "sSup").length) {
      kind = "Power";
      a = get("e");
      b = get("sup");
    } else if (all(m, "sSub").length) {
      kind = "Subscript";
      a = get("e");
      b = get("sub");
    }
    const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
      r = xml.createElementNS(ns, "w:r"),
      t = xml.createElementNS(ns, "w:t");
    const flat = Array.from(m.children).length > 1 && kind !== "Expression";
    if (flat || all(m, "m").length || all(m, "nary").length)
      warnings.push("Complex math was simplified to text.");
    t.textContent = mark({
      math: flat ? ["Expression", txt(m), ""] : [kind, a, b],
    });
    r.append(t);
    m.replaceWith(r);
  }
  for (const group of all(xml, "oMathPara"))
    group.replaceWith(...Array.from(group.children));

  if (all(xml, "ins").length || all(xml, "del").length)
    warnings.push("Word revision history is flattened.");
  if (
    ["object", "txbxContent", "oMath", "chart", "pict"].some(
      (k) => all(xml, k).length,
    )
  )
    warnings.push("Some objects, equations or graphics may be omitted.");
  const annotations = new Map(),
    cf = zip.file("word/comments.xml");
  if (cf) {
    const doc = new DOMParser().parseFromString(
      await cf.async("string"),
      "text/xml",
    );
    const authors = new Map(),
      byPara = new Map();
    for (const c of all(doc, "comment")) {
      const info = {
        posts: [
          {
            author: c.getAttribute("w:author") || "Editor",
            text: all(c, "t")
              .map((n) => n.textContent)
              .join(""),
          },
        ],
        resolved: false,
      };
      authors.set(c.getAttribute("w:id"), info);
      byPara.set(all(c, "p")[0]?.getAttribute("w14:paraId"), info);
    }
    const ext = zip.file("word/commentsExtended.xml");
    if (ext)
      for (const c of all(
        new DOMParser().parseFromString(await ext.async("string"), "text/xml"),
        "commentEx",
      )) {
        const item = byPara.get(c.getAttribute("w15:paraId")),
          parent = byPara.get(c.getAttribute("w15:paraIdParent"));
        if (item) {
          item.resolved = c.getAttribute("w15:done") === "1";
          if (parent && parent !== item) parent.posts.push(...item.posts);
        }
      }
    for (const start of all(xml, "commentRangeStart")) {
      const item = authors.get(start.getAttribute("w:id"));
      let next = start.nextElementSibling;
      while (
        next &&
        !all(next, "t").length &&
        next.localName !== "commentRangeEnd"
      )
        next = next.nextElementSibling;
      if (item && next) annotations.set(all(next, "t")[0], item);
    }
    if (authors.size)
      warnings.push(
        "Comment anchors use the first marked text run. Check replies after conversion.",
      );
  }
  if (warnings.length) layout.warnings = warnings;
  const notes = new Map();
  for (const type of ["footnote", "endnote"]) {
    const fn = zip.file("word/" + type + "s.xml");
    if (fn)
      for (const n of all(
        new DOMParser().parseFromString(await fn.async("string"), "text/xml"),
        type,
      )) {
        notes.set(
          type + "Reference" + n.getAttribute("w:id"),
          all(n, "p")
            .map((p) =>
              all(p, "t")
                .map((t) => t.textContent)
                .join(""),
            )
            .join("\n")
            .trim(),
        );
      }
  }
  for (const group of all(xml, "sdt")) {
    if (all(group, "instrText").some((e) => /\bTOC\b/i.test(e.textContent))) {
      layout.toc = true;
      group.remove();
    }
  }
  // Word often rewrites simple fields into a series of runs on save.
  for (const p of all(xml, "p")) {
    let group: Element[] = [],
      depth = 0,
      nested = false,
      separated = false,
      code = "",
      text = "";
    for (const r of Array.from<Element>(p.children)) {
      if (r.localName !== "r") {
        group = [];
        depth = 0;
        continue;
      }
      const type = all(r, "fldChar")[0]?.getAttribute("w:fldCharType");
      if (type === "begin") {
        if (!depth) {
          group = [];
          nested = separated = false;
          code = text = "";
        } else nested = true;
        depth++;
      }
      if (!depth) continue;
      group.push(r);
      if (type === "separate") separated = true;
      if (separated)
        text += all(r, "t")
          .map((t) => t.textContent)
          .join("");
      else
        code += all(r, "instrText")
          .map((t) => t.textContent)
          .join("");
      if (
        type !== "end" ||
        --depth ||
        nested ||
        !/^\s*(REF|MERGEFIELD|SEQ|CITATION)\s/i.test(code)
      )
        continue;
      const field = xml.createElementNS(r.namespaceURI, "w:fldSimple");
      field.setAttributeNS(r.namespaceURI, "w:instr", code);
      const value = xml.createElementNS(r.namespaceURI, "w:t");
      value.textContent = text;
      field.append(value);
      group[0].before(field);
      for (const run of group) run.remove();
    }
  }
  for (const f of all(xml, "fldSimple")) {
    const code = (f.getAttribute("w:instr") || "").trim();
    const saved = all(f, "t")
      .map((t) => t.textContent)
      .join("");
    const seq = /^SEQ\s+(Figure|Table|Equation)\b/i.exec(code),
      ref = /^REF\s+([a-z][a-z0-9_]{0,39})\b/i.exec(code),
      merge = /^MERGEFIELD\s+(?:"([^"]+)"|(\S+))/i.exec(code);
    const r = xml.createElementNS(f.namespaceURI, "w:r"),
      t = xml.createElementNS(f.namespaceURI, "w:t");
    let text = saved;
    const cite = /^CITATION\s+["]?([A-Za-z0-9_-]{1,80})["]?(?:\s|$)/i.exec(
      code,
    );
    if (cite && layout.sources?.some((s) => s.tag === cite[1]))
      text = mark({ field: "cite", value: cite[1], text: saved || cite[1] });
    else if (seq) {
      const prefix = all(f.previousElementSibling, "t").at(-1);
      if (prefix?.textContent?.endsWith(seq[1] + " "))
        prefix.textContent = prefix.textContent.slice(0, -seq[1].length - 1);
      text = mark({
        field: "caption",
        value: seq[1],
        text: seq[1] + " " + saved,
      });
    } else if (ref) text = mark({ field: "ref", value: ref[1], text: saved });
    else if (merge)
      text = mark({
        field: "merge",
        value: merge[1] || merge[2],
        text: saved || "«" + (merge[1] || merge[2]) + "»",
      });
    t.textContent = text;
    r.append(t);
    f.replaceWith(r);
  }
  function paragraphCss(pp) {
    const indent = all(pp, "ind")[0],
      spacing = all(pp, "spacing")[0],
      paragraph: any = {};
    const box = all(pp, "pBdr")[0];
    const edges = box
      ? ["left", "top", "right", "bottom"].map((k) => all(box, k)[0])
      : [];
    if (
      edges.length &&
      edges.every(
        (e) =>
          e?.getAttribute("w:val") === "single" &&
          e.getAttribute("w:color") === edges[0].getAttribute("w:color"),
      )
    ) {
      const color = edges[0].getAttribute("w:color");
      if (/^[a-f0-9]{6}$/i.test(color)) {
        paragraph.border = "1pt solid #" + color;
        paragraph.padding = "6pt";
      }
    }
    const shade = Array.from<Element>(pp?.children || [])
      .find((e) => e.localName === "shd")
      ?.getAttribute("w:fill");
    if (/^[a-f0-9]{6}$/i.test(shade || ""))
      paragraph.backgroundColor = "#" + shade;
    const widow = all(pp, "widowControl")[0];
    if (widow) {
      const lines = ["0", "off", "false"].includes(widow.getAttribute("w:val"))
        ? "1"
        : "2";
      Object.assign(paragraph, { widows: lines, orphans: lines });
    }
    for (const [tag, style, val] of [
      ["keepNext", "breakAfter", "avoid"],
      ["keepLines", "breakInside", "avoid"],
      ["pageBreakBefore", "breakBefore", "page"],
    ]) {
      if (
        all(pp, tag).some(
          (n) => !["false", "0", "off"].includes(n.getAttribute("w:val")),
        )
      )
        paragraph[style] = val;
      else if (all(pp, tag).length)
        paragraph[style] = style === "breakBefore" ? "auto" : "";
    }
    for (const [node, attr, k] of [
      [indent, "firstLine", "textIndent"],
      [indent, "left", "marginLeft"],
      [indent, "right", "marginRight"],
      [spacing, "before", "marginTop"],
      [spacing, "after", "marginBottom"],
    ] as const) {
      const v = node?.getAttribute("w:" + attr);
      if (v != null && Number.isFinite(+v)) paragraph[k] = +v / 15 + "px";
    }
    const hanging = Number(indent?.getAttribute("w:hanging"));
    if (hanging > 0) paragraph["textIndent"] = -hanging / 15 + "px";
    const line = Number(spacing?.getAttribute("w:line")),
      rule = spacing?.getAttribute("w:lineRule");
    if (line > 0 && line <= 4000)
      paragraph["lineHeight"] =
        rule === "exact" || rule === "atLeast"
          ? line / 15 + "px"
          : String(line / 240);
    if (rule === "atLeast" && line > 0)
      paragraph["--word-line-rule"] = "atLeast";
    const align = {
      both: "justify",
      center: "center",
      right: "right",
      left: "left",
    }[value(pp, "jc")];

    if (align) paragraph.textAlign = align;
    return paragraph;
  }
  function runCss(props) {
    const face = all(props, "rFonts")[0]?.getAttribute("w:ascii");
    const size = +value(props, "sz") / 2;
    const color = rgb(value(props, "color"));
    return {
      fontVariant:
        all(props, "smallCaps").length &&
        !["0", "false", "off"].includes(value(props, "smallCaps"))
          ? "small-caps"
          : undefined,
      fontWeight:
        all(props, "b").length &&
        !["0", "off", "false"].includes(value(props, "b"))
          ? "bold"
          : all(props, "b").length
            ? "normal"
            : undefined,
      fontStyle:
        all(props, "i").length &&
        !["0", "off", "false"].includes(value(props, "i"))
          ? "italic"
          : all(props, "i").length
            ? "normal"
            : undefined,
      fontFamily: face && /^[\w .-]+$/.test(face) ? face : undefined,
      fontSize: size >= 4 && size <= 300 ? size + "pt" : undefined,
      color,
      backgroundColor: rgb(all(props, "shd")[0]?.getAttribute("w:fill")),
    };
  }
  const raw = await zip.file("word/styles.xml")?.async("string");
  const stylesRoot =
    raw && !/<!DOCTYPE/i.test(raw)
      ? new DOMParser().parseFromString(raw, "application/xml").documentElement
      : null;
  await resolveTheme(zip, xml, stylesRoot, layout);
  const resolve = await wordStyles(stylesRoot, layout, paragraphCss, runCss);
  for (const p of all(xml, "p")) {
    const resolved = resolve(p),
      pp = resolved.paragraph;
    const bookmark = all(p, "bookmarkStart")
      .map((b) => b.getAttribute("w:name"))
      .find((n) => /^[a-z][a-z0-9_]{0,39}$/i.test(n || ""));
    const paragraph = paragraphCss(pp),
      align = paragraph.textAlign;
    for (const r of Array.from<Element>(p.children)
      .filter((c) => c.localName === "r" || c.localName === "hyperlink")
      .flatMap((c) => (c.localName === "r" ? [c] : all(c, "r")))) {
      const props = resolved.run(r);
      const style = runCss(props),
        characterId = resolved.runId(r);
      const direct = runCss(
        Array.from(r.children).find((c) => c.localName === "rPr"),
      );
      for (const node of Array.from<Element>(r.children)) {
        if (
          node.localName === "t" &&
          node.textContent &&
          !node.textContent.startsWith(token) &&
          (bookmark ||
            resolved.paragraphId ||
            characterId ||
            align ||
            Object.keys(paragraph).length ||
            annotations.has(node) ||
            Object.values(style).some(Boolean))
        ) {
          node.textContent = mark({
            ink: colorRef(all(props, "color")[0], "theme"),
            face: all(props, "rFonts")[0]
              ?.getAttribute("w:asciiTheme")
              ?.slice(0, 5),
            paragraphId: resolved.paragraphId,
            characterId,
            directParagraph: Object.keys(resolved.direct),
            directRun: Object.keys(direct).filter((k) => direct[k]),
            text: node.textContent,
            align,
            style,
            paragraph,
            bookmark,
            comment: annotations.get(node),
          });
        } else if (
          node.localName === "footnoteReference" ||
          node.localName === "endnoteReference" ||
          (node.localName === "br" &&
            ["page", "column"].includes(node.getAttribute("w:type")))
        ) {
          const t = xml.createElementNS(r.namespaceURI, "w:t");
          t.textContent = mark(
            node.localName === "br"
              ? { page: true, column: node.getAttribute("w:type") === "column" }
              : {
                  end: node.localName === "endnoteReference",
                  note:
                    notes.get(node.localName + node.getAttribute("w:id")) ||
                    "Note",
                },
          );
          node.replaceWith(t);
        }
      }
    }
    for (const t of all(p, "t"))
      if (t.textContent.startsWith(token)) {
        const item = marks[parseInt(t.textContent.slice(token.length)) - 1];
        if (item?.field) Object.assign(item, { paragraph, bookmark, align });
      }
  }
  // Mammoth treats the presence of tblHeader as true even when Word disables it.
  for (const flag of all(xml, "tblHeader"))
    if (
      ["0", "off", "false"].includes(flag.getAttribute("w:val")?.toLowerCase())
    )
      flag.remove();
  zip.file("word/document.xml", new XMLSerializer().serializeToString(xml));
  const html = (
    await m.convertToHtml(
      { arrayBuffer: await zip.generateAsync({ type: "arraybuffer" }) },
      { styleMap: ["u => u", "strike => s"], ignoreEmptyParagraphs: false },
    )
  ).value;
  const root = parse(html);
  styleTables(root, xml, stylesRoot);
  for (const table of root.querySelectorAll("table")) {
    for (const row of Array.from(table.rows)) {
      if (row.dataset.repeat !== "yes") break;
      table.createTHead().append(row);
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode())
    if (walker.currentNode.textContent.includes(token))
      nodes.push(walker.currentNode);
  let i = 0,
    endNumber = 0;
  for (const n of nodes) {
    const parts = n.textContent.split(new RegExp(token + "([0-9]+)Z", "g"));
    const p = n.parentElement.closest("p,h1,h2,h3,h4,h5,h6,li");
    n.replaceWith(
      ...parts.map((v, k) => {
        if (!(k % 2)) return v;
        const item = marks[+v - 1];
        if (item.math)
          return equation(item.math[0], item.math[1], item.math[2]);
        if (item.section) {
          const hr = document.createElement("hr");
          Object.assign(hr.dataset, item);
          hr.title = item.section;
          return hr;
        }
        if (item.page) {
          const b = document.createElement("hr");
          if (item.column) {
            b.dataset.columnBreak = "1";
            b.title = "Column break";
          } else b.dataset.break = "1";
          return b;
        }
        if (item.note) {
          const b = document.createElement("sup");
          b.dataset[item.end ? "endnote" : "note"] = item.note;
          b.title = item.note;
          b.textContent = String(item.end ? ++endNumber : ++i);
          return b;
        }
        if (p && item.paragraph) {
          const { "--word-line-rule": rule, ...styles } = item.paragraph;
          if (rule === "atLeast") p.dataset.lineRule = rule;
          Object.assign(p.style, styles);
        }
        if (p && item.align) p.style.textAlign = item.align;
        const span = document.createElement("span");
        if (p && item.paragraphId) {
          p.dataset.namedStyle = item.paragraphId;
          if (item.directParagraph.length)
            p.dataset.styleOverrides = item.directParagraph.join(" ");
        }
        if (item.characterId) span.dataset.namedStyle = item.characterId;
        if ((item.characterId || item.paragraphId) && item.directRun?.length)
          span.dataset.styleOverrides = item.directRun.join(" ");
        if (item.ink) span.dataset.themeInk = item.ink;
        if (["major", "minor"].includes(item.face))
          span.dataset.themeFace = item.face;
        span.textContent = item.text;
        if (p && item.bookmark) p.dataset.bookmark = item.bookmark;
        if (item.field) {
          span.dataset[item.field] = item.value;
          return span;
        }
        if (item.comment) span.dataset.comment = JSON.stringify(item.comment);
        for (const [key, val] of Object.entries(item.style))
          if (val) span.style[key] = val;
        return span.hasAttributes() ? span : item.text;
      }),
    );
  }
  // A Word break can occur inside a formatted run or hyperlink. Split
  // through all inline ancestors while retaining formatting on either side.
  for (const hr of root.querySelectorAll(
    "hr[data-break],hr[data-section],hr[data-column-break]",
  )) {
    const block = hr.closest("p,h1,h2,h3,h4,h5,h6");
    if (!block) continue;
    while (hr.parentElement !== block) {
      const parent = hr.parentElement,
        right = parent.cloneNode(false);
      while (hr.nextSibling) right.appendChild(hr.nextSibling);
      parent.after(hr, right);
      if (!parent.textContent && !parent.querySelector("br,img"))
        parent.remove();
      if (!right.textContent && !(right as Element).querySelector("br,img"))
        right.parentNode.removeChild(right);
    }
  }
  root
    .querySelectorAll(
      "p:has(>hr),h1:has(>hr),h2:has(>hr),h3:has(>hr),h4:has(>hr),h5:has(>hr),h6:has(>hr)",
    )
    .forEach((p) => {
      const parts = Array.from(p.childNodes),
        out = [];
      let copy = p.cloneNode(false);
      for (const n of parts) {
        if (n instanceof HTMLHRElement) {
          if (copy.textContent || (copy as Element).querySelector("br,img,sup"))
            out.push(copy);
          out.push(n);
          copy = p.cloneNode(false);
        } else copy.appendChild(n);
      }
      if (copy.textContent || (copy as Element).querySelector("br,img,sup"))
        out.push(copy);
      p.replaceWith(...out);
    });
  restorePictures(root, xml, layout);
  return root.innerHTML;
}
export function hex(s) {
  if (/^#[\da-f]{6}$/i.test(s)) return s.slice(1);
  const m = s?.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  if (m)
    return m
      .slice(1)
      .map((v) => (+v).toString(16).padStart(2, "0"))
      .join("");
}
