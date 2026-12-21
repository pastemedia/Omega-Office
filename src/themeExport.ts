import JSZip from "jszip";
import { design, palette, themeValues, validRef, paint } from "./liveTheme";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const child = (el: Element, key: string) =>
  Array.from(el.children).find((c) => c.localName === key);
function tag(doc: Document, name: string, attrs = {}) {
  const n = doc.createElementNS(W, "w:" + name);
  for (const [k, v] of Object.entries(attrs))
    n.setAttributeNS(W, "w:" + k, String(v));
  return n;
}
function color(v, theme, fill = false) {
  const attr = fill ? "fill" : "val",
    prefix = fill ? "themeFill" : "theme";
  const result = { [attr]: paint(v, theme) };
  if (validRef(v)) {
    const [key, tint, shade] = v.split(":");
    result[fill ? prefix : "themeColor"] = key;
    if (tint) result[prefix + "Tint"] = tint;
    if (shade) result[prefix + "Shade"] = shade;
  }
  return result;
}
function themePart(theme) {
  const colors = Object.keys(palette)
    .map((k) => `<a:${k}><a:srgbClr val="${theme[k]}"/></a:${k}>`)
    .join("");
  const fonts = ["major", "minor"]
    .map(
      (k) =>
        `<a:${k}Font><a:latin typeface="${theme[k]}"/><a:ea typeface=""/><a:cs typeface=""/></a:${k}Font>`,
    )
    .join("");
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const line = '<a:ln w="12700">' + fill + '<a:prstDash val="solid"/></a:ln>';
  return `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Omega"><a:themeElements><a:clrScheme name="Omega">${colors}</a:clrScheme><a:fontScheme name="Omega">${fonts}</a:fontScheme><a:fmtScheme name="Omega"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}
export function themeWriter(data) {
  const theme = themeValues(data.wordTheme);
  const tables = new Map(),
    runs = [];
  const marker = "OmegaTheme" + crypto.randomUUID() + "_";
  function text(node: Text) {
    const span = node.parentElement.closest<HTMLElement>(
      "[data-theme-ink],[data-theme-face]",
    );
    if (!span) return node.data;
    const themeInk =
      node.parentElement.closest<HTMLElement>("[data-theme-ink]")?.dataset
        .themeInk;
    const themeFace =
      node.parentElement.closest<HTMLElement>("[data-theme-face]")?.dataset
        .themeFace;
    const ink = validRef(themeInk) ? themeInk : null,
      face = ["major", "minor"].includes(themeFace) ? themeFace : null;
    if (!ink && !face) return node.data;
    // The packer also emits runs for fields and revisions. Match only marked text.
    return marker + (runs.push({ ink, face }) - 1) + "_" + node.data;
  }
  function table(t: HTMLTableElement) {
    const d = design(t);
    if (!d) return;
    const id = "OmegaGrid" + (tables.size + 1);
    tables.set(id, d);
    return id;
  }
  async function save(blob: Blob) {
    if (!runs.length && !tables.size && !data.wordTheme) return blob;
    const z = await JSZip.loadAsync(blob);
    async function part(path) {
      return new DOMParser().parseFromString(
        await z.file(path).async("string"),
        "application/xml",
      );
    }
    const body = await part("word/document.xml"),
      styles = await part("word/styles.xml");
    for (const t of Array.from(body.getElementsByTagNameNS(W, "t"))) {
      if (!t.textContent.startsWith(marker)) continue;
      const end = t.textContent.indexOf("_", marker.length);
      const { ink, face } =
        runs[Number(t.textContent.slice(marker.length, end))];
      t.textContent = t.textContent.slice(end + 1);
      t.setAttributeNS(
        "http://www.w3.org/XML/1998/namespace",
        "xml:space",
        "preserve",
      );
      const r = t.parentElement;
      let pr = child(r, "rPr");
      if (!pr) {
        pr = tag(body, "rPr");
        r.prepend(pr);
      }
      if (ink) {
        const n = tag(body, "color", color(ink, theme));
        const old = child(pr, "color");
        if (old) old.replaceWith(n);
        else {
          const later = Array.from(pr.children).find((c) =>
            [
              "spacing",
              "sz",
              "szCs",
              "highlight",
              "u",
              "shd",
              "vertAlign",
              "lang",
            ].includes(c.localName),
          );
          pr.insertBefore(n, later || null);
        }
      }
      if (face) {
        let f = child(pr, "rFonts");
        if (!f) {
          f = tag(body, "rFonts");
          const style = child(pr, "rStyle");
          if (style) style.after(f);
          else pr.prepend(f);
        }
        for (const k of ["ascii", "hAnsi"]) {
          f.setAttributeNS(W, "w:" + k, theme[face]);
          f.setAttributeNS(
            W,
            "w:" + k + "Theme",
            face + (k === "ascii" ? "Ascii" : "HAnsi"),
          );
        }
      }
    }
    for (const pr of Array.from(body.getElementsByTagNameNS(W, "tblPr"))) {
      const id = child(pr, "tblStyle")?.getAttributeNS(W, "val");
      const d = tables.get(id);
      if (!d) continue;
      const def = tag(styles, "style", {
        type: "table",
        styleId: id,
        customStyle: 1,
      });
      def.append(tag(styles, "name", { val: "Omega Grid " + id.slice(9) }));
      const props = tag(styles, "tblPr");
      props.append(
        tag(styles, "tblStyleRowBandSize", { val: d.h }),
        tag(styles, "tblStyleColBandSize", { val: d.v }),
      );
      def.append(props);
      for (const [key, v] of Object.entries(d.fills)) {
        const tc = tag(styles, "tcPr");
        tc.append(
          tag(styles, "shd", { val: "clear", ...color(v, theme, true) }),
        );
        if (key === "wholeTable") def.append(tc);
        else {
          const rule = tag(styles, "tblStylePr", { type: key });
          rule.append(tc);
          def.append(rule);
        }
      }
      styles.documentElement.append(def);
      child(pr, "tblLook")?.remove();
      pr.append(
        tag(body, "tblLook", {
          firstRow: +!!d.first,
          lastRow: +!!d.last,
          firstColumn: +!!d.left,
          lastColumn: +!!d.right,
          noHBand: +!d.rows,
          noVBand: +!d.cols,
        }),
      );
    }
    const rel = await part("word/_rels/document.xml.rels"),
      types = await part("[Content_Types].xml");
    const add = (doc, name, attrs) => {
      const n = doc.createElementNS(doc.documentElement.namespaceURI, name);
      for (const [key, v] of Object.entries(attrs))
        n.setAttribute(key, String(v));
      doc.documentElement.append(n);
    };
    add(rel, "Relationship", {
      Id: "rOmegaTheme",
      Type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme",
      Target: "theme/theme1.xml",
    });
    add(types, "Override", {
      PartName: "/word/theme/theme1.xml",
      ContentType: "application/vnd.openxmlformats-officedocument.theme+xml",
    });
    z.file("word/theme/theme1.xml", themePart(theme));
    for (const [path, doc] of Object.entries({
      "word/document.xml": body,
      "word/styles.xml": styles,
      "word/_rels/document.xml.rels": rel,
      "[Content_Types].xml": types,
    })) {
      const xml = new XMLSerializer().serializeToString(doc);
      if (xml.includes(marker))
        throw Error("Unable to save linked text safely.");
      z.file(path, xml);
    }
    return z.generateAsync({ type: "blob", compression: "DEFLATE" });
  }
  return { text, table, save };
}
