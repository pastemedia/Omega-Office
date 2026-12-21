// Keep spacing in Word's native twentieths of a point across conversions.
export function gapTwips(raw: unknown) {
  const n = Number(raw);
  return raw != null && Number.isInteger(n) && n >= 0 && n <= 14400 ? n : 390;
}
export function readColumns(node: Element) {
  const attr = (name: string) => node?.getAttribute("w:" + name);
  const cols = Number(attr("num"));
  return {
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
