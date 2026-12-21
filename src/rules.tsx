import {
  letter,
  prefix,
  column as colNum,
  rowNum,
  sheetColumns,
  COLUMNS,
} from "./coordinates";
import React, { useState } from "react";
import { Chart } from "./charts";
export const MAX = 1048576;
export function accepts(rule, v) {
  if (!rule || !rule.check || v == null || v === "") return true;
  if (rule.check === "List")
    return rule.list
      .split(",")
      .map((k) => k.trim())
      .includes(String(v));
  if (rule.check === "Number")
    return Number.isFinite(+v) && +v >= rule.min && +v <= rule.max;
  return true;
}
export function paint(rule, v) {
  if (!rule?.when || v == null || v === "") return {};
  const yes =
    rule.when === "Above"
      ? +v > rule.target
      : rule.when === "Below"
        ? +v < rule.target
        : rule.when === "Equal"
          ? String(v) === String(rule.target)
          : !accepts(rule, v);
  return yes ? { background: rule.fill, color: "#162638" } : {};
}
export function Inspector({
  s,
  cell,
  change,
  values,
  shown,
  close,
  mode,
  notice,
}) {
  const col = prefix(cell),
    x = colNum(col);
  const [rule, set] = useState({
    check: "",
    min: 0,
    max: 100,
    list: "Yes, No",
    when: "",
    target: 0,
    fill: "#ffe199",
    ...s.rules?.[col],
  });
  const [metric, choose] = useState(x || 1),
    [category, group] = useState(0),
    [exact, slice] = useState(""),
    [order, sort] = useState("Highest"),
    [match, filter] = useState(""),
    [kind, chart] = useState("Bar");
  const field = (k, opts) => (
    <select
      value={rule[k]}
      onChange={(e) => set({ ...rule, [k]: e.target.value })}
    >
      {opts.map((v) => (
        <option key={v} value={v}>
          {v || "None"}
        </option>
      ))}
    </select>
  );
  const entry = (k, type = "number") => (
    <input
      type={type}
      value={rule[k]}
      onChange={(e) =>
        set({
          ...rule,
          [k]: type === "number" ? +e.target.value : e.target.value,
        })
      }
    />
  );
  const columns = (current, fn) => (
    <select value={current} onChange={(e) => fn(+e.target.value)}>
      {sheetColumns(s).map((i) => (
        <option value={i} key={i}>
          {letter(i)} · {values[0]?.[i]}
        </option>
      ))}
    </select>
  );
  const [skipTotals, exclude] = useState(true);
  const groups = new Map<string, number>();
  let count = 0,
    sum = 0;
  const labels = new Set<string>();
  let min = Infinity,
    max = -Infinity;
  if (mode === "Dashboard")
    for (const i of shown) {
      if (i === 0) continue;
      const label = String(values[i]?.[category] ?? "");
      if (
        skipTotals &&
        /^(?:grand\s*|sub\s*)?totals?\s*:?$/i.test(label.trim())
      )
        continue;
      labels.add(label);
      if (exact && label !== exact) continue;
      if (!label.toLowerCase().includes(match.toLowerCase())) continue;
      const value = values[i]?.[metric];
      if (value === "" || value == null || !Number.isFinite(+value)) continue;
      groups.set(label, (groups.get(label) ?? 0) + Number(value));
      min = Math.min(min, +value);
      max = Math.max(max, +value);
      count++;
      sum += Number(value);
    }
  return (
    <div className="shade">
      <div className="dialog pivot sheetpanel">
        <h2>{mode}</h2>
        {mode === "Rules" ? (
          <>
            <small>Column {col} · applies below the heading in row 1</small>
            <label>Validation {field("check", ["", "Number", "List"])}</label>
            {rule.check === "List" && (
              <label>Allowed values {entry("list", "text")}</label>
            )}
            {rule.check === "Number" && (
              <>
                <label>Minimum {entry("min")}</label>
                <label>Maximum {entry("max")}</label>
              </>
            )}
            <label>
              Highlight{" "}
              {field("when", ["", "Above", "Below", "Equal", "Invalid"])}
            </label>
            {rule.when && rule.when !== "Invalid" && (
              <label>Threshold {entry("target", "text")}</label>
            )}
            <label>Fill {entry("fill", "color")}</label>
            <div className="row">
              <button onClick={close}>Cancel</button>
              <button
                className="primary"
                onClick={() => {
                  if (
                    (rule.check === "Number" && rule.min > rule.max) ||
                    (rule.check === "List" && !rule.list.trim())
                  ) {
                    notice("Check the allowed values");
                    return;
                  }
                  change({ rules: { ...s.rules, [col]: rule } });
                  close();
                }}
              >
                Apply rules
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="row">
              <label>Group by {columns(category, group)}</label>
              <label>Measure {columns(metric, choose)}</label>
            </div>
            <div className="row">
              <input
                className="grow"
                placeholder="Filter groups"
                value={match}
                onChange={(e) => filter(e.target.value)}
              />
              <select value={kind} onChange={(e) => chart(e.target.value)}>
                <option>Bar</option>
                <option>Line</option>
                <option>Pie</option>
              </select>
            </div>
            <label style={{ textTransform: "none" }}>
              Exclude Total, Subtotal and Grand Total
              <input
                type="checkbox"
                checked={skipTotals}
                onChange={(e) => exclude(e.target.checked)}
              />
            </label>
            <div className="row">
              <select
                aria-label="Category"
                value={exact}
                onChange={(e) => slice(e.target.value)}
              >
                <option value="">All categories</option>
                {[...labels]
                  .filter(Boolean)
                  .slice(0, 1000)
                  .map((t) => (
                    <option key={t}>{t}</option>
                  ))}
              </select>
              <select value={order} onChange={(e) => sort(e.target.value)}>
                <option>Highest</option>
                <option>Lowest</option>
                <option>Alphabetical</option>
              </select>
            </div>
            <small>
              Minimum {count ? min.toLocaleString() : "—"} · Maximum{" "}
              {count ? max.toLocaleString() : "—"}
            </small>
            <div className="metrics">
              {[
                ["Total", sum],
                ["Average", count ? sum / count : 0],
                ["Records", count],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <h2>{v.toLocaleString()}</h2>
                </div>
              ))}
            </div>
            <small>Up to 10 groups · numeric values below row 1</small>
            <Chart
              rows={[...groups]
                .sort((a, b) =>
                  order === "Highest"
                    ? b[1] - a[1]
                    : order === "Lowest"
                      ? a[1] - b[1]
                      : a[0].localeCompare(b[0]),
                )
                .slice(0, 10)}
              kind={kind}
            />
            <button onClick={close}>Done</button>
          </>
        )}
      </div>
    </div>
  );
}
export function InputCell({
  value,
  onWrite,
  deferWrite = false,
  rule,
  notice,
  wrapped,
  ...props
}: any) {
  const Field = wrapped ? "textarea" : "input";
  const [draft, set] = useState<string | null>(null);
  const invalid = draft !== null && !accepts(rule, draft);
  return (
    <Field
      {...props}
      aria-invalid={invalid}
      value={draft ?? value}
      onChange={(e) => {
        const v = e.target.value;
        if (deferWrite || rule?.check) {
          set(v);
        } else onWrite(v);
      }}
      onBlur={() => {
        if (invalid)
          notice(
            rule.check === "List"
              ? "Allowed values: " + rule.list
              : "Enter a number between " + rule.min + " and " + rule.max,
          );
        else if (draft !== null) onWrite(draft);
        set(null);
      }}
    />
  );
}
