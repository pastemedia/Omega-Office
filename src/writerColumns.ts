// Keep spacing in Word's native twentieths of a point across conversions.
export function gapTwips(raw: unknown) {
  const n = Number(raw);
  return raw != null && Number.isInteger(n) && n >= 0 && n <= 14400 ? n : 390;
}
export function readColumns(node: Element) {
  const attr = (name: string) => node?.getAttribute("w:" + name);
  const definitions = Array.from(node?.children ?? []).filter(
    (n) => n.localName === "col",
  );
  const custom = ["false", "0", "off"].includes(attr("equalWidth"));
  const cols =
    custom && definitions.length ? definitions.length : Number(attr("num"));
  const columnTracks = custom
    ? tracks(
        definitions.map((c) => ({
          width: Number(c.getAttribute("w:w")),
          space: Number(c.getAttribute("w:space") ?? 0),
        })),
        cols,
      )
    : undefined;
  return {
    columnTracks,
    columns: Number.isInteger(cols) && cols > 0 ? Math.min(3, cols) : 1,
    columnGapTwips: gapTwips(attr("space") ?? (cols > 1 ? 720 : 390)),
    columnSeparator: ["1", "true", "on"].includes(attr("sep")),
  };
}
export function columnLayout(data, section?: HTMLElement) {
  const ds = section?.dataset;
  const count = Number(ds ? ds.cols : data.columns);
  const gap = gapTwips(ds ? ds.colgap : data.columnGapTwips);
  const separate = ds ? ds.colsep === "true" : data.columnSeparator;
  return {
    columnCount: count === 2 || count === 3 ? String(count) : "auto",
    columnGap: gap / 15 + "px",
    columnRule: separate ? "1px solid currentColor" : "none",
  };
}

export type Track = { width: number; space: number };
export function tracks(value: unknown, count: number): Track[] | undefined {
  if (![2, 3].includes(count)) return;
  if (typeof value === "string" && value.length < 512) {
    try {
      value = JSON.parse(value);
    } catch {
      return;
    }
  }
  if (!Array.isArray(value) || value.length !== count) return;
  if (
    !value.every(
      (t) =>
        Number.isInteger(t?.width) &&
        t.width > 0 &&
        t.width <= 31680 &&
        Number.isInteger(t.space) &&
        t.space >= 0 &&
        t.space <= 14400,
    )
  )
    return;
  return value.map(({ width, space }) => ({ width, space }));
}

// CSS multi-column layout only supports equal widths. Where the document
// gives explicit boundaries, print each column in its own grid track.
export function placeTracks(part: HTMLElement, cols: Track[] | undefined) {
  if (!cols) return;
  const breaks = part.querySelectorAll(":scope > hr[data-column-break]");
  if (breaks.length !== cols.length - 1) return;
  const rule = part.style.columnRuleStyle === "solid";
  const children = Array.from(part.childNodes);
  part.replaceChildren();
  Object.assign(part.style, {
    display: "grid",
    columnCount: "auto",
    columnRule: "none",
    columnGap: "0",
    gridTemplateColumns: cols
      .flatMap(({ width, space }, i) =>
        i === cols.length - 1
          ? [width + "fr"]
          : [width + "fr", space / 20 + "pt"],
      )
      .join(" "),
  });
  let col = document.createElement("div");
  col.style.minWidth = "0";
  part.append(col);
  for (const n of children) {
    if (n instanceof HTMLHRElement && n.hasAttribute("data-column-break")) {
      const gap = document.createElement("div");
      if (rule) {
        const line = document.createElement("div");
        Object.assign(line.style, {
          borderLeft: "1px solid currentColor",
          width: "0",
          margin: "0 auto",
          height: "100%",
        });
        gap.append(line);
      }
      col = col.cloneNode(false) as HTMLDivElement;
      part.append(gap, col);
    } else col.append(n);
  }
}
