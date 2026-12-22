import {
  transform,
  themeValues,
  groups as fillGroups,
  colorRef,
} from "./liveTheme";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const attr = (n: Element, k: string) => n?.getAttributeNS(W, k);
const child = (n: Element, k: string) =>
  n && Array.from(n.children).find((c) => c.localName === k);
const children = (n: Element, k: string) =>
  Array.from(n?.children ?? []).filter((c) => c.localName === k);
const valid = (v: string) => /^[0-9a-f]{6}$/i.test(v);
export async function resolveTheme(
  zip,
  xml: Document,
  styles: Element,
  layout,
) {
  const raw = await zip.file("word/theme/theme1.xml")?.async("string");
  if (!raw || /<!DOCTYPE/i.test(raw)) return;
  const theme = new DOMParser().parseFromString(raw, "application/xml");
  const scheme = theme.getElementsByTagNameNS("*", "clrScheme")[0];
  const colors = new Map<string, string>();
  for (const n of Array.from(scheme?.children ?? [])) {
    const value = n.firstElementChild;
    const hex = value?.getAttribute(
      value.localName === "sysClr" ? "lastClr" : "val",
    );
    if (valid(hex)) colors.set(n.localName, hex);
  }
  const fonts = {};
  for (const k of ["major", "minor"]) {
    const latin = child(
      theme.getElementsByTagNameNS("*", k + "Font")[0],
      "latin",
    )?.getAttribute("typeface");
    if (latin) fonts[k] = latin;
  }
  layout.wordTheme = themeValues({ ...Object.fromEntries(colors), ...fonts });
  const aliases = {
    dark1: "dk1",
    dark2: "dk2",
    light1: "lt1",
    light2: "lt2",
    text1: "dk1",
    text2: "dk2",
    background1: "lt1",
    background2: "lt2",
    hyperlink: "hlink",
    followedHyperlink: "folHlink",
  };
  for (const root of [xml, styles]) {
    if (!root) continue;
    for (const n of Array.from(root.getElementsByTagNameNS(W, "*"))) {
      if (n.localName === "rFonts") {
        const key = attr(n, "asciiTheme") || attr(n, "hAnsiTheme");
        if (/^(major|minor)(Ascii|HAnsi)$/.test(key)) {
          const font = theme.getElementsByTagNameNS(
            "*",
            key.slice(0, 5) + "Font",
          )[0];
          const latin = child(font, "latin")?.getAttribute("typeface");
          if (latin && /^[\w .-]+$/.test(latin))
            n.setAttributeNS(W, "w:ascii", latin);
        }
      }
      for (const prefix of ["theme", "themeFill"]) {
        const key = attr(n, prefix === "theme" ? "themeColor" : "themeFill");
        if (!key) continue;
        const rgb = colors.get(aliases[key] || key);
        if (!rgb) continue;
        const prop =
          prefix === "themeFill"
            ? "fill"
            : n.localName === "color"
              ? "val"
              : "color";
        n.setAttributeNS(
          W,
          "w:" + prop,
          transform(rgb, attr(n, prefix + "Tint"), attr(n, prefix + "Shade")),
        );
      }
    }
  }
}

const sideNames = ["top", "right", "bottom", "left"];
const css = {
  single: "solid",
  double: "double",
  dotted: "dotted",
  dashed: "dashed",
  dashSmallGap: "dashed",
  none: "none",
  nil: "none",
};
function renderBorder(cell: HTMLTableCellElement, i: number, b: Element) {
  if (!b) return;
  const kind = css[attr(b, "val")];
  if (!kind) return;
  const color = attr(b, "color"),
    points = +attr(b, "sz") / 8;
  const width = points > 0 && points <= 96 ? points : 0.75;
  cell.style.setProperty(
    "border-" + sideNames[i],
    kind === "none"
      ? "none"
      : width + "pt " + kind + " #" + (valid(color) ? color : "000000"),
  );
}
export function styleTables(root: HTMLElement, xml: Document, styles: Element) {
  const definitions = new Map(
    children(styles, "style")
      .filter((n) => attr(n, "type") === "table")
      .map((n) => [attr(n, "styleId"), n]),
  );
  const tables = xml.getElementsByTagNameNS(W, "tbl");
  root.querySelectorAll("table").forEach((table, index) => {
    const tbl = tables[index],
      props = child(tbl, "tblPr"),
      look = child(props, "tblLook");
    const rows = children(tbl, "tr");
    const chain: Element[] = [];
    let style = definitions.get(attr(child(props, "tblStyle"), "val"));
    while (style && !chain.includes(style) && chain.length < 64) {
      chain.unshift(style);
      style = definitions.get(attr(child(style, "basedOn"), "val"));
    }
    const flags = parseInt(attr(look, "val"), 16);
    function flag(k, mask, fallback = false) {
      const v = attr(look, k);
      return v != null
        ? ["true", "on", "1"].includes(v)
        : Number.isFinite(flags)
          ? !!(flags & mask)
          : fallback;
    }
    const first = flag("firstRow", 32),
      last = flag("lastRow", 64),
      left = flag("firstColumn", 128),
      right = flag("lastColumn", 256);
    const bands = (k) =>
      Math.max(
        1,
        +attr(child(props, k), "val") ||
          +attr(child(child(chain.at(-1), "tblPr"), k), "val") ||
          1,
      );
    const horizontal = bands("tblStyleRowBandSize"),
      vertical = bands("tblStyleColBandSize");
    const rules = new Map<string, Element[]>();
    for (const def of chain)
      for (const rule of children(def, "tblStylePr")) {
        const key = attr(rule, "type");
        if (!rules.has(key)) rules.set(key, []);
        rules.get(key).push(rule);
      }
    const fills = {};
    for (const k of fillGroups) {
      for (const def of [
        ...(k === "wholeTable" ? chain : []),
        ...(rules.get(k) || []),
      ]) {
        const shd = child(child(def, "tcPr"), "shd");
        if (shd) fills[k] = colorRef(shd, "themeFill") || attr(shd, "fill");
      }
    }
    if (Object.keys(fills).length)
      table.dataset.gridDesign = JSON.stringify({
        fills,
        first,
        last,
        left,
        right,
        rows: !flag("noHBand", 512),
        cols: !flag("noVBand", 1024, true),
        h: horizontal,
        v: vertical,
      });
    Array.from(table.rows).forEach((row, y) => {
      const source = rows[y],
        header = child(child(source, "trPr"), "tblHeader");
      const keep = child(child(source, "trPr"), "cantSplit");
      const height = child(child(source, "trPr"), "trHeight");
      const twips = Number(attr(height, "val"));
      if (twips > 0 && twips <= 31680 && attr(height, "hRule") !== "auto") {
        row.style.height = twips / 15 + "px";
        if (attr(height, "hRule") === "exact") row.dataset.exactHeight = "yes";
      }
      if (keep && !["false", "off", "0"].includes(attr(keep, "val")))
        row.dataset.keepRow = "yes";
      if (header && !["false", "off", "0"].includes(attr(header, "val")))
        row.dataset.repeat = "yes";
      const cells = children(source, "tc");
      const visible = cells.filter((c) => {
        const merge = child(child(c, "tcPr"), "vMerge");
        return !merge || attr(merge, "val") === "restart";
      });
      let col = 0;
      Array.from(row.cells).forEach((cell, j) => {
        const sourceCell = visible[j],
          tc = child(sourceCell, "tcPr");
        const above = y === 0,
          below = y + cell.rowSpan >= rows.length,
          start = sourceCell === cells[0],
          end = sourceCell === cells.at(-1);
        const own = child(tc, "shd");
        if (own) {
          cell.dataset.fixedFill = "yes";
          const ref = colorRef(own, "themeFill");
          if (ref) cell.dataset.themeFill = ref;
        }
        const groups = ["wholeTable"];
        if (
          !flag("noVBand", 1024, true) &&
          !((left && start) || (right && end))
        )
          groups.push(
            Math.floor((col - Number(left)) / vertical) % 2
              ? "band2Vert"
              : "band1Vert",
          );
        if (!flag("noHBand", 512) && !((first && above) || (last && below)))
          groups.push(
            Math.floor((y - Number(first)) / horizontal) % 2
              ? "band2Horz"
              : "band1Horz",
          );
        col += cell.colSpan;
        if (left && start) groups.push("firstCol");
        if (right && end) groups.push("lastCol");
        if (first && above) groups.push("firstRow");
        if (last && below) groups.push("lastRow");
        if (
          ((above && first) || (below && last)) &&
          ((start && left) || (end && right))
        )
          groups.push((above ? "n" : "s") + (start ? "w" : "e") + "Cell");
        const layers = [...chain, ...groups.flatMap((k) => rules.get(k) || [])];
        const cellLayers = [...layers.map((l) => child(l, "tcPr")), tc].filter(
          Boolean,
        );
        let fill;
        for (const layer of cellLayers) {
          const shd = child(layer, "shd");
          if (shd) fill = attr(shd, "fill");
        }
        if (valid(fill)) cell.style.backgroundColor = "#" + fill;
        const borders = [...layers.map((l) => child(l, "tblPr")), props]
          .map((p) => child(p, "tblBorders"))
          .filter(Boolean);
        const edges = [above, end, below, start];
        sideNames.forEach((name, i) => {
          let line;
          for (const b of borders)
            line =
              child(b, edges[i] ? name : i % 2 ? "insideV" : "insideH") || line;
          for (const layer of cellLayers) {
            const b = child(layer, "tcBorders");
            line =
              child(b, name) ||
              (i % 2 && child(b, i === 1 ? "end" : "start")) ||
              line;
          }
          renderBorder(cell, i, line);
        });
      });
    });
  });
}
