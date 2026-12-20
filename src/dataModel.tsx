import React, { useState } from "react";
import { expression } from "./expressions";
import { rectangle } from "./ranges";
import { letter } from "./coordinates";
import { sheet } from "./model";
import { calculate } from "./files";

const norm = (v) => (typeof v === "string" ? v.trim().toLowerCase() : v);
function table(data, values, name, ref) {
  const idx = data.findIndex((s) => s.name === name),
    r = rectangle(ref);
  if (
    idx < 0 ||
    data[idx].modelReport ||
    !r ||
    r.size > 50000 ||
    r.y === r.bottom ||
    r.right - r.x > 99
  )
    throw Error(
      "Choose a source with headers and up to 50,000 cells in 100 columns.",
    );
  const read = (y) =>
    Array.from(
      { length: r.right - r.x + 1 },
      (_, i) => values[idx][y]?.[r.x + i] ?? null,
    );
  const fields = read(r.y).map((v) => String(v ?? "").trim());
  if (
    fields.some((k) => !k || /[\[\]]/.test(k)) ||
    new Set(fields.map(norm)).size !== fields.length
  )
    throw Error("Use unique nonblank headings without brackets");
  const rows = Array.from({ length: r.bottom - r.y }, (_, i) =>
    read(r.y + i + 1),
  ).filter((row) => row.some((x) => x != null && x !== ""));
  return { fields, rows };
}
export function report(data, values, cfg) {
  const fact = table(data, values, cfg.source, cfg.ref);
  const linked = !!cfg.related;
  const dimension = linked
    ? table(data, values, cfg.related, cfg.relatedRef)
    : fact;
  const lookup = new Map();
  if (linked) {
    if (
      cfg.related === cfg.source ||
      !dimension.fields[cfg.one] ||
      !fact.fields[cfg.many]
    )
      throw Error("Check relationship keys");
    for (const row of dimension.rows) {
      const k = norm(row[cfg.one]);
      if (k == null || k === "" || lookup.has(k))
        throw Error("The lookup key must be unique and nonblank.");
      lookup.set(k, row);
    }
  }
  const groups = new Map();
  if (!dimension.fields[cfg.group]) throw Error("Check grouping column");
  for (const row of fact.rows) {
    const related = linked ? lookup.get(norm(row[cfg.many])) : row;
    const title = related?.[cfg.group] ?? "(blank)";
    const key = norm(title);
    if (!groups.has(key)) groups.set(key, { title, rows: [] });
    groups.get(key).rows.push(row);
  }
  if (groups.size > 2000)
    throw Error("Choose a field with at most 2,000 groups");
  const measures = cfg.measures
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((s) => {
      const i = s.indexOf("=");
      if (i < 1 || !s.slice(0, i).trim())
        throw Error("Write one Name = expression per line");
      return [s.slice(0, i).trim(), s.slice(i + 1)];
    });
  if (
    !measures.length ||
    measures.length > 12 ||
    new Set(measures.map((m) => norm(m[0]))).size !== measures.length
  )
    throw Error("Enter 1–12 measures with unique names.");
  let budget = 3000000;
  function compute(rows) {
    const prior = new Map();
    return measures.map(([label, formula]) => {
      const v = expression(formula, (token, args) => {
        const name = token.toUpperCase();
        if (args === null) {
          const m = token.match(/^(.*?)\[([^\]]+)\]$/);
          const qualifier = (m ? m[1] : token)
            .replace(/^'|'$/g, "")
            .replaceAll("''", "'");
          if (qualifier && norm(qualifier) !== norm(cfg.source))
            throw Error("Use columns from " + cfg.source);
          if (!m) return { rows: true };
          if (!qualifier && prior.has(norm(m[2]))) return prior.get(norm(m[2]));
          const col = fact.fields.map(norm).indexOf(norm(m[2]));
          if (col < 0) throw Error("Unknown column or measure " + token);
          return { col };
        }
        if (name === "DIVIDE" && [2, 3].includes(args.length))
          return args[1] === 0 ? (args[2] ?? null) : args[0] / args[1];
        if (name === "COUNTROWS" && args.length === 1 && args[0]?.rows)
          return rows.length;
        if (args.length !== 1 || !Number.isInteger(args[0]?.col))
          throw Error("Check DAX function " + token);
        budget -= rows.length;
        if (budget < 0)
          throw Error("Reduce the number of measures or source rows");
        const values = rows.map((r) => r[args[0].col]);
        if (name === "DISTINCTCOUNT") return new Set(values.map(norm)).size;
        if (name === "COUNTA") return values.filter((v) => v != null).length;
        if (name === "COUNTBLANK")
          return values.filter((v) => v == null || v === "").length;
        const nums = values.filter(Number.isFinite);
        if (name === "COUNT") return nums.length;
        if (!["SUM", "MIN", "MAX", "AVERAGE"].includes(name))
          throw Error("Unsupported function " + token);
        if (!nums.length) return null;
        if (name === "MIN") return Math.min(...nums);
        if (name === "MAX") return Math.max(...nums);
        return (
          nums.reduce((a, b) => a + b, 0) /
          (name === "AVERAGE" ? nums.length : 1)
        );
      });
      if (v !== null && !Number.isFinite(v))
        throw Error("Measure must yield a number");
      prior.set(norm(label), v);
      return v;
    });
  }
  return [
    [dimension.fields[cfg.group], ...measures.map((m) => m[0])],
    ...[...groups.values()].map((g) => [g.title, ...compute(g.rows)]),
    ["Grand total", ...compute(fact.rows)],
  ];
}
export function Model({ s, data, idx, index, refText, update, close, notice }) {
  const [cfg, set] = useState(
    s.modelReport || {
      source: s.name,
      ref: refText,
      related: "",
      relatedRef: "A1:B10",
      one: 0,
      many: 0,
      group: 0,
      measures:
        "Total = SUM([Budget])\nSpent total = SUM([Spent])\nUtilization = DIVIDE([Spent total], [Total], 0)",
    },
  );
  const patch = (o) => set({ ...cfg, ...o });
  const values = React.useMemo(() => calculate(data), [data]);
  function fields(sheet, r) {
    try {
      return table(data, values, sheet, r).fields;
    } catch {
      return [];
    }
  }
  const left = fields(cfg.source, cfg.ref),
    right = cfg.related ? fields(cfg.related, cfg.relatedRef) : left;
  function pick(label, k, list) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={cfg[k]}
          onChange={(e) => patch({ [k]: +e.target.value })}
        >
          {list.map((f, i) => (
            <option key={i} value={i}>
              {f}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const preview = React.useMemo(() => {
    try {
      return { rows: report(data, values, cfg) };
    } catch (e) {
      return { error: e.message };
    }
  }, [data, values, cfg]);
  function commit() {
    if (!preview.rows) return;
    if (
      s.modelReport &&
      !confirm("Replace the current report with the refreshed results?")
    )
      return;
    let i = 1;
    while (data.some((x) => norm(x.name) === "model " + i)) i++;
    const out = {
      ...sheet(s.modelReport ? s.name : "Model " + i),
      formats: {},
      modelReport: cfg,
    };
    preview.rows.forEach((row, y) =>
      row.forEach((v, x) => {
        const k = letter(x) + (y + 1);
        if (v != null) out.cells[k] = v;
        if (typeof v === "string") out.formats[k] = "@";
        if (!y || y === preview.rows.length - 1)
          out.styles[k] = {
            background: "#10725a",
            color: "#ffffff",
            fontWeight: "bold",
          };
      }),
    );
    update(
      s.modelReport
        ? data.map((a, i) => (i === idx ? out : a))
        : [...data, out],
    );
    index(s.modelReport ? idx : data.length);
    close();
    notice("Report updated");
  }
  return (
    <div className="shade">
      <section
        role="dialog"
        aria-label="Data model"
        className="dialog queryBox"
      >
        <h2>Data model</h2>
        <div className="line10">
          <strong>{cfg.source}</strong>
          <input
            aria-label="Model range"
            value={cfg.ref}
            onChange={(e) => patch({ ref: e.target.value.toUpperCase() })}
          />
          <label>
            Related table
            <select
              aria-label="Related table"
              value={cfg.related}
              onChange={(e) =>
                patch({ related: e.target.value, group: 0, one: 0 })
              }
            >
              <option value="">None</option>
              {data
                .filter((t) => t.name !== cfg.source && !t.modelReport)
                .map((t) => (
                  <option key={t.name}>{t.name}</option>
                ))}
            </select>
          </label>
          {cfg.related && (
            <input
              aria-label="Lookup range"
              value={cfg.relatedRef}
              onChange={(e) =>
                patch({ relatedRef: e.target.value.toUpperCase() })
              }
            />
          )}
        </div>
        <div className="line10">
          {cfg.related && (
            <>
              {pick("Many", "many", left)} → {pick("One", "one", right)}
            </>
          )}
          {pick("Group by", "group", right)}
        </div>
        <small>
          Enter one DAX measure per line. Use SUM, MIN, MAX, COUNT, COUNTA,
          COUNTBLANK, COUNTROWS, AVERAGE, DISTINCTCOUNT or DIVIDE. Reference
          earlier measures in brackets.
        </small>
        <textarea
          style={{
            width: "100%",
            height: 110,
            marginTop: 10,
            fontFamily: "monospace",
          }}
          value={cfg.measures}
          maxLength={6000}
          aria-label="DAX measures"
          onChange={(e) => patch({ measures: e.target.value })}
        />
        {preview.error ? (
          <p role="alert">{preview.error}</p>
        ) : (
          <>
            <small>
              {preview.rows.length - 2} groups · preview of first 8 with overall
              total
            </small>
            <div className="scroll10">
              <table>
                <tbody>
                  {[
                    ...preview.rows.slice(0, -1).slice(0, 9),
                    preview.rows.at(-1),
                  ].map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{v}</td>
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
          <button className="chosen" disabled={!preview.rows} onClick={commit}>
            {s.modelReport ? "Refresh report" : "Create report"}
          </button>
        </div>
      </section>
    </div>
  );
}
