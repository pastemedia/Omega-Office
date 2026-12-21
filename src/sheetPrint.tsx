import { CellPictures } from "./sheetPictures";
import { Sparkline } from "./sparklines";
import React from "react";
import { rectangle } from "./ranges";
import { letter, column, rowNum } from "./coordinates";
import { display } from "./analysis";
import { paint } from "./rules";
export function Paper({ s, values, shown, preview, printing, close }) {
  const print = s.printSettings || {};
  const area = rectangle((print.printArea || "").replaceAll("$", ""));
  const letterSize =
    { 1: "Letter", 5: "Legal", 8: "A3", 9: "A4" }[print.paperSize] || "A4";
  const orientation =
    print.orientation === "landscape" ? "landscape" : "portrait";
  const [top, right, bottom, left] = ["top", "right", "bottom", "left"].map(
    (k) => {
      const v = Number(print.margins?.[k]);
      return Number.isFinite(v) ? Math.min(3, Math.max(0, v)) : 0.5;
    },
  );
  const padding = [top, right, bottom, left].map((n) => n + "in").join(" ");
  const width =
    {
      Letter: [816, 1056],
      Legal: [816, 1344],
      A3: [1123, 1587],
      A4: [794, 1123],
    }[letterSize][orientation === "portrait" ? 0 : 1] -
    96 * (left + right);
  const css = (t) =>
    Array.from(String(t))
      .map((c) => "\\" + c.codePointAt(0).toString(16) + " ")
      .join("");
  const rule =
    "@media print{@page{size:" +
    letterSize +
    " " +
    orientation +
    ";margin:" +
    padding +
    ';@top-left{content:"' +
    css(s.printHeader || "") +
    '"}@bottom-left{content:"' +
    css(s.printFooter || "") +
    '"}@bottom-right{content:' +
    (s.pageNumbers ? "counter(page)" : "none") +
    "}}}";
  if (!printing && !preview) return <style>{rule}</style>;
  const keys = [
    ...(s.pictures || []).map((m) => m.key),
    ...Object.keys(s.cells),
    ...Object.keys(s.sparklines || {}),
  ];
  const cols = area
    ? Array.from({ length: area.right - area.x + 1 }, (_, i) => i + area.x)
    : [...new Set(keys.map(column))].sort((a, b) => a - b);
  const rows = area
    ? Array.from({ length: area.bottom - area.y + 1 }, (_, i) => i + area.y)
    : [
        ...new Set([
          ...shown,
          ...(s.pictures || []).map((m) => rowNum(m.key) - 1),
          ...Object.keys(s.sparklines || {}).map((k) => rowNum(k) - 1),
        ]),
      ].sort((a, b) => a - b);
  const scale = print.fitToPage
    ? Math.min(1, width / Math.max(1, cols.length * 110))
    : 1;
  const render = (y) => (
    <tr key={y}>
      {print.showRowColHeaders && <th>{y + 1}</th>}
      {cols.map((x) => {
        const c = letter(x),
          k = c + (y + 1);
        return (
          <td
            key={x}
            style={{
              ...s.styles[k],
              ...paint(y ? s.rules?.[c] : null, values[y]?.[x]),
            }}
          >
            {s.sparklines?.[k] && (values[y]?.[x] ?? "") === "" ? (
              <Sparkline model={s.sparklines[k]} values={values} />
            ) : (
              String(display(values[y]?.[x], s.formats?.[k]))
            )}
            <CellPictures images={s.pictures} k={k} />
          </td>
        );
      })}
    </tr>
  );
  const table =
    rows.length * cols.length > 100000 ? (
      <p>Print area too large. Select a smaller range.</p>
    ) : (
      <table
        className={
          "sheetPaper" + (print.showGridLines ? "" : " hidePrintLines")
        }
        style={{ zoom: scale }}
      >
        {(print.showRowColHeaders || s.repeat) && (
          <thead>
            {print.showRowColHeaders && (
              <tr>
                <th />
                {cols.map((x) => (
                  <th key={x}>{letter(x)}</th>
                ))}
              </tr>
            )}
            {s.repeat && rows.length > 0 && render(rows[0])}
          </thead>
        )}
        <tbody>{rows.slice(s.repeat ? 1 : 0).map(render)}</tbody>
      </table>
    );
  return (
    <>
      <style>{rule}</style>
      <div className="printed">{table}</div>
      {preview && (
        <div className="shade paperOverlay">
          <div className="dialog">
            <div className="row">
              <b>
                {letterSize} · {orientation} · {rows.length} rows
              </b>
              <div className="grow" />
              <button onClick={close}>Close preview</button>
              <button className="primary" onClick={() => window.print()}>
                Print
              </button>
            </div>
            <div className="paperScroll">
              <section style={{ width: width + 96 * (left + right), padding }}>
                <header>{s.printHeader}</header>
                {table}
                <footer>{s.printFooter}</footer>
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
