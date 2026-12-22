import { nonblank } from "./daxNonblank";
import { summarize, virtualFilter } from "./daxGroups";
import { datedFlow, finance, financeNames } from "./daxFinance";
import { lookupFunctions } from "./daxLookup";
import { modelCells } from "./modelCatalog";
import { periodNames, periodBounds, dateIndex } from "./daxPeriods";
import { calendar, calendarNames, dayNumber } from "./daxCalendar";
import { setOperation } from "./daxSets";
import { orderedTable } from "./daxOrder";
import { compileExpression, dateScalar, scalarDate } from "./expressions";
import { rectangle } from "./ranges";
export const norm = (v) => (typeof v === "string" ? v.trim().toLowerCase() : v);
export function table(data, values, name, ref) {
  const idx = data.findIndex((s) => s.name === name),
    r = rectangle(ref);
  if (
    idx < 0 ||
    data[idx].modelReport ||
    !r ||
    r.size > modelCells ||
    r.y === r.bottom ||
    r.right - r.x > 99
  )
    throw Error(
      "Choose a source with headers and up to 100,000 cells in 100 columns.",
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
// Preserve the original one-measure-per-line format, allowing continuation
// inside parentheses, after '=' or RETURN, and between variable declarations.
function measureLines(source: string) {
  const lines: string[] = [];
  let current = "",
    depth = 0,
    pending = false;
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (
      current &&
      !depth &&
      !pending &&
      !current.endsWith("=") &&
      !/\bRETURN$/i.test(current)
    ) {
      lines.push(current);
      current = "";
    }
    current += (current ? " " : "") + line;
    const formula = current.slice(current.indexOf("=") + 1);
    const tokens = formula.replace(
      /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]+\]/g,
      " ",
    );
    depth = 0;
    pending = false;
    for (const token of tokens.match(/\(|\)|\bVAR\b(?!\.)|\bRETURN\b/gi) ??
      []) {
      if (token === "(") depth++;
      else if (token === ")") depth--;
      else if (depth === 0) pending = token.toUpperCase() === "VAR";
    }
  }
  if (current) lines.push(current);
  return lines;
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
  const measures = measureLines(cfg.measures).map((s) => {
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
  const projections = new WeakMap<
    object,
    { fields: number[]; members: any[]; extra?: Map<string, any> }
  >();
  function spend(cost = 1) {
    budget -= cost;
    if (budget < 0) throw Error("Report limit reached");
  }
  const sources = new Map([
    [norm(cfg.source), { fields: fact.fields, rows: allRows }],
  ]);
  if (linked) sources.set(norm(cfg.related), dimension);
  if (second) sources.set(norm(cfg.secondary), second);
  const search = lookupFunctions(sources, norm(cfg.source), norm, spend);
  const windowRows = dateIndex(spend);
  function project(scope, col) {
    const groups = new Map();
    spend(scope.length);
    for (const item of scope) {
      const k = norm(item[col]);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(item);
    }
    return {
      projection: col,
      rows: Array.from(groups.values(), (members) => {
        const item = [];
        item[col] = members[0][col];
        projections.set(item, { fields: [col], members });
        return item;
      }),
    };
  }

  // Remove just the requested report axis. A selection remains active for
  // ALLSELECTED, including a selection on the axis being ranked.
  function compute(rows, grouped: boolean, partitioned: boolean) {
    const groupCol = linked ? -1 : cfg.group;
    const splitCol = matrix && cfg.split < 100 ? cfg.split : -2;
    // Negative IDs distinguish related axes from source fields. Removing a
    // source column leaves lookup axes alone. Clearing the table drops both.
    const reportFields = [...fact.fields.keys(), -1, -2];
    const selection = fact.rows !== allRows ? cfg.filter : undefined;
    function modifierFields(modifier, resolve) {
      const { name, args } = modifier;
      const except = name === "ALLEXCEPT";
      const isSource = (p) =>
        p?.variable?.replace(/^'|'$/g, "").replaceAll("''", "'") ===
        norm(cfg.source);
      if (except && (args.length < 2 || !isSource(args[0])))
        throw Error("Use ALLEXCEPT(Source, Source[Column], …)");
      if (!except && (!args.length || (args.length === 1 && isSource(args[0]))))
        return reportFields;
      const fields = new Set<number>();
      for (const p of args.slice(except ? 1 : 0)) {
        if (!p.variable?.endsWith("]"))
          throw Error(name + " expects source columns");
        const col = p(resolve)?.col;
        if (!Number.isInteger(col))
          throw Error(name + " expects source columns");
        fields.add(col);
      }
      return except
        ? reportFields.filter((id) => !fields.has(id))
        : [...fields];
    }

    function peers(col: number | Set<number>, selected: boolean) {
      const replaces = (field) =>
        typeof col === "number" ? col === field : col.has(field);
      const source = !selected && replaces(cfg.filter) ? allRows : fact.rows;
      const keepGroup = grouped && !replaces(groupCol);
      const keepSplit = partitioned && !replaces(splitCol);
      if (
        source === fact.rows &&
        keepGroup === grouped &&
        keepSplit === partitioned
      )
        return rows;
      if (!keepGroup && !keepSplit) return source;
      const groupKey = (r) =>
        norm(
          (linked ? lookup.get(norm(r[cfg.many])) : r)?.[cfg.group] ??
            "(blank)",
        );
      const splitKey = (r) => norm(splitValue(r) ?? "(blank)");
      const group = keepGroup && groupKey(rows[0]),
        split = keepSplit && splitKey(rows[0]);
      spend(source.length);
      return source.filter(
        (r) =>
          (!keepGroup || groupKey(r) === group) &&
          (!keepSplit || splitKey(r) === split),
      );
    }

    // A nested CALCULATE may replace one outer condition but must keep
    // filters on independent fields, including a matrix's other axis.
    type Predicate = {
      fields: number[];
      matches: (item: any[]) => boolean;
      restrict?: (active: number[]) => Predicate;
    };
    const directScopes = new WeakMap<
      object,
      {
        replaced: Set<number>;
        predicates: Predicate[];
        preserveSelection: boolean;
      }
    >();
    const prior = new Map();
    return measures.map(([label], index) => {
      function evaluate(
        row = null,
        scope = rows,
        limit = index,
        depth = 0,
        locals = new Map<string, any>(),
        candidate = null,
      ) {
        const projected = row && projections.get(row);
        const forRow = (item) =>
          evaluate(item, scope, limit, depth + 1, locals);
        function forScope(subset) {
          return evaluate(null, subset, limit, depth + 1, locals);
        }
        if (depth > 32) throw Error("Too many nested measure references");
        function resolve(token, params) {
          if (--budget < 0)
            throw Error("Simplify the report or reduce the range.");
          const fn = token.toUpperCase();
          if (fn === "@TEXTCOMPARE") {
            const a = params[0](resolve).toLowerCase(),
              b = params[1](resolve).toLowerCase();
            spend(a.length + b.length);
            switch (params[2](resolve)) {
              case "=":
                return a === b;
              case "<>":
                return a !== b;
              case "<":
                return a < b;
              case ">":
                return a > b;
              case "<=":
                return a <= b;
              case ">=":
                return a >= b;
            }
          }
          if (fn === "@TUPLE") return { tuple: params.map((p) => p(resolve)) };
          if (params && fn === "SUMMARIZE" && !row)
            return summarize(
              params,
              resolve,
              forScope,
              projections,
              norm,
              spend,
            );
          if (params && fn === "TREATAS" && !row)
            return virtualFilter(params, resolve, norm, spend);
          if (fn === "@LIST") {
            const tuples = [];
            const keys = new Set();
            for (const p of params) {
              const x = p(resolve);
              if (x?.tuple) {
                tuples.push(x.tuple);
                continue;
              }
              if (x != null && typeof x === "object")
                throw Error("IN lists require scalar values");
              spend(typeof x === "string" ? x.length + 1 : 1);
              keys.add(norm(x));
            }
            if (tuples.length) {
              if (keys.size)
                throw Error("Cannot mix tuples and individual values");
              return { tuples };
            }
            return { keys };
          }
          if (fn === "@IN") {
            const x = params[0](resolve),
              list = params[1](resolve);
            if (x != null && typeof x === "object")
              throw Error("IN expects a scalar value");
            if (list?.keys instanceof Set) return list.keys.has(norm(x));
            if (Number.isInteger(list?.projection))
              return setOperation(
                "CONTAINSROW",
                [list, x],
                fact.fields.length,
                norm,
                spend,
              );
            throw Error("IN expects a value list or a single-column table");
          }
          if (fn === "@LET" && params) {
            const bindings = new Map(locals);
            const nested = evaluate(
              row,
              scope,
              limit,
              depth + 1,
              bindings,
              candidate,
            );
            for (const p of params.slice(0, -1)) {
              if (!p.variable || p.variable === norm(cfg.source))
                throw Error("Variable conflicts with source table");
              bindings.set(p.variable, p(nested));
            }
            return params.at(-1)(nested);
          }
          if (!params && locals.has(token.toLowerCase()))
            return locals.get(token.toLowerCase());
          if (
            params &&
            ["EXCEPT", "INTERSECT", "UNION", "CONTAINSROW"].includes(fn)
          ) {
            return setOperation(
              fn,
              params.map((p) => p(resolve)),
              fact.fields.length,
              norm,
              spend,
            );
          }
          if (params && (fn === "VALUES" || fn === "DISTINCT")) {
            const arg = params[0]?.(resolve);
            if (
              fn === "DISTINCT" &&
              params.length === 1 &&
              Array.isArray(arg?.rows)
            )
              return setOperation(fn, [arg], fact.fields.length, norm, spend);
            const col = arg?.col;
            if (row || params.length !== 1 || !Number.isInteger(col))
              throw Error(fn + " expects a source column");
            return project(scope, col);
          }
          if (params && fn === "CONCATENATEX") {
            if (row || params.length < 2)
              throw Error("Use CONCATENATEX(table, expression, delimiter)");
            const ordered =
              params.length > 3
                ? orderedTable(fn, params, resolve, forRow, () => spend())
                : params[0](resolve);
            const source = ordered?.rows;
            const delimiter = params.length > 2 ? params[2](resolve) : "";
            if (!Array.isArray(source) || typeof delimiter !== "string")
              throw Error("Expected a table and a text delimiter");
            let text = "";
            for (const [i, item] of source.entries()) {
              spend();
              const v = params[1](forRow(item));
              if (v != null && typeof v === "object")
                throw Error("Expected a scalar value for CONCATENATEX");
              const part =
                v == null
                  ? ""
                  : typeof v === "boolean"
                    ? String(v).toUpperCase()
                    : String(v);
              const extra = part.length + (i ? delimiter.length : 0);
              if (text.length + extra > 32767)
                throw Error("CONCATENATEX exceeds 32767 characters");
              spend(extra);
              text += (i ? delimiter : "") + part;
            }
            return text || null;
          }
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
                ? params[1](forRow(entry))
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
          if (params && (fn === "LOOKUPVALUE" || fn === "CONTAINS"))
            return search(fn, params, resolve);
          if (params && fn === "RELATED") {
            if (!linked || !row || projected || params.length !== 1)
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
          if (params && (fn === "ISFILTERED" || fn === "ISCROSSFILTERED")) {
            const context = directScopes.get(scope);
            if (
              row ||
              params.length !== 1 ||
              !params[0].variable ||
              (scope !== rows && !context)
            )
              throw Error(
                fn + " expects a source table or column in a report context",
              );
            const arg = params[0](resolve);
            if (!Number.isInteger(arg?.col) && arg?.rows !== scope)
              throw Error(fn + " expects a source table or column");
            const active = new Set<number>();
            const removed = context?.replaced;
            if (grouped && !removed?.has(groupCol)) active.add(groupCol);
            if (partitioned && !removed?.has(splitCol)) active.add(splitCol);
            if (
              selection != null &&
              (!removed?.has(selection) || context?.preserveSelection)
            )
              active.add(selection);
            for (const condition of context?.predicates ?? [])
              for (const field of condition.fields) active.add(field);
            if (fn === "ISCROSSFILTERED") return active.size > 0;
            return arg.rows === scope
              ? [...active].some((id) => id >= 0)
              : active.has(arg.col);
          }
          if (params && fn === "ISINSCOPE") {
            const col = params[0]?.(resolve)?.col;
            if (row || params.length !== 1 || !Number.isInteger(col))
              throw Error("ISINSCOPE expects a source column");
            return (
              !directScopes.get(scope)?.replaced.has(col) &&
              ((grouped && col === groupCol) ||
                (partitioned && col === splitCol))
            );
          }
          if (params && ["ALL", "ALLSELECTED", "REMOVEFILTERS"].includes(fn)) {
            if (row || params.length !== 1)
              throw Error("Use " + fn + " with one source table or column");
            const arg = params[0](resolve),
              selected = fn === "ALLSELECTED";
            if (Array.isArray(arg?.rows))
              return { rows: selected ? fact.rows : allRows };
            if (!Number.isInteger(arg?.col))
              throw Error("Expected a source column");
            if (scope !== rows)
              throw Error(
                "Use column filter removal in the report group context",
              );
            const expanded = peers(arg.col, selected);
            return { ...project(expanded, arg.col), expanded };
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
              const v = scalarDate(p(resolve));
              if (v != null) return v;
            }
            return null;
          }
          if (params && (fn === "TOPN" || fn === "RANKX")) {
            if (row) throw Error("Use " + fn + " at measure level");
            return orderedTable(fn, params, resolve, forRow, () => {
              if (--budget < 0) throw Error("Report limit reached");
            });
          }
          if (params && fn === "ISEMPTY") {
            const source = params[0]?.(resolve)?.rows;
            if (params.length !== 1 || !Array.isArray(source))
              throw Error("ISEMPTY expects a table");
            return source.length === 0;
          }
          if (params && fn === "FILTER") {
            const input = params[0]?.(resolve);
            const source = input?.rows;
            if (row || params.length !== 2 || !Array.isArray(source))
              throw Error("Use FILTER(Source, condition)");
            return {
              groupFields: input.groupFields,
              extraCount: input.extraCount,
              projection: input.projection,
              expanded: input.expanded,
              rows: source.filter((item) => {
                if (--budget < 0) throw Error("Report limit reached");
                const pass = params[1](forRow(item));
                if (typeof pass !== "boolean")
                  throw Error("FILTER requires a comparison");
                return pass;
              }),
            };
          }
          if (params && /^(FIRST|LAST)NONBLANK(VALUE)?$/.test(fn)) {
            const col = params[0]?.(resolve)?.col;
            if (row || params.length !== 2 || !Number.isInteger(col))
              throw Error(fn + " expects a source column and an expression");
            const outer = directScopes.get(scope);
            return nonblank(
              fn,
              project(scope, col),
              (item, includeKey) => {
                const members = projections.get(item).members;
                if (scope === rows || outer) {
                  const key = norm(item[col]);
                  directScopes.set(members, {
                    replaced: outer?.replaced ?? new Set(),
                    preserveSelection: !!outer?.preserveSelection,
                    predicates: [
                      ...(outer?.predicates ?? []),
                      {
                        fields: [col],
                        matches: (record) => norm(record[col]) === key,
                      },
                    ],
                  });
                }
                // The VALUE forms filter every expression by the key. In the
                // table forms only a measure or CALCULATE transitions context.
                const context = includeKey
                  ? forScope(members)
                  : evaluate(null, scope, limit, depth + 1, locals, members);
                return params[1](context);
              },
              spend,
            );
          }
          if (params && periodNames.has(fn)) {
            const balance = /^(OPENING|CLOSING)BALANCE/.test(fn);
            const total = fn.startsWith("TOTAL") || balance;
            const single = /^(FIRSTDATE|LASTDATE|STARTOF|ENDOF)/.test(fn);
            const col = params[total ? 1 : 0]?.(resolve)?.col;
            if (row || !Number.isInteger(col))
              throw Error(fn + " expects a source date column");
            const outerScope = directScopes.get(scope);
            if (scope !== rows && !outerScope)
              throw Error("Apply the date window first in CALCULATE");
            const dates = new Set<number>();
            spend(scope.length);
            for (const item of scope)
              if (item[col] != null && item[col] !== "")
                dates.add(dayNumber(item[col]));
            const comparison =
              balance && (params[2]?.predicate || params[2]?.keep)
                ? params[2]
                : undefined;
            const args = params
              .slice(comparison ? 3 : total ? 2 : 1)
              .map((arg, i) => {
                const interval =
                  (fn === "DATESINPERIOD" && i === 2) ||
                  (["DATEADD", "PARALLELPERIOD"].includes(fn) && i === 1);
                return interval && arg.variable
                  ? arg.variable
                  : scalarDate(arg(resolve));
              });
            const filter =
              total && !comparison && Array.isArray(args[0]?.rows)
                ? args.shift()
                : undefined;
            if (
              balance &&
              !filter &&
              !comparison &&
              args.length > 1 &&
              args[0] == null
            )
              args.shift();
            const bounds = periodBounds(
              total ? fn.replace("TOTAL", "DATES") : fn,
              dates,
              args,
            );
            const replace = new Set<number>([col]);
            if (comparison && !comparison.keep) {
              for (const field of comparison.predicate) {
                const index = resolve(field, null)?.col;
                if (!Number.isInteger(index))
                  throw Error("Use source columns in balance filters");
                replace.add(index);
              }
            }
            const source = peers(
              new Set([...replace, ...(outerScope?.replaced ?? [])]),
              !!outerScope?.preserveSelection && !replace.has(selection),
            );
            let expanded = windowRows(source, col, bounds);
            for (const predicate of outerScope?.predicates ?? []) {
              if (predicate.fields.every((field) => replace.has(field)))
                continue;
              spend(expanded.length);
              expanded = expanded.filter(predicate.matches);
            }
            if (single)
              return {
                ...project(expanded, col),
                expanded,
                [dateScalar]: expanded.length ? bounds.low : null,
              };
            if (comparison) {
              spend(expanded.length);
              expanded = expanded.filter((item) => {
                const ok = (comparison.keep ?? comparison)(forRow(item));
                if (typeof ok !== "boolean")
                  throw Error("Use a Boolean balance filter");
                return ok;
              });
            }
            if (!total) return { ...project(expanded, col), expanded };
            if (filter) {
              spend(filter.rows.length + expanded.length);
              if (filter.projection === undefined) {
                const keep = new Set(filter.rows);
                expanded = expanded.filter((item) => keep.has(item));
              } else {
                const field = filter.projection,
                  keep = new Set(filter.rows.map((r) => norm(r[field])));
                expanded = expanded.filter((item) =>
                  keep.has(norm(item[field])),
                );
              }
            }
            return params[0](forScope(expanded));
          }
          if (params && (fn === "CALCULATE" || fn === "CALCULATETABLE")) {
            if (candidate && params.length)
              return forScope(candidate)(token, params);
            if (!row && params.length === 1) return params[0](resolve);
            if (row || params.length < 2)
              throw Error(
                "Use " + fn + "(expression, FILTER(Source, condition))",
              );
            const conditions: Predicate[] = [],
              tables = [],
              replace = new Set<number>();
            const outer = directScopes.get(scope);
            const canExpand = scope === rows || !!outer;
            let preserveSelection = outer?.preserveSelection ?? false;
            let restoreSelection = false,
              clearSelection = false,
              hasModifier = false;
            for (const arg of params.slice(1)) {
              if (arg.modifier) {
                if (!canExpand) {
                  // A table iterator can still reset the entire source without
                  // reconstructing the lineage of its individual columns.
                  if (
                    arg.modifier.name !== "ALLEXCEPT" &&
                    modifierFields(arg.modifier, resolve) === reportFields
                  ) {
                    const reset =
                      arg.modifier.name === "ALLSELECTED" ? fact.rows : allRows;
                    tables.push(() => ({ rows: reset }));
                    continue;
                  }
                  throw Error(
                    "Use column modifiers in a report or direct CALCULATE context",
                  );
                }
                hasModifier = true;
                for (const col of modifierFields(arg.modifier, resolve)) {
                  replace.add(col);
                  if (col === selection) {
                    if (arg.modifier.name === "ALLSELECTED")
                      restoreSelection = true;
                    else clearSelection = true;
                  }
                }
                continue;
              }
              const condition = arg.keep ?? arg;
              if (
                condition.virtual ||
                locals.get(condition.variable)?.virtual
              ) {
                const filter = condition(resolve);
                if (!canExpand && !arg.keep)
                  throw Error(
                    "Use TREATAS at report level or inside KEEPFILTERS",
                  );
                conditions.push(filter);
                if (!arg.keep)
                  for (const col of filter.fields) {
                    replace.add(col);
                    if (col === selection) clearSelection = true;
                  }
                continue;
              }
              if (!condition.predicate) {
                if (arg.keep)
                  throw Error("KEEPFILTERS expects a direct column comparison");
                tables.push(arg);
                continue;
              }
              if (!condition.predicate.length)
                throw Error(
                  "A filter condition must reference a source column",
                );
              const fields: number[] = [];
              for (const field of condition.predicate) {
                const col = resolve(field, null)?.col;
                if (!Number.isInteger(col))
                  throw Error(
                    "Filter conditions require source columns. Save measures in VAR first.",
                  );
                fields.push(col);
                if (!arg.keep) {
                  replace.add(col);
                  if (col === selection) clearSelection = true;
                }
              }
              // Aggregate bounds, e.g. [Day] = MAX([Day]), refer to the
              // original context and are constant throughout the row scan.
              const bounds = new Map();
              conditions.push({
                fields,
                matches(item) {
                  const context = forRow(item);
                  const result = condition((name, args) => {
                    if (
                      args &&
                      /^(?:MAX|MIN|SUM|AVERAGE|COUNT|DISTINCTCOUNT)$/i.test(
                        name,
                      )
                    ) {
                      if (!bounds.has(args))
                        bounds.set(args, resolve(name, args));
                      return bounds.get(args);
                    }
                    return context(name, args);
                  });
                  if (typeof result !== "boolean")
                    throw Error("Expected a Boolean filter condition");
                  return result;
                },
              });
            }
            if (clearSelection) preserveSelection = false;
            else if (restoreSelection) preserveSelection = true;
            const inherited =
              outer?.predicates.flatMap((p) => {
                const keep = p.fields.filter((col) => !replace.has(col));
                if (!keep.length) return [];
                return [
                  p.restrict && keep.length < p.fields.length
                    ? p.restrict(keep)
                    : p,
                ];
              }) ?? [];
            const replaced = new Set([...(outer?.replaced ?? []), ...replace]);
            let subset = scope;
            if (canExpand && replace.size) {
              subset = peers(replaced, preserveSelection);
              if (inherited.length) {
                spend(subset.length);
                subset = subset.filter((item) =>
                  inherited.every((p) => p.matches(item)),
                );
              }
            }
            for (const filter of tables) {
              const result = filter(forScope(subset));
              if (!Array.isArray(result?.rows))
                throw Error("Use FILTER as the CALCULATE filter");
              if (result.groupFields)
                throw Error(
                  "Wrap grouped columns in TREATAS to filter records",
                );
              if (result.expanded) {
                subset = result.expanded;
              }
              if (result.projection !== undefined) {
                // A projected filter applies its keys to the current scope.
                // The projection may have been created in a different period.
                const col = result.projection;
                spend(result.rows.length + subset.length);
                const keys = new Set(
                  result.rows.map((item) => norm(item[col])),
                );
                subset = subset.filter((r) => keys.has(norm(r[col])));
              } else {
                // A filter selects each source record at most once, even when
                // UNION or an iterator returned the same row more than once.
                spend(result.rows.length);
                subset = Array.from(new Set(result.rows));
              }
            }
            if (conditions.length) {
              spend(subset.length);
              subset = subset.filter((item) =>
                conditions.every((p) => p.matches(item)),
              );
            }
            if (
              canExpand &&
              !tables.length &&
              (conditions.length || hasModifier)
            ) {
              // Never attach a derived context to the original rows. A
              // matching set of records can have different direct filters.
              if (!conditions.length) {
                spend(subset.length);
                subset = subset.slice();
              }
              directScopes.set(subset, {
                replaced,
                preserveSelection,
                predicates: [...inherited, ...conditions],
              });
            }
            const answer = params[0](forScope(subset));
            if (fn === "CALCULATETABLE" && !Array.isArray(answer?.rows))
              throw Error("CALCULATETABLE expects a table expression");
            return answer;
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
              const v = params[1](forRow(item));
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
          if (params && (fn === "XIRR" || fn === "XNPV")) {
            if (row)
              throw Error("Use cash flow measures outside row expressions");
            return datedFlow(fn, params, resolve, forRow, spend);
          }
          if (fn === "DATEDIFF" && params?.length === 3) {
            const [start, end, interval] = params;
            return calendar(
              fn,
              [
                scalarDate(start(resolve)),
                scalarDate(end(resolve)),
                interval.variable ?? interval(resolve),
              ],
              spend,
            );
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
            if (!qualifier && projected?.extra?.has(norm(m[2])))
              return projected.extra.get(norm(m[2]));
            if ((!row || projected) && !qualifier && prior.has(norm(m[2]))) {
              const at = measures.findIndex(
                ([label]) => norm(label) === norm(m[2]),
              );
              if (at >= limit) throw Error("Use earlier measures only");
              if (projected || candidate)
                return programs[at](
                  evaluate(
                    null,
                    projected?.members ?? candidate,
                    at,
                    depth + 1,
                  ),
                );
              return scope === rows
                ? prior.get(norm(m[2]))
                : programs[at](evaluate(null, scope, at, depth + 1));
            }
            const col = fact.fields.map(norm).indexOf(norm(m[2]));
            if (col < 0) throw Error("Unknown column or measure " + token);
            if (projected && !projected.fields.includes(col))
              throw Error(
                "Use only the projected column or an earlier measure",
              );
            return row ? row[col] : { col };
          }
          if (financeNames.has(name)) return finance(name, args);
          if (calendarNames.has(name))
            return calendar(name, args.map(scalarDate), spend);
          if (["TRUE", "FALSE"].includes(name) && !args.length)
            return name === "TRUE";
          if (name === "BLANK" && !args.length) return null;
          if (name === "ISBLANK" && args.length === 1)
            return scalarDate(args[0]) == null;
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
      const v = scalarDate(programs[index](evaluate()));
      if (
        v !== null &&
        !Number.isFinite(v) &&
        typeof v !== "string" &&
        typeof v !== "boolean"
      )
        throw Error("Measure must yield a scalar value");
      if (typeof v === "string") {
        if (v.length > 32767)
          throw Error("Measure text exceeds 32767 characters");
        spend(v.length);
      }
      prior.set(norm(label), v);
      return v;
    });
  }
  function line(title, rows, grouped) {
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
          ? compute(partitions.get(k), grouped, true)
          : measures.map(() => null),
      ),
      ...compute(rows, grouped, false),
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
    ...[...groups.values()].map((g) => line(g.title, g.rows, true)),
    line("Grand total", fact.rows, false),
  ];
}
