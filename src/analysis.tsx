import { operations, periods, orders, pivotDefinition } from "./pivotConfig";
import { Slicers } from "./query";

import {
  letter,
  prefix,
  column as colNum,
  rowNum,
  sheetColumns,
  COLUMNS,
} from "./coordinates";
import React, { useState } from "react";
import { sheet } from "./model";
import { addr, calculate } from "./files";

const functions = {
  SUMIF: '=SUMIF(A2:A100,"Design",B2:B100)',
  COUNTIFS: '=COUNTIFS(B2:B100,">0",C2:C100,"<1000")',
  SUMIFS: '=SUMIFS(C2:C100,B2:B100,">0")',
  LOOKUP: '=IFERROR(INDEX(B2:B100,MATCH(A2,A2:A100,0)),"Missing")',
  IF: '=IF(B2>C2,"Under budget","Review")',
  AVERAGEIF: '=AVERAGEIF(B2:B100,">0")',
  SUMPRODUCT: "=SUMPRODUCT(B2:B6,C2:C6)",
  PMT: "=PMT(5%/12,60,-10000)",
};
export function display(v, fmt) {
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "string" && v.startsWith("'=")) return v.slice(1);
  if (typeof v !== "number") return v ?? "";
  if (fmt === "0") return Math.round(v);
  if (fmt === "₹#,##0.00")
    return v.toLocaleString("en-IN", { style: "currency", currency: "INR" });
  if (fmt === "0%") return Math.round(v * 100) + "%";
  if (v >= 1 && v < 2958466 && /[dy]/i.test(fmt || "") && /m/i.test(fmt)) {
    const date = new Date(
      Math.round((v - 25569 + (v < 60 ? 1 : 0)) * 86400000),
    );
    const stamp = date.toISOString();
    return (
      (fmt === "dd/mm/yyyy"
        ? stamp.slice(0, 10).split("-").reverse().join("/")
        : stamp.slice(0, 10)) +
      (/h/i.test(fmt) ? " " + stamp.slice(11, 19) : "")
    );
  }
  if (fmt === "0.00%") return (v * 100).toFixed(2) + "%";
  if (fmt === "#,##0.00")
    return v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  if (fmt === "$#,##0.00")
    return v.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return v;
}
export function summary(data, config, name, calculated = calculate(data)) {
  const { source, row, column, value, op, end } = config;
  const input = data.findIndex((s) => s.name === source);
  if (input < 0) throw Error("Source worksheet missing");
  const raw = calculated[input],
    rows = Object.keys(raw)
      .filter((k) => +k > (config.bounds?.top ?? 0) && +k < end)
      .map((k) => raw[+k]);
  const groups = new Map<string, Map<string, number[]>>(),
    columns = new Set<string>();
  const slicers = Object.entries<string[]>(config.filters || {})
    .filter(([, values]) => values.length)
    .map(([field, values]) => ({ field, allowed: new Set(values) }));
  function category(x: number, v: any) {
    if (
      config.dateFields?.includes(x) &&
      typeof v === "number" &&
      v >= 61 &&
      v < 2958466
    ) {
      const stamp = new Date(Math.round((v - 25569) * 86400000)).toISOString();
      return Number.isInteger(v) ? stamp.slice(0, 10) : stamp;
    }
    return String(v ?? "(blank)");
  }
  for (const record of rows) {
    if (
      slicers.some(
        ({ field, allowed }) => !allowed.has(String(record?.[field] ?? "")),
      )
    )
      continue;
    if (record?.[row] == null || record[row] === "") continue;
    let label = category(row, record[row]);
    if (["Year", "Month", "Quarter"].includes(config.period)) {
      const d =
        typeof record[row] === "number"
          ? new Date((record[row] - 25569) * 86400000)
          : new Date(label);
      if (Number.isFinite(d.getTime()))
        label =
          config.period === "Quarter"
            ? d.getUTCFullYear() + " Q" + (1 + Math.floor(d.getUTCMonth() / 3))
            : d.toISOString().slice(0, config.period === "Year" ? 4 : 7);
    }
    const key =
        label +
        (config.secondary >= 0
          ? " · " + category(config.secondary, record[config.secondary])
          : ""),
      col = column < 0 ? op : category(column, record[column]);
    if (!groups.has(key)) groups.set(key, new Map());
    const g = groups.get(key)!;
    columns.add(col);
    if (columns.size > 16383)
      throw Error("Choose a field with at most 16383 column groups");
    const v = record[value];
    if (v == null || v === "" || (op !== "Count" && !Number.isFinite(+v)))
      continue;
    if (!g.has(col)) g.set(col, []);
    g.get(col)!.push(+v);
  }
  if (!groups.size) throw Error("No data below the header");
  let out: any = { ...sheet(name), pivot: config };
  function set(x, y, v) {
    const key = addr(x, y);
    out.cells[key] = v;
    if (!y || (config.totals && y === groups.size + 1))
      out.styles[key] = {
        fontWeight: "bold",
        background: y ? "#e0f3ee" : "#c7f5e0",
        color: "#133f38",
      };
  }
  set(0, 0, data[input].cells[addr(row, config.bounds?.top ?? 0)] || "Group");
  [...columns].forEach((c, i) => set(i + 1, 0, c));
  const ordered = [...groups];
  const total = (g) =>
    [...g.values()].flat().reduce((a, b) => a + (op === "Count" ? 1 : b), 0);
  if (config.sort === "Label") ordered.sort((a, b) => a[0].localeCompare(b[0]));
  if (config.sort === "Largest")
    ordered.sort((a, b) => total(b[1]) - total(a[1]));
  if (columns.size * groups.size > 250000)
    throw Error("Reduce pivot size with fewer groups");
  const columnTotals = new Map<string, number>();
  if (op === "% of column total")
    for (const [, g] of ordered)
      for (const [col, vs] of g)
        columnTotals.set(
          col,
          (columnTotals.get(col) || 0) + vs.reduce((a, b) => a + b, 0),
        );
  const grand = ordered.reduce((v, [, g]) => v + total(g), 0);
  if (config.totals) {
    const sums = new Map<string, number[]>();
    for (const [, g] of groups)
      for (const [col, vs] of g) {
        if (!sums.has(col)) sums.set(col, []);
        for (const v of vs) sums.get(col).push(v);
      }
    ordered.push(["Grand Total", sums]);
  }
  ordered.forEach(([label, g], y) => {
    set(0, y + 1, label);
    const rowTotal = op === "% of row total" ? total(g) : 0;
    [...columns].forEach((c, i) => {
      const vs = g.get(c) ?? [],
        sum = vs.reduce((a, b) => a + b, 0);
      const median = () => {
        const sorted = [...vs].sort((a, b) => a - b);
        return (
          (sorted[Math.floor((vs.length - 1) / 2)] +
            sorted[Math.floor(vs.length / 2)]) /
          2
        );
      };
      const result =
        op === "Median" && vs.length
          ? median()
          : op === "Distinct numbers"
            ? new Set(vs).size
            : op === "Count"
              ? vs.length
              : !vs.length
                ? null
                : op === "Sum"
                  ? sum
                  : op === "Average"
                    ? sum / vs.length
                    : op === "Min"
                      ? vs.reduce((a, b) => Math.min(a, b))
                      : vs.reduce((a, b) => Math.max(a, b));
      if (op === "Product") {
        set(i + 1, y + 1, vs.length ? vs.reduce((a, b) => a * b, 1) : null);
      } else if (
        ["% of grand total", "% of column total", "% of row total"].includes(op)
      ) {
        const base =
          op === "% of grand total"
            ? grand
            : op === "% of row total"
              ? rowTotal
              : columnTotals.get(c);
        (out.formats ??= {})[addr(i + 1, y + 1)] = "0.00%";
        set(i + 1, y + 1, base ? sum / base : null);
      } else set(i + 1, y + 1, result);
    });
  });
  return out;
}
export function Analysis({
  s,
  cell,
  write,
  change,
  data,
  idx,
  index,
  update,
  notice,
}) {
  const [active, toggle] = useState(false);
  const defaults = {
    row: 0,
    secondary: -1,
    period: "None",
    column: -1,
    value: 1,
    op: "Sum",
    end: 1048576,
    sort: "Source",
    totals: true,
  };
  const [form, set] = useState<
    typeof defaults & { bounds?: { top: number; left: number; right: number } }
  >(defaults);
  const header = form.bounds?.top ?? 0;
  const [slicing, filter] = useState(false);
  const inputSheet = s.pivot ? data.find((a) => a.name === s.pivot.source) : s;
  function copyPivot(view) {
    try {
      const source = data.find((a) => a.name === view.config.source);
      if (
        !source ||
        view.headers.some(([address, name]) => source.cells[address] !== name)
      )
        throw Error(
          "Source headings changed. Check the source sheet and create a new pivot.",
        );
      let i = 1;
      while (data.some((a) => a.name.toLowerCase() === "pivot " + i)) i++;
      const title = "Pivot " + i;
      const config = pivotDefinition(
        view.config,
        title,
        new Set([...data.map((a) => a.name), title]),
      );
      const copy = summary(data, config, title);
      update([...data, copy]);
      index(data.length);
    } catch (e) {
      notice(String(e));
    }
  }
  function build(
    refresh = false,
    filters = s.pivot?.filters,
    settings = s.pivot,
  ) {
    try {
      let i = 1;
      while (data.some((a) => a.name.toLowerCase() === "pivot " + i)) i++;
      let result = summary(
        data,
        refresh ? { ...settings, filters } : { ...form, source: s.name },
        refresh ? s.name : "Pivot " + i,
      );
      update(
        refresh
          ? data.map((a, k) => (k === idx ? result : a))
          : [...data, result],
      );
      filter(false);
      toggle(false);
      if (!refresh) index(data.length);
    } catch (e) {
      notice(String(e));
    }
  }
  return (
    <>
      <select
        aria-label="Insert formula"
        value=""
        onChange={(e) => {
          write(cell, functions[e.target.value]);
          document
            .querySelector<HTMLInputElement>('[aria-label="Formula"]')
            ?.focus();
        }}
      >
        <option value="" disabled>
          Functions
        </option>
        {Object.keys(functions).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {Array.isArray(s.nativeViews) && s.nativeViews.length > 0 && (
        <select
          aria-label="Copy pivot"
          title="Create an editable pivot on a new sheet using current source data"
          value=""
          onChange={(e) => copyPivot(s.nativeViews[Number(e.target.value)])}
        >
          <option disabled value="">
            Copy pivot
          </option>
          {s.nativeViews.map((view, i) => (
            <option key={i} value={i}>
              {view.name} · {view.config.source} · {view.config.op}
            </option>
          ))}
        </select>
      )}
      {s.pivot ? (
        <>
          <button onClick={() => build(true)}>Refresh pivot</button>
          <button
            onClick={() => {
              if (!inputSheet) return notice("Source worksheet missing");
              set({ ...defaults, ...s.pivot });
              toggle(true);
            }}
          >
            Edit pivot
          </button>
          <button onClick={() => filter(true)}>Slicers</button>
          {slicing && (
            <Slicers
              data={data}
              s={s}
              apply={(f) => build(true, f)}
              close={() => filter(false)}
            />
          )}
        </>
      ) : (
        <button
          className="chosen"
          onClick={() => {
            set({
              ...defaults,
              end: Object.keys(s.cells).reduce(
                (m, k) => Math.max(m, rowNum(k)),
                2,
              ),
            });
            toggle(true);
          }}
        >
          Pivot table
        </button>
      )}
      {active && inputSheet && (
        <div className="shade">
          <div className="dialog pivot">
            <h2>Pivot table</h2>
            <small>
              {inputSheet.name} · Row {header + 1} contains headings
            </small>
            <label>
              Last row
              <input
                type="number"
                min={header + 2}
                max="1048576"
                value={form.end}
                onChange={(e) =>
                  set({
                    ...form,
                    end: Math.max(
                      header + 2,
                      Math.min(1048576, Math.floor(+e.target.value)),
                    ),
                  })
                }
              />
            </label>
            {["row", "column", "value", "secondary"].map((k) => (
              <label key={k}>
                {k}
                <select
                  value={form[k]}
                  onChange={(e) => set({ ...form, [k]: +e.target.value })}
                >
                  {(k === "column" || k === "secondary") && (
                    <option value="-1">None</option>
                  )}
                  {sheetColumns(inputSheet)
                    .filter(
                      (i) =>
                        !form.bounds ||
                        (i >= form.bounds.left && i <= form.bounds.right),
                    )
                    .map((i) => (
                      <option key={i} value={i}>
                        {letter(i)} · {inputSheet.cells[addr(i, header)]}
                      </option>
                    ))}
                </select>
              </label>
            ))}
            <label>
              Calculate
              <select
                value={form.op}
                onChange={(e) => set({ ...form, op: e.target.value })}
              >
                {operations.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Group dates
              <select
                value={form.period}
                onChange={(e) => set({ ...form, period: e.target.value })}
              >
                {periods.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label>
              Order
              <select
                value={form.sort}
                onChange={(e) => set({ ...form, sort: e.target.value })}
              >
                {orders.map((order) => (
                  <option key={order}>{order}</option>
                ))}
              </select>
            </label>
            <label>
              Grand totals
              <input
                type="checkbox"
                checked={form.totals}
                onChange={(e) => set({ ...form, totals: e.target.checked })}
              />
            </label>
            <div className="row">
              <button onClick={() => toggle(false)}>Cancel</button>
              <button
                className="primary"
                onClick={() =>
                  s.pivot ? build(true, s.pivot.filters, form) : build()
                }
              >
                {s.pivot ? "Update pivot" : "Create pivot"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
