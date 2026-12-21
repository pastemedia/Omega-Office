import React, { useState } from "react";
import { orderedTable } from "./daxOrder";
import { compileExpression } from "./expressions";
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
  const second = cfg.secondary
    ? table(data, values, cfg.secondary, cfg.secondaryRef)
    : null;
  const lookup2 = new Map();
  if (second) {
    if (
      !linked ||
      [cfg.source, cfg.related].includes(cfg.secondary) ||
      !second.fields[cfg.one2] ||
      !fact.fields[cfg.many2]
    )
      throw Error("Check second relationship keys");
    for (const row of second.rows) {
      const key = norm(row[cfg.one2]);
      if (key == null || key === "" || lookup2.has(key))
        throw Error("Second lookup requires unique nonblank keys");
      lookup2.set(key, row);
    }
  }
  const splitValue = (row) =>
    cfg.split >= 100
      ? lookup2.get(norm(row[cfg.many2]))?.[cfg.split - 100]
      : row[cfg.split];
  const allRows = fact.rows;
  if (cfg.filter != null && cfg.filter >= 0) {
    if (!fact.fields[cfg.filter]) throw Error("Check filter field");
    if (cfg.match != null) {
      fact.rows = fact.rows.filter(
        (row) => JSON.stringify(norm(row[cfg.filter])) === cfg.match,
      );
      if (!fact.rows.length)
        throw Error("No matching rows. Choose a different filter.");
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
  const programs = measures.map(([, formula]) => compileExpression(formula));
  const matrix = cfg.split != null && cfg.split !== -1;
  if (
    matrix &&
    !(cfg.split >= 100
      ? second?.fields[cfg.split - 100]
      : fact.fields[cfg.split])
  )
    throw Error("Check the column field");
  const columns = new Map();
  if (matrix)
    for (const row of fact.rows) {
      const val = splitValue(row) ?? "(blank)";
      columns.set(norm(val), val);
    }
  if (
    columns.size > 40 ||
    (columns.size + 1) * (groups.size + 2) * measures.length > 50000
  )
    throw Error(
      "Choose fewer groups or columns (40 column groups and 50,000 results maximum).",
    );
  let budget = 3000000;
  function compute(rows) {
    const prior = new Map();
    return measures.map(([label], index) => {
      function evaluate(row = null, scope = rows, limit = index, depth = 0) {
        if (depth > 32) throw Error("Too many nested measure references");
        function resolve(token, params) {
          if (--budget < 0)
            throw Error("Simplify the report or reduce the range.");
          const fn = token.toUpperCase();
          if (
            params &&
            /^(?:PERCENTILEX?\.(?:INC|EXC)|(?:STDEV|VAR)X?\.[PS])$/.test(fn)
          ) {
            const [base, suffix] = fn.split(".");
            const iterator = base.endsWith("X"),
              pct = base.startsWith("PERCENTILE");
            if (row || params.length !== 1 + Number(iterator) + Number(pct))
              throw Error("Check arguments to " + fn);
            const source = params[0](resolve);
            const entries = iterator ? source?.rows : scope;
            if (
              !Array.isArray(entries) ||
              (!iterator && !Number.isInteger(source?.col))
            )
              throw Error(
                "Expected " + (iterator ? "a table" : "a column") + " in " + fn,
              );
            let count = 0,
              mean = 0,
              m2 = 0;
            const sample: number[] = [];
            for (const entry of entries) {
              if (--budget < 0) throw Error("Report limit reached");
              const raw = iterator
                ? params[1](evaluate(entry, scope, limit, depth + 1))
                : entry[source.col];
              if (raw == null && !(iterator && pct)) continue;
              const v = raw ?? 0;
              if (!Number.isFinite(v))
                throw Error(fn + " expects numeric data");
              if (pct) sample.push(v);
              count++;
              const delta = v - mean;
              mean += delta / count;
              m2 += delta * (v - mean);
            }
            if (!count) return null;
            if (pct) {
              const k = params.at(-1)(resolve);
              const rank =
                suffix === "INC" ? k * (count - 1) : k * (count + 1) - 1;
              if (
                !Number.isFinite(k) ||
                k < 0 ||
                k > 1 ||
                rank < 0 ||
                rank > count - 1
              )
                throw Error("Percentile outside the available range for " + fn);
              sample.sort((a, b) => a - b);
              const lo = Math.floor(rank);
              return (
                sample[lo] +
                (rank - lo) * (sample[Math.ceil(rank)] - sample[lo])
              );
            }
            if (count < 2)
              throw Error(fn + " requires two or more numeric values");
            const variance = m2 / (count - Number(suffix === "S"));
            return base.startsWith("STDEV") ? Math.sqrt(variance) : variance;
          }
          if (params && fn === "RELATED") {
            if (!linked || !row || params.length !== 1)
              throw Error(
                "Use RELATED(Lookup[Column]) inside a row expression",
              );
            const ref = params[0]((name, args) => {
              const m = name.match(/^(.+?)\[([^\]]+)\]$/);
              if (args || !m) throw Error("Expected a related column");
              const tableName = norm(
                m[1].replace(/^'|'$/g, "").replaceAll("''", "'"),
              );
              const other = second && tableName === norm(cfg.secondary);
              if (!other && tableName !== norm(cfg.related))
                throw Error("Unknown related table " + m[1]);
              const col = (other ? second : dimension).fields
                .map(norm)
                .indexOf(norm(m[2]));
              if (col < 0) throw Error("Unknown related column " + name);
              return { col, other };
            });
            if (!Number.isInteger(ref?.col))
              throw Error("Expected a lookup column");
            return (
              (ref.other
                ? lookup2.get(norm(row[cfg.many2]))
                : lookup.get(norm(row[cfg.many])))?.[ref.col] ?? null
            );
          }
          if (params && (fn === "ALL" || fn === "REMOVEFILTERS")) {
            if (row || params.length !== 1 || !params[0](resolve)?.rows)
              throw Error("Use " + fn + "(Source)");
            return { rows: allRows };
          }
          if (params && fn === "SWITCH") {
            if (params.length < 3)
              throw Error("SWITCH needs an expression, value and result");
            const v = norm(params[0](resolve));
            for (let i = 1; i + 1 < params.length; i += 2)
              if (norm(params[i](resolve)) === v) return params[i + 1](resolve);
            return params.length % 2 === 0 ? params.at(-1)(resolve) : null;
          }
          if (params && fn === "SELECTEDVALUE") {
            if (row || params.length < 1 || params.length > 2)
              throw Error("Use SELECTEDVALUE(Column, alternate)");
            const col = params[0](resolve)?.col;
            if (!Number.isInteger(col)) throw Error("Expected a column");
            budget -= scope.length;
            if (budget < 0) throw Error("Report limit reached");
            const first = scope[0]?.[col];
            return scope.length &&
              scope.every((r) => norm(r[col]) === norm(first))
              ? first
              : (params[1]?.(resolve) ?? null);
          }
          if (params && fn === "COALESCE") {
            for (const p of params) {
              const v = p(resolve);
              if (v != null) return v;
            }
            return null;
          }
          if (params && (fn === "TOPN" || fn === "RANKX")) {
            if (row) throw Error("Use " + fn + " at measure level");
            return orderedTable(
              fn,
              params,
              resolve,
              (item) => evaluate(item, scope, limit, depth + 1),
              () => {
                if (--budget < 0) throw Error("Report limit reached");
              },
            );
          }
          if (params && fn === "ISEMPTY") {
            const source = params[0]?.(resolve)?.rows;
            if (params.length !== 1 || !Array.isArray(source))
              throw Error("ISEMPTY expects a table");
            return source.length === 0;
          }
          if (params && fn === "FILTER") {
            const source = params[0]?.(resolve)?.rows;
            if (row || params.length !== 2 || !Array.isArray(source))
              throw Error("Use FILTER(Source, condition)");
            return {
              rows: source.filter((item) => {
                if (--budget < 0) throw Error("Report limit reached");
                const pass = params[1](evaluate(item, scope, limit, depth + 1));
                if (typeof pass !== "boolean")
                  throw Error("FILTER requires a comparison");
                return pass;
              }),
            };
          }
          if (params && fn === "CALCULATE") {
            if (row || params.length < 2)
              throw Error(
                "Use CALCULATE(expression, FILTER(Source, condition))",
              );
            let subset = scope;
            for (const filter of params.slice(1)) {
              const result = filter(evaluate(null, subset, limit, depth + 1));
              if (!Array.isArray(result?.rows))
                throw Error("Use FILTER as the CALCULATE filter");
              subset = result.rows;
            }
            return params[0](evaluate(null, subset, limit, depth + 1));
          }
          if (params && fn === "IF" && [2, 3].includes(params.length))
            return params[0](resolve)
              ? params[1](resolve)
              : (params[2]?.(resolve) ?? null);
          if (
            params &&
            [
              "SUMX",
              "AVERAGEX",
              "MINX",
              "MAXX",
              "COUNTX",
              "MEDIANX",
              "PRODUCTX",
              "GEOMEANX",
            ].includes(fn)
          ) {
            const source = params[0]?.(resolve)?.rows;
            if (row || params.length !== 2 || !Array.isArray(source))
              throw Error("Use " + fn + "(Source, expression)");
            const sample: number[] = [];
            let product = 1,
              logSum = 0;
            let count = 0,
              total = 0,
              lo = Infinity,
              hi = -Infinity;
            for (const item of source) {
              if (--budget < 0) throw Error("Report limit reached");
              const v = params[1](evaluate(item, scope, limit, depth + 1));
              if (v == null) continue;
              if (!Number.isFinite(v))
                throw Error("Expected a numeric row expression");
              if (fn === "MEDIANX") sample.push(v);
              if (fn === "PRODUCTX") product *= v;
              if (fn === "GEOMEANX") {
                if (v <= 0) throw Error("GEOMEANX requires positive values");
                logSum += Math.log(v);
              }
              count++;
              total += v;
              lo = Math.min(lo, v);
              hi = Math.max(hi, v);
            }
            if (fn === "COUNTX") return count;
            if (count && fn === "PRODUCTX") return product;
            if (count && fn === "GEOMEANX") return Math.exp(logSum / count);
            if (count && fn === "MEDIANX") {
              sample.sort((a, b) => a - b);
              return (sample[(count - 1) >> 1] + sample[count >> 1]) / 2;
            }
            return count === 0
              ? null
              : fn === "SUMX"
                ? total
                : fn === "AVERAGEX"
                  ? total / count
                  : fn === "MINX"
                    ? lo
                    : hi;
          }
          const args = params === null ? null : params.map((p) => p(resolve));
          const name = token.toUpperCase();
          if (args === null) {
            const m = token.match(/^(.*?)\[([^\]]+)\]$/);
            const qualifier = (m ? m[1] : token)
              .replace(/^'|'$/g, "")
              .replaceAll("''", "'");
            if (qualifier && norm(qualifier) !== norm(cfg.source))
              throw Error("Use columns from " + cfg.source);
            if (!m) return { rows: scope };
            if (!row && !qualifier && prior.has(norm(m[2]))) {
              const at = measures.findIndex(
                ([label]) => norm(label) === norm(m[2]),
              );
              if (at >= limit) throw Error("Use earlier measures only");
              return scope === rows
                ? prior.get(norm(m[2]))
                : programs[at](evaluate(null, scope, at, depth + 1));
            }
            const col = fact.fields.map(norm).indexOf(norm(m[2]));
            if (col < 0) throw Error("Unknown column or measure " + token);
            return row ? row[col] : { col };
          }
          if (["TRUE", "FALSE"].includes(name) && !args.length)
            return name === "TRUE";
          if (name === "BLANK" && !args.length) return null;
          if (name === "ISBLANK" && args.length === 1) return args[0] == null;
          if (["AND", "OR"].includes(name) && args.length === 2)
            return name === "AND"
              ? Boolean(args[0] && args[1])
              : Boolean(args[0] || args[1]);
          if (name === "NOT" && args.length === 1) return !args[0];
          if (
            ["ROUND", "ROUNDUP", "ROUNDDOWN", "TRUNC"].includes(name) &&
            (args.length === 2 || (name === "TRUNC" && args.length === 1))
          ) {
            const places = Math.trunc(Number(args[1] ?? 0)),
              v = Number(args[0]);
            if (
              !Number.isFinite(v) ||
              !Number.isFinite(places) ||
              Math.abs(places) > 100
            )
              throw Error("Check rounding parameters");
            // Shift the decimal exponent so values like 1.005 round at the intended place.
            const shift = (value, n) => {
              const [digits, exponent = "0"] = String(value).split("e");
              return Number(digits + "e" + (+exponent + n));
            };
            const scale = shift(Math.abs(v), places);
            if (!Number.isFinite(scale)) return v;
            return shift(
              Math.sign(v) *
                (name === "ROUND"
                  ? Math.round(scale)
                  : name === "ROUNDUP"
                    ? Math.ceil(scale)
                    : Math.floor(scale)),
              -places,
            );
          }
          if (
            ["PV", "FV", "PMT"].includes(name) &&
            args.length >= 3 &&
            args.length <= 5
          ) {
            const [rate, periods, amount, other = 0, type = 0] =
              args.map(Number);
            if (
              ![rate, periods, amount, other].every(Number.isFinite) ||
              ![0, 1].includes(type) ||
              rate <= -1
            )
              throw Error("Check cash flow arguments");
            const growth = Math.expm1(periods * Math.log1p(rate));
            const factor =
              (rate === 0 ? periods : growth / rate) * (1 + rate * type);
            if (name === "PMT") {
              if (!factor) throw Error("Payment requires a nonzero term");
              return -(amount * (1 + growth) + other) / factor;
            }
            if (name === "PV") return -(other + amount * factor) / (1 + growth);
            return -(other * (1 + growth) + amount * factor);
          }
          if (name === "SIGN" && args.length === 1) return Math.sign(args[0]);
          if (name === "QUOTIENT" && args.length === 2 && args[1] !== 0)
            return Math.trunc(args[0] / args[1]);
          if (name === "ABS" && args.length === 1) return Math.abs(args[0]);
          if (name === "INT" && args.length === 1) return Math.floor(args[0]);
          if (name === "POWER" && args.length === 2) return args[0] ** args[1];
          if (name === "SQRT" && args.length === 1) return Math.sqrt(args[0]);
          if (name === "MOD" && args.length === 2)
            return args[0] - args[1] * Math.floor(args[0] / args[1]);
          if (name === "DIVIDE" && [2, 3].includes(args.length))
            return args[1] === 0 ? (args[2] ?? null) : args[0] / args[1];
          if (name === "COUNTROWS" && args.length === 1 && args[0]?.rows)
            return args[0].rows.length;
          if (args.length !== 1 || !Number.isInteger(args[0]?.col))
            throw Error("Check DAX function " + token);
          budget -= scope.length;
          if (budget < 0)
            throw Error("Reduce the number of measures or source rows");
          const values = scope.map((r) => r[args[0].col]);
          if (name === "HASONEVALUE")
            return new Set(values.map(norm)).size === 1;
          if (name === "DISTINCTCOUNTNOBLANK")
            return new Set(values.filter((v) => v != null).map(norm)).size;
          if (name === "DISTINCTCOUNT") return new Set(values.map(norm)).size;
          if (name === "COUNTA") return values.filter((v) => v != null).length;
          if (name === "COUNTBLANK")
            return values.filter((v) => v == null || v === "").length;
          const nums = values.filter(Number.isFinite);
          if (name === "COUNT") return nums.length;
          if (name === "MEDIAN") {
            if (!nums.length) return null;
            nums.sort((a, b) => a - b);
            const mid = Math.floor(nums.length / 2);
            return nums.length % 2
              ? nums[mid]
              : (nums[mid - 1] + nums[mid]) / 2;
          }
          if (name === "PRODUCT")
            return nums.length ? nums.reduce((v, n) => v * n, 1) : null;
          if (!["SUM", "MIN", "MAX", "AVERAGE"].includes(name))
            throw Error("Unsupported function " + token);
          if (!nums.length) return null;
          if (name === "MIN") return Math.min(...nums);
          if (name === "MAX") return Math.max(...nums);
          return (
            nums.reduce((a, b) => a + b, 0) /
            (name === "AVERAGE" ? nums.length : 1)
          );
        }
        return resolve;
      }
      const v = programs[index](evaluate());
      if (v !== null && !Number.isFinite(v))
        throw Error("Measure must yield a number");
      prior.set(norm(label), v);
      return v;
    });
  }
  function line(title, rows) {
    const partitions = new Map();
    if (matrix)
      for (const row of rows) {
        const key = norm(splitValue(row) ?? "(blank)");
        if (!partitions.has(key)) partitions.set(key, []);
        partitions.get(key).push(row);
      }
    return [
      title,
      ...[...columns.keys()].flatMap((k) =>
        partitions.has(k)
          ? compute(partitions.get(k))
          : measures.map(() => null),
      ),
      ...compute(rows),
    ];
  }
  return [
    [
      dimension.fields[cfg.group],
      ...[...columns.values()].flatMap((k) =>
        measures.map(([label]) => k + " · " + label),
      ),
      ...measures.map(([label]) => (matrix ? "Total · " + label : label)),
    ],
    ...[...groups.values()].map((g) => line(g.title, g.rows)),
    line("Grand total", fact.rows),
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
      ...s.importedLinks,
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
  const extra = cfg.secondary ? fields(cfg.secondary, cfg.secondaryRef) : [];
  const choices = React.useMemo(() => {
    const entries = new Map<string, string>();
    if (cfg.filter >= 0) {
      try {
        for (const row of table(data, values, cfg.source, cfg.ref).rows) {
          const v = row[cfg.filter];
          entries.set(JSON.stringify(norm(v)), String(v ?? "(blank)"));
        }
      } catch {
        /* Preview supplies the range validation message. */
      }
    }
    return entries;
  }, [data, values, cfg.source, cfg.ref, cfg.filter]);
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
                patch({
                  related: e.target.value,
                  group: 0,
                  one: 0,
                  secondary: "",
                  split: cfg.split >= 100 ? -1 : cfg.split,
                })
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
          <label>
            Columns
            <select
              aria-label="Report columns"
              value={cfg.split ?? -1}
              onChange={(e) => patch({ split: +e.target.value })}
            >
              <option value={-1}>No split</option>
              {extra.map((field, i) => (
                <option key={"other" + i} value={100 + i}>
                  {cfg.secondary} · {field}
                </option>
              ))}
              {left.map((field, i) => (
                <option key={i} value={i}>
                  {field}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="line10">
          {cfg.related && (
            <label>
              Second lookup
              <select
                aria-label="Second lookup"
                value={cfg.secondary ?? ""}
                onChange={(e) =>
                  patch({
                    secondary: e.target.value,
                    secondaryRef: "A1:B10",
                    one2: 0,
                    many2: 0,
                    split: cfg.split >= 100 ? -1 : cfg.split,
                  })
                }
              >
                <option value="">None</option>
                {data
                  .filter(
                    (t) =>
                      ![cfg.related, cfg.source].includes(t.name) &&
                      !t.modelReport,
                  )
                  .map((t) => (
                    <option key={t.name}>{t.name}</option>
                  ))}
              </select>
            </label>
          )}
          {cfg.secondary && (
            <>
              <input
                aria-label="Second range"
                value={cfg.secondaryRef}
                onChange={(e) =>
                  patch({ secondaryRef: e.target.value.toUpperCase() })
                }
              />
              {pick("Second many", "many2", left)} →{" "}
              {pick("Second one", "one2", extra)}
            </>
          )}
        </div>
        <div className="line10">
          <label>
            Filter field
            <select
              aria-label="Filter field"
              value={cfg.filter ?? -1}
              onChange={(e) => patch({ filter: +e.target.value, match: null })}
            >
              <option value={-1}>No filter</option>
              {left.map((v, i) => (
                <option key={i} value={i}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {cfg.filter >= 0 && (
            <label>
              Filter value
              <select
                aria-label="Filter value"
                value={cfg.match ?? ""}
                onChange={(e) => patch({ match: e.target.value || null })}
              >
                <option value="">All values</option>
                {Array.from(choices, ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <small>
          Enter one DAX measure per line. Use SUM, MIN, MAX, COUNT, COUNTA,
          COUNTBLANK, COUNTROWS, AVERAGE, DISTINCTCOUNT or DIVIDE. Reference
          earlier measures in brackets. For row calculations, use SUMX,
          AVERAGEX, COUNTX, MINX, MAXX, RELATED and IF. Use FILTER inside
          CALCULATE to narrow the current group. Combine comparisons with {"&&"}{" "}
          or ||. Use TOPN for leading rows, ISEMPTY for empty tables and RANKX
          with an explicit target value for ranking. ALL(Source) restores every
          source row. Use RELATED with either lookup, SELECTEDVALUE, SWITCH,
          PRODUCT or MEDIAN. Statistical measures include VAR.P, VAR.S, STDEV.P,
          STDEV.S, PERCENTILE.INC and PERCENTILE.EXC. Use their X variants for
          row expressions, such as VARX.P(Sales, Sales[Amount] * 2). PV, FV and
          PMT accept a periodic rate, period count, cash flows and an optional
          payment timing (0 for end or 1 for beginning).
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
