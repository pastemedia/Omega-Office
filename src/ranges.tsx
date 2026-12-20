import React, { useState } from "react";
import { letter, column, rowNum, COLUMNS } from "./coordinates";
import {
  X,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignRight,
  AlignCenter,
} from "lucide-react";
export function rectangle(input: string) {
  const [a, b = a, ...extra] = input.toUpperCase().trim().split(":");
  if (extra.length || ![a, b].every((k) => /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(k)))
    return;
  const x = column(a),
    y = rowNum(a) - 1,
    right = column(b),
    bottom = rowNum(b) - 1;
  if (x > right || y > bottom || right >= COLUMNS || bottom >= 1048576) return;
  return {
    a,
    b,
    x,
    y,
    right,
    bottom,
    ref: a + ":" + b,
    size: (right - x + 1) * (bottom - y + 1),
  };
}
export const inside = (r, x, y) =>
  x >= r.x && x <= r.right && y >= r.y && y <= r.bottom;
export const intersects = (r, t) =>
  r.x <= t.right && r.right >= t.x && r.y <= t.bottom && r.bottom >= t.y;
export function FormatRange({ s, change, cell, close, notice }) {
  const [ref, set] = useState(cell);
  const r = rectangle(ref);
  const current = s.styles[r?.a] || {};
  function apply(patch, fmt?) {
    if (!r || r.size > 20000)
      return notice("Choose a range of up to 20,000 cells");
    const styles = { ...s.styles },
      formats = { ...s.formats };
    for (let y = r.y; y <= r.bottom; y++)
      for (let x = r.x; x <= r.right; x++) {
        const key = letter(x) + (y + 1);
        if (patch) styles[key] = { ...styles[key], ...patch };
        if (fmt) formats[key] = fmt;
      }
    change({ styles, formats });
  }
  const merges = s.merges || [];
  const overlap = r && merges.filter((m) => intersects(r, rectangle(m)));
  function merge() {
    if (!r) return notice("Enter a range such as A1:C1");
    if (overlap.length)
      return change({ merges: merges.filter((m) => !overlap.includes(m)) });
    if (r.size < 2 || r.size > 10000) return notice("Choose 2 to 10,000 cells");
    if (
      Object.keys(s.cells).some(
        (k) =>
          k !== r.a &&
          inside(r, column(k), rowNum(k) - 1) &&
          s.cells[k] != null &&
          s.cells[k] !== "",
      )
    )
      return notice("Move the other values before merging");
    change({ merges: [...merges, r.ref] });
  }
  return (
    <div className="tools rangeTools">
      <b>Format</b>
      <input
        aria-label="Cell range"
        value={ref}
        placeholder="A1:C6"
        onChange={(e) => set(e.target.value.toUpperCase())}
      />
      {[
        [Bold, "Bold", "fontWeight", "bold", "normal"],
        [Italic, "Italic", "fontStyle", "italic", "normal"],
        [Underline, "Underline", "textDecoration", "underline", "none"],
        [AlignLeft, "Left", "textAlign", "left"],
        [AlignCenter, "Center", "textAlign", "center"],
        [AlignRight, "Right", "textAlign", "right"],
      ].map(([Icon, label, key, on, off]: any) => (
        <button
          key={label}
          title={label + " range"}
          className={current[key] === on ? "chosen" : ""}
          onClick={() =>
            apply({ [key]: current[key] === on && off ? off : on })
          }
        >
          <Icon />
        </button>
      ))}
      Text
      <input
        type="color"
        aria-label="Range text colour"
        value={current.color || "#172333"}
        onChange={(e) => apply({ color: e.target.value })}
      />
      Fill
      <input
        type="color"
        aria-label="Range fill"
        value={current.background || "#ffffff"}
        onChange={(e) => apply({ background: e.target.value })}
      />
      <select
        aria-label="Range number format"
        value={s.formats?.[r?.a] || "General"}
        onChange={(e) => apply(null, e.target.value)}
      >
        {formats.map(([fmt, name]) => (
          <option key={fmt} value={fmt}>
            {name}
          </option>
        ))}
      </select>
      <button onClick={merge}>{overlap?.length ? "Unmerge" : "Merge"}</button>
      <button
        onClick={() =>
          change({
            freeze: s.freeze
              ? null
              : { state: "frozen", ySplit: 1, topLeftCell: "A2" },
          })
        }
      >
        {s.freeze ? "Unfreeze in Excel" : "Freeze top row in Excel"}
      </button>
      <button title="Close formatting" onClick={close}>
        <X />
      </button>
    </div>
  );
}
export const formats = [
  ["General", "General"],
  ["#,##0.00", "Number"],
  ["0.00%", "Percent"],
  ["$#,##0.00", "Currency"],
  ["₹#,##0.00", "Rupees"],
  ["yyyy-mm-dd", "Date"],
  ["dd/mm/yyyy", "Day / month / year"],
  ["0", "Integer"],
  ["@", "Text"],
];
export function parseCell(v, fmt) {
  if (fmt === "@" || typeof v !== "string") return v;
  if (
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    isFinite(Date.parse(v)) &&
    new Date(v).toISOString().startsWith(v)
  )
    return Date.parse(v) / 86400000 + 25569;
  if (/^(true|false)$/i.test(v)) return v.toUpperCase() === "TRUE";
  return v !== "" && Number.isFinite(+v) && String(+v) === v ? +v : v;
}
