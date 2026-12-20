import React, { useState } from "react";
import { rectangle } from "./ranges";
import { letter, sheetColumns } from "./coordinates";
import { sheet } from "./model";
import { calculate } from "./files";
const operations = [
  "Trim spaces",
  "Uppercase",
  "Lowercase",
  "Convert to number",
  "Fill down",
  "Keep containing",
  "Exclude matching",
  "Split at",
  "Sort ascending",
  "Sort descending",
  "Remove duplicates",
  "Remove blank rows",
  "Drop column",
  "Rename column",
];
const takes = [
  "Keep containing",
  "Exclude matching",
  "Split at",
  "Rename column",
];
function transform(data, q) {
  const r = rectangle(q.ref),
    i = data.findIndex((a) => a.name === q.source);
  if (i < 0 || !r || r.size > 30000 || r.bottom === r.y || r.right - r.x > 99)
    throw Error(
      "Select headings plus data, up to 30,000 cells and 100 columns.",
    );
  const raw = calculate(data)[i];
  const read = (y) =>
    Array.from(
      { length: r.right - r.x + 1 },
      (_, x) => raw[y]?.[r.x + x] ?? "",
    );
  const head = read(r.y).map((x, i) => String(x || "Column " + (i + 1)));
  let rows = Array.from({ length: r.bottom - r.y }, (_, j) =>
    read(j + r.y + 1),
  );
  for (const { op, col, arg } of q.steps) {
    if (!Number.isInteger(col) || col < 0 || col >= head.length)
      throw Error("Check column for " + op);
    const str = (row) => String(row[col] ?? "");
    if (takes.includes(op) && !arg) throw Error("Enter a value for " + op);
    if (op === "Drop column") {
      if (head.length <= 1) throw Error("Keep at least one column");
      head.splice(col, 1);
      rows.forEach((r) => r.splice(col, 1));
    } else if (op === "Rename column") head[col] = arg;
    else if (op === "Remove blank rows")
      rows = rows.filter((r) => r.some((v) => String(v).trim()));
    else if (op === "Remove duplicates") {
      const seen = new Set();
      rows = rows.filter((row) => {
        const k = JSON.stringify(row);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    } else if (op === "Keep containing")
      rows = rows.filter((row) =>
        str(row).toLowerCase().includes(arg.toLowerCase()),
      );
    else if (op === "Exclude matching")
      rows = rows.filter((row) => str(row) !== arg);
    else if (op.startsWith("Sort"))
      rows.sort(
        (a, b) =>
          (op.endsWith("descending") ? -1 : 1) *
          str(a).localeCompare(str(b), undefined, { numeric: true }),
      );
    else if (op === "Split at") {
      if (head.length >= 100 || (rows.length + 1) * (head.length + 1) > 30000)
        throw Error("Split exceeds preview limits");
      head.splice(col + 1, 0, head[col] + " 2");
      rows.forEach((row) => {
        const s = str(row),
          n = s.indexOf(arg);
        row.splice(
          col,
          1,
          n < 0 ? s : s.slice(0, n),
          n < 0 ? "" : s.slice(n + arg.length),
        );
      });
    } else {
      let last: any = "";
      for (const row of rows) {
        const v = str(row);
        if (op === "Trim spaces" && typeof row[col] === "string")
          row[col] = v.trim().replace(/\s+/g, " ");
        if (op === "Uppercase") row[col] = v.toUpperCase();
        if (op === "Lowercase") row[col] = v.toLowerCase();
        if (op === "Convert to number" && v.trim()) {
          const n = Number(v.trim().replace(/^[₹$]/, "").replaceAll(",", ""));
          if (!Number.isFinite(n))
            throw Error("Cannot convert " + v.slice(0, 35));
          row[col] = n;
        }
        if (op === "Fill down") {
          if (!v.trim()) row[col] = last;
          else last = row[col];
        }
      }
    }
  }
  return { head, rows };
}
export function Query({ s, data, idx, index, update, refText, notice, close }) {
  const [q, set] = useState(
      s.query || { source: s.name, ref: refText, steps: [] },
    ),
    [col, select] = useState(0),
    [op, choose] = useState(operations[0]),
    [arg, type] = useState("");
  const result = React.useMemo(() => {
    try {
      return transform(data, q);
    } catch (e) {
      return { error: e.message, head: [], rows: [] };
    }
  }, [q, data]);
  const { head, rows } = result;
  function commit() {
    if (
      s.query &&
      !confirm(
        "Replace this query output with the preview? Manual changes to the output will be lost.",
      )
    )
      return;
    let i = 1;
    while (data.some((a) => a.name.toLowerCase() === "query " + i)) i++;
    const out: any = {
      ...sheet(s.query ? s.name : "Query " + i),
      query: q,
      formats: {},
    };
    [head, ...rows].forEach((row, y) =>
      row.forEach((v, x) => {
        const k = letter(x) + (y + 1);
        if (v !== "") out.cells[k] = v;
        if (typeof v === "string") out.formats[k] = "@";
        if (!y)
          out.styles[k] = {
            background: "#145b53",
            fontWeight: "bold",
            color: "#ffffff",
          };
      }),
    );
    update(
      s.query ? data.map((a, j) => (idx === j ? out : a)) : [...data, out],
    );
    if (!s.query) index(data.length);
    close();
  }
  function steps(list) {
    set({ ...q, steps: list });
    select(0);
  }
  return (
    <div className="shade">
      <section className="dialog queryBox">
        <h2>Transform data</h2>
        <div className="line10">
          <b>{q.source}</b>
          <input
            aria-label="Source range"
            value={q.ref}
            onChange={(e) => set({ ...q, ref: e.target.value.toUpperCase() })}
          />
          <small>First row contains headings</small>
        </div>
        <div className="line10">
          <select
            aria-label="Transform column"
            value={col}
            onChange={(e) => select(+e.target.value)}
          >
            {head.map((t, i) => (
              <option key={i} value={i}>
                {i + 1} · {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Operation"
            value={op}
            onChange={(e) => choose(e.target.value)}
          >
            {operations.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          {takes.includes(op) && (
            <input
              placeholder="Value or separator"
              value={arg}
              onChange={(e) => type(e.target.value)}
            />
          )}
          <button
            className="chosen"
            disabled={
              !head.length ||
              q.steps.length >= 30 ||
              (takes.includes(op) && !arg)
            }
            onClick={() => steps([...q.steps, { op, col, arg }])}
          >
            Add step
          </button>
        </div>
        {q.steps.map((step, i) => (
          <div className="line10" key={i}>
            <b>
              {i + 1}. {step.op}
            </b>{" "}
            · Column {step.col + 1} {takes.includes(step.op) && step.arg}
            <div className="grow" />
            <button
              disabled={!i}
              onClick={() => {
                const a = [...q.steps];
                a.splice(i - 1, 0, ...a.splice(i, 1));
                steps(a);
              }}
            >
              Move up
            </button>
            <button onClick={() => steps(q.steps.filter((_, j) => i !== j))}>
              Remove
            </button>
          </div>
        ))}
        {"error" in result ? (
          <p role="alert">{result.error}</p>
        ) : (
          <>
            <small>
              {rows.length} rows · preview of first 8 · calculated values only
            </small>
            <div className="scroll10">
              <table>
                <tbody>
                  {[head, ...rows.slice(0, 8)].map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{String(v)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="line10">
          <button onClick={close}>Cancel</button>
          <div className="grow" />
          <button className="primary" disabled={!head.length} onClick={commit}>
            {s.query ? "Refresh output" : "Load to new sheet"}
          </button>
        </div>
      </section>
    </div>
  );
}
export function Slicers({ data, s, apply, close }) {
  const src = data.find((a) => a.name === s.pivot.source),
    [filters, set] = useState(s.pivot.filters || {}),
    [field, choose] = useState(s.pivot.row);
  const source = React.useMemo(
    () => calculate(data)[data.indexOf(src)] || [],
    [data, src],
  );
  const values = [
    ...new Set(
      Object.keys(source)
        .filter((y) => +y > 0 && +y < s.pivot.end)
        .map((y) => String(source[y]?.[field] ?? "")),
    ),
  ].sort();
  const selected = filters[field] || [];
  if (!src)
    return (
      <div className="shade">
        <button onClick={close}>Missing source · Close</button>
      </div>
    );
  return (
    <div className="shade">
      <div className="dialog queryBox">
        <h2>Pivot slicers</h2>
        <label>
          Field{" "}
          <select
            aria-label="Slicer field"
            value={field}
            onChange={(e) => choose(+e.target.value)}
          >
            {sheetColumns(src)
              .filter((i) => source[0]?.[i] != null)
              .map((i) => (
                <option key={i} value={i}>
                  {letter(i)} · {source[0][i]}{" "}
                  {filters[i]?.length ? "(" + filters[i].length + ")" : ""}
                </option>
              ))}
          </select>
        </label>
        <p>
          Choose any matching values per field. Filters across fields apply
          together. An empty selection includes all values.
        </p>
        <div className="slice10">
          {values.slice(0, 500).map((v) => (
            <button
              key={v}
              aria-pressed={selected.includes(v)}
              className={selected.includes(v) ? "chosen" : ""}
              onClick={() =>
                set({
                  ...filters,
                  [field]: selected.includes(v)
                    ? selected.filter((t) => t !== v)
                    : [...selected, v],
                })
              }
            >
              {v || "(blank)"}
            </button>
          ))}
        </div>
        {values.length > 500 && <small>First 500 values displayed</small>}
        <div className="line10">
          <button onClick={() => set({})}>Clear all</button>
          <div className="grow" />
          <button onClick={close}>Cancel</button>
          <button className="primary" onClick={() => apply(filters)}>
            Apply slicers
          </button>
        </div>
      </div>
    </div>
  );
}
