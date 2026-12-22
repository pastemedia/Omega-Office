import {
  operations,
  periods,
  orders,
  pivotDefinition,
  pivotValues,
  type PivotValue,
} from "./pivotConfig";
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
function aggregate(op: string, vs: number[]) {
  if (op === "Count") return vs.length;
  if (op === "Distinct numbers") return new Set(vs).size;
  if (!vs.length) return null;
  if (op === "Median") {
    const sorted = [...vs].sort((a, b) => a - b);
    return (
      (sorted[Math.floor((vs.length - 1) / 2)] +
        sorted[Math.floor(vs.length / 2)]) /
      2
    );
  }
  if (op === "Product") return vs.reduce((a, b) => a * b, 1);
  if (op === "Max") return vs.reduce((a, b) => Math.max(a, b));
  if (op === "Min") return vs.reduce((a, b) => Math.min(a, b));
  const sum = vs.reduce((a, b) => a + b, 0);
  return op === "Average" ? sum / vs.length : sum;
}
export function summary(data, config, name, calculated = calculate(data)) {
  const { source, row, column, op, end } = config;
  const measures = pivotValues(config),
    multi = measures.length > 1;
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
    for (const [index, measure] of measures.entries()) {
      const field = multi ? String(index) : col;
      columns.add(field);
      if (columns.size > 16383 || columns.size * groups.size > 250000)
        throw Error("Reduce pivot size with fewer groups");
      const v = record[measure.value];
      if (
        v == null ||
        v === "" ||
        (measure.op !== "Count" && !Number.isFinite(+v))
      )
        continue;
      if (!g.has(field)) g.set(field, []);
      g.get(field)!.push(measure.op === "Count" ? 1 : +v);
    }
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
  if (multi) out.widths = [20];
  [...columns].forEach((c, i) => {
    const m = measures[i];
    const caption = multi
      ? m.op +
        " of " +
        (data[input].cells[addr(m.value, config.bounds?.top ?? 0)] ||
          letter(m.value))
      : c;
    set(i + 1, 0, caption);
    if (multi) out.widths.push(Math.max(18, Math.min(42, caption.length + 4)));
  });
  const ordered = [...groups];
  const total = (g) =>
    [...g.values()].flat().reduce((a, b) => a + (op === "Count" ? 1 : b), 0);
  if (config.sort === "Label") ordered.sort((a, b) => a[0].localeCompare(b[0]));
  if (config.sort === "Largest") {
    const scores = new Map(
      ordered.map(([k, g]) => [
        k,
        multi ? (aggregate(op, g.get("0") ?? []) ?? -Infinity) : total(g),
      ]),
    );
    ordered.sort(([a], [b]) => scores.get(b) - scores.get(a));
  }
  if (columns.size * groups.size > 250000)
    throw Error("Reduce pivot size with fewer groups");
  const columnTotals = new Map<string, number>();
  if (multi || op === "% of column total")
    for (const [, g] of ordered)
      for (const [col, vs] of g)
        columnTotals.set(
          col,
          (columnTotals.get(col) || 0) + vs.reduce((a, b) => a + b, 0),
        );
  const grand =
    !multi && op === "% of grand total"
      ? ordered.reduce((v, [, g]) => v + total(g), 0)
      : 0;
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
      const vs = g.get(c) ?? [];
      const operation = multi ? measures[i].op : op;
      if (operation.startsWith("%")) {
        const sum = vs.reduce((a, b) => a + b, 0);
        // Each measure has its own denominator. Never add unlike units.
        const base =
          operation === "% of row total"
            ? multi
              ? sum
              : rowTotal
            : !multi && operation === "% of grand total"
              ? grand
              : columnTotals.get(c);
        (out.formats ??= {})[addr(i + 1, y + 1)] = "0.00%";
        set(i + 1, y + 1, base ? sum / base : null);
      } else set(i + 1, y + 1, aggregate(operation, vs));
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
    additional: [] as PivotValue[],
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
  const fieldOptions =
    active &&
    inputSheet &&
    sheetColumns(inputSheet)
      .filter(
        (i) =>
          !form.bounds || (i >= form.bounds.left && i <= form.bounds.right),
      )
      .map((i) => (
        <option key={i} value={i}>
          {letter(i)} · {inputSheet.cells[addr(i, header)]}
        </option>
      ));
  function editValue(i: number, patch: Partial<PivotValue>) {
    set({
      ...form,
      additional: form.additional.map((m, j) =>
        i === j ? { ...m, ...patch } : m,
      ),
    });
  }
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
                  disabled={k === "column" && !!form.additional.length}
                  value={form[k]}
                  onChange={(e) => set({ ...form, [k]: +e.target.value })}
                >
                  {(k === "column" || k === "secondary") && (
                    <option value="-1">None</option>
                  )}
                  {fieldOptions}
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
            {form.additional.length > 0 && (
              <small>
                Values appear side by side. Largest sorts by the first value.
              </small>
            )}
            {form.additional.map((entry, i) => (
              <div key={i} className="pivotMeasure">
                <div>
                  <strong>Value {i + 2}</strong>
                  <button
                    aria-label={"Remove value " + (i + 2)}
                    onClick={() =>
                      set({
                        ...form,
                        additional: form.additional.filter((_, j) => i !== j),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
                <select
                  aria-label={"Field " + (i + 2)}
                  value={entry.value}
                  onChange={(e) => editValue(i, { value: +e.target.value })}
                >
                  {fieldOptions}
                </select>
                <select
                  aria-label={"Operation " + (i + 2)}
                  value={entry.op}
                  onChange={(e) => editValue(i, { op: e.target.value })}
                >
                  {operations.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </div>
            ))}
            {form.column >= 0 && (
              <small>Set Column to None to add more values.</small>
            )}
            {form.additional.length < 7 && form.column < 0 && (
              <button
                className="chosen"
                onClick={() => {
                  const used = [form, ...form.additional];
                  const op = operations.find(
                    (o) =>
                      !used.some((m) => m.value === form.value && m.op === o),
                  );
                  set({
                    ...form,
                    additional: [...form.additional, { value: form.value, op }],
                  });
                }}
              >
                Add value
              </button>
            )}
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
                title={
                  form.additional.length
                    ? "Largest sorts by the first value"
                    : undefined
                }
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
