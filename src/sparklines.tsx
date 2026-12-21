import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  ChartLine,
  ChartColumn,
  ChartNoAxesColumn,
  Trash2,
} from "lucide-react";
import { rectangle, inside } from "./ranges";
import { keyAt, each, editing } from "./workbookTools";
const x14 = "http://schemas.microsoft.com/office/spreadsheetml/2009/9/main";
const xm = "http://schemas.microsoft.com/office/excel/2006/main";
const kinds = ["line", "column", "stacked"];
const names = ["Line", "Column", "Win/Loss"];
type Spark = { ref: string; kind: string; color: string };
export function validSpark(k: string, v: Spark) {
  const dest = rectangle(k),
    r = typeof v?.ref === "string" && rectangle(v.ref);
  return (
    dest?.size === 1 &&
    dest.a === k &&
    r &&
    r.size >= 2 &&
    r.size <= 2000 &&
    (r.x === r.right || r.y === r.bottom) &&
    !inside(r, dest.x, dest.y) &&
    kinds.includes(v.kind) &&
    /^#[a-f0-9]{6}$/i.test(v.color)
  );
}
export function importSparks(doc: Document, sheet: string) {
  const out: Record<string, Spark> = {};
  let count = 0;
  for (const group of doc.getElementsByTagNameNS(x14, "sparklineGroup")) {
    const kind = group.getAttribute("type") || "line";
    const rgb = group
      .getElementsByTagNameNS(x14, "colorSeries")[0]
      ?.getAttribute("rgb");
    const color = rgb ? "#" + rgb.slice(-6) : "#087e61";
    for (const node of group.getElementsByTagNameNS(x14, "sparkline")) {
      const read = (tag) =>
        node.getElementsByTagNameNS(xm, tag)[0]?.textContent.trim() || "";
      const key = read("sqref").replaceAll("$", "").toUpperCase();
      const f = read("f"),
        pos = f.lastIndexOf("!");
      if (
        pos >= 0 &&
        f
          .slice(0, pos)
          .replace(/^'|'$/g, "")
          .replaceAll("''", "'")
          .toLowerCase() !== sheet.toLowerCase()
      )
        continue;
      const model = {
        kind,
        color,
        ref: f
          .slice(pos + 1)
          .replaceAll("$", "")
          .toUpperCase(),
      };
      if (validSpark(key, model)) out[key] = model;
      if (++count >= 5000) return out;
    }
  }
  return out;
}
export function exportSparks(xml: string, sheet) {
  const doc = new DOMParser().parseFromString(xml, "application/xml"),
    root = doc.documentElement;
  const add = (p, ns, tag, attrs = {}, text?) => {
    const el = doc.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text != null) el.textContent = text;
    return p.appendChild(el);
  };
  const list =
    Array.from(root.children).find((n) => n.localName === "extLst") ||
    add(root, root.namespaceURI, "extLst");
  const ext = add(list, root.namespaceURI, "ext", {
    uri: "{05C60535-1F16-4fd2-B633-F4F36F0B64E0}",
  });
  const groups = add(ext, x14, "x14:sparklineGroups");
  const prefix = "'" + sheet.name.replaceAll("'", "''") + "'!";
  for (const [key, m] of Object.entries<Spark>(sheet.sparklines)) {
    if (!validSpark(key, m)) continue;
    const group = add(groups, x14, "x14:sparklineGroup", {
      type: m.kind,
      displayEmptyCellsAs: "gap",
      negative: 1,
    });
    add(group, x14, "x14:colorSeries", {
      rgb: "FF" + m.color.slice(1).toUpperCase(),
    });
    add(group, x14, "x14:colorNegative", { rgb: "FFC43842" });
    const item = add(add(group, x14, "x14:sparklines"), x14, "x14:sparkline");
    add(item, xm, "xm:f", {}, prefix + m.ref);
    add(item, xm, "xm:sqref", {}, key);
  }
  return new XMLSerializer().serializeToString(doc);
}
export function Sparkline({ model, values }: { model: Spark; values: any }) {
  const { ref, kind, color } = model,
    r = rectangle(ref),
    nums = [];
  each(r, (_, x, y) => {
    const v = values[y]?.[x];
    nums.push(
      typeof v === "number" && Number.isFinite(v)
        ? kind === "stacked"
          ? Math.sign(v)
          : v
        : null,
    );
  });
  const real = nums.filter((v) => v !== null),
    lo = Math.min(0, ...real),
    hi = Math.max(0, ...real),
    step = 100 / nums.length;
  const y = (v) => (hi === lo ? 11 : 1 + (20 * (hi - v)) / (hi - lo));
  return (
    <svg
      className="miniTrend"
      role="img"
      aria-label={names[kinds.indexOf(kind)] + " sparkline " + ref}
      viewBox="0 0 100 22"
      preserveAspectRatio="none"
    >
      {lo < 0 && (
        <path d={"M0 " + y(0) + "h100"} stroke="#a9b4b8" strokeWidth=".5" />
      )}
      {kind === "line" ? (
        <>
          <path
            fill="none"
            stroke={color}
            strokeWidth="1.7"
            vectorEffect="non-scaling-stroke"
            d={nums
              .map((v, i) =>
                v == null
                  ? ""
                  : (nums[i - 1] == null ? "M" : "L") +
                    (1 + (i * 98) / (nums.length - 1)) +
                    " " +
                    y(v),
              )
              .join(" ")}
          />
          {nums.map((v, i) =>
            v != null && nums[i - 1] == null && nums[i + 1] == null ? (
              <circle
                key={i}
                cx={1 + (i * 98) / (nums.length - 1)}
                cy={y(v)}
                r={1}
                fill={color}
              />
            ) : null,
          )}
        </>
      ) : (
        nums.map((v, i) =>
          v ? (
            <rect
              key={i}
              x={(i + 0.1) * step}
              width={step * 0.8}
              y={Math.min(y(v), y(0))}
              height={Math.abs(y(v) - y(0))}
              fill={v < 0 ? "#c43842" : color}
            />
          ) : null,
        )
      )}
    </svg>
  );
}
export function SparkTools({ p, action }) {
  const { s, selected: r, change, values, cell, notice } = p;
  const [form, set] = useState(null),
    [error, fail] = useState("");
  const open = (kind) => {
    const old = s.sparklines?.[cell];
    const dest =
      r.y === r.bottom ? keyAt(r.right + 1, r.y) : keyAt(r.x, r.bottom + 1);
    set({
      kind,
      color: old?.color || "#087e61",
      ref: old?.ref || (r.size === 1 ? "" : r.ref),
      key: old || r.size === 1 ? cell : dest,
    });
    fail("");
  };
  function save() {
    const { key, ...m } = form;
    if (!validSpark(key, m))
      return fail(
        "Choose one row or column of 2–2,000 cells and a separate destination cell.",
      );
    const a = rectangle(key);
    try {
      editing(s, a);
    } catch (e) {
      return fail(e.message);
    }
    if (
      (s.cells[key] ?? "") !== "" ||
      (values[a.y]?.[a.x] != null && values[a.y][a.x] !== "")
    )
      return fail("Use a blank destination cell.");
    if (!s.sparklines?.[key] && Object.keys(s.sparklines || {}).length >= 5000)
      return fail("This sheet already has 5,000 sparklines.");
    change({ sparklines: { ...s.sparklines, [key]: m } });
    set(null);
  }
  function clear() {
    const sparklines = { ...s.sparklines };
    editing(s, r);
    each(r, (k) => delete sparklines[k]);
    change({ sparklines });
  }
  return (
    <>
      {[ChartLine, ChartColumn, ChartNoAxesColumn].map((I, i) =>
        action(I, names[i] + " sparkline", () => open(kinds[i])),
      )}
      {action(Trash2, "Clear sparklines", clear, true)}
      {form &&
        createPortal(
          <div className="shade">
            <form
              className="dialog sparkForm"
              role="dialog"
              aria-label="Sparkline settings"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") set(null);
              }}
            >
              <h2>{names[kinds.indexOf(form.kind)]} sparkline</h2>
              {["ref", "key", "color"].map((k, i) => (
                <label key={k}>
                  {["Data range", "Destination cell", "Series color"][i]}
                  <input
                    autoFocus={!i}
                    type={i === 2 ? "color" : "text"}
                    value={form[k]}
                    onChange={(e) =>
                      set({
                        ...form,
                        [k]:
                          i === 2
                            ? e.target.value
                            : e.target.value.trim().toUpperCase(),
                      })
                    }
                  />
                </label>
              ))}
              {error && <small role="alert">{error}</small>}
              <div className="row">
                <button type="button" onClick={() => set(null)}>
                  Cancel
                </button>
                <button className="primary" type="submit">
                  Apply sparkline
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
