import { withMeasure } from "./modelCatalog";
import React, { useState } from "react";
import { norm, table, report } from "./daxReport";
export { report };
import { letter } from "./coordinates";
import { sheet } from "./model";
import { protectedSheet, protectedBook } from "./sheetProtection";
import { calculate } from "./files";

function reportSheet(s, name, cfg, rows) {
  const out = {
    ...sheet(name),
    formats: {},
    modelReport: cfg,
    ...(s.modelReport
      ? {
          widths: s.widths,
          structure: s.structure,
          protect: s.protect,
          state: s.state,
          printSettings: s.printSettings,
        }
      : {}),
  };
  rows.forEach((row, y) =>
    row.forEach((v, x) => {
      const k = letter(x) + (y + 1);
      if (v != null) out.cells[k] = v;
      if (typeof v === "string") out.formats[k] = "@";
      if (!y || y === rows.length - 1)
        out.styles[k] = {
          background: "#10725a",
          color: "#ffffff",
          fontWeight: "bold",
        };
    }),
  );
  return out;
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
  const catalog = data.find((t) => t.name === cfg.source)?.modelCatalog;
  const [choice, choose] = useState(0);
  const [message, warn] = useState("");
  const available = catalog?.measures ?? [];
  const selected = available[choice];
  const imported = (catalog?.links ?? []).filter((link) =>
    data.some((t) => t.name === link.related && !t.modelReport),
  );
  const links = imported.filter((link) => !link.inactive);
  function primary(related: string) {
    const link =
      links.find((item) => item.related === related) ??
      imported.find((item) => item.related === related);
    patch({
      related,
      relatedRef: link?.relatedRef ?? "A1:B10",
      group: link?.group ?? 0,
      one: link?.one ?? 0,
      many: link?.many ?? 0,
      secondary: "",
      split: cfg.split >= 100 ? -1 : cfg.split,
    });
  }
  function secondary(secondary: string) {
    const link =
      links.find((item) => item.related === secondary) ??
      imported.find((item) => item.related === secondary);
    patch({
      secondary,
      secondaryRef: link?.relatedRef ?? "A1:B10",
      one2: link?.one ?? 0,
      many2: link?.many ?? 0,
      split: cfg.split >= 100 ? -1 : cfg.split,
    });
  }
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
  function relationship(second: boolean) {
    const name = second ? cfg.secondary : cfg.related;
    const options = imported.filter((item) => item.related === name);
    if (!name || (!options.some((item) => item.inactive) && options.length < 2))
      return null;
    const many = second ? cfg.many2 : cfg.many;
    const one = second ? cfg.one2 : cfg.one;
    const lookup = second ? extra : right;
    const selected = options.findIndex(
      (item) => item.many === many && item.one === one,
    );
    const label = second ? "Second relationship" : "Imported relationship";
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={selected}
          onChange={(e) => {
            const item = options[Number(e.target.value)];
            if (!item) return;
            patch(
              second
                ? {
                    many2: item.many,
                    one2: item.one,
                    secondaryRef: item.relatedRef,
                  }
                : {
                    many: item.many,
                    one: item.one,
                    relatedRef: item.relatedRef,
                  },
            );
          }}
        >
          <option value={-1} disabled>
            Custom keys
          </option>
          {options.map((item, i) => (
            <option key={i} value={i}>
              {left[item.many] ?? item.many + 1} → {name} ·{" "}
              {lookup[item.one] ?? item.one + 1} (
              {item.inactive ? "inactive in source" : "active in source"})
            </option>
          ))}
        </select>
      </label>
    );
  }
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
  const reports = data.filter((t) => t.modelReport);
  const [refreshError, setRefreshError] = useState("");
  function refreshAll() {
    if (!s.modelReport || !preview.rows) return;
    const locked = reports.find(protectedSheet);
    if (locked)
      return setRefreshError(
        "Unprotect " +
          locked.name +
          " to refresh all reports. No reports changed.",
      );
    if (
      !confirm(
        "Refresh " +
          reports.length +
          " reports (" +
          reports.map((t) => t.name).join(", ") +
          ")? This applies the current preview and replaces all contents of those sheets, including manual edits.",
      )
    )
      return;
    // Compute against one snapshot. Never commit a partial batch on error.
    const next = data.slice();
    for (const [i, t] of data.entries()) {
      if (!t.modelReport) continue;
      try {
        const config = i === idx ? cfg : t.modelReport;
        next[i] = reportSheet(
          t,
          t.name,
          config,
          i === idx ? preview.rows : report(data, values, config),
        );
      } catch (e) {
        setRefreshError(t.name + ": " + e.message + ". No reports changed.");
        return;
      }
    }
    update(next);
    close();
    notice(reports.length + " reports updated");
  }
  function commit() {
    if (!preview.rows) return;
    if (s.modelReport && protectedSheet(s))
      return notice("Unprotect the report sheet before refreshing.");
    if (!s.modelReport && protectedBook(data))
      return notice("Unprotect the workbook structure before adding a report.");
    if (
      s.modelReport &&
      !confirm(
        "Refresh " +
          s.name +
          "? This replaces all sheet contents, including manual edits, with report results.",
      )
    )
      return;
    let i = 1;
    while (data.some((x) => norm(x.name) === "model " + i)) i++;
    const out = reportSheet(
      s,
      s.modelReport ? s.name : "Model " + i,
      cfg,
      preview.rows,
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
        {imported.length > 0 && (
          <small>
            {links.length} imported relationships active in the source · Select
            a related table or second lookup to fill its keys and range.
            {imported.length > links.length &&
              " Inactive alternatives apply only to this report."}
          </small>
        )}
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
              onChange={(e) => primary(e.target.value)}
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
          {relationship(false)}
          {relationship(true)}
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
                onChange={(e) => secondary(e.target.value)}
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
          Start each DAX measure on a new line. Use VAR and RETURN for local
          values. For a list, try CONCATENATEX(VALUES([Customer]), [Customer],
          ", ", [Customer], ASC). Use SUM, MIN, MAX, COUNT, COUNTA, COUNTBLANK,
          COUNTROWS, AVERAGE, DISTINCTCOUNT or DIVIDE. Reference earlier
          measures in brackets. For row calculations, use SUMX, AVERAGEX,
          COUNTX, MINX, MAXX, RELATED and IF. Try CALCULATE([Revenue],
          Sales[Status] = "Paid"). Wrap the comparison in KEEPFILTERS to
          intersect it with the current selection. Use{" "}
          {'Sales[Area] IN {"East", "West"}'}
          for multiple values. CALCULATETABLE filters table expressions. Compare
          lists from the same column with INTERSECT or EXCEPT. UNION keeps
          duplicates. DISTINCT removes them. CONTAINSROW tests membership.
          Combine comparisons with {"&&"} or ||. Use TOPN for leading rows,
          ISEMPTY for empty tables and RANKX for ranking. Try
          RANKX(ALLSELECTED(Sales[Product]), [Revenue]) to rank products within
          a selection. Use ISINSCOPE to hide ranks on totals. ALL(Source)
          restores every source row. In CALCULATE, use ALLEXCEPT(Sales,
          Sales[Product]) to keep the product filter, REMOVEFILTERS() to clear
          all filters or ALLSELECTED() to total the report selection. Group rows
          with SUMMARIZE(Sales, [Product], [Region]). Use TREATAS inside
          CALCULATE to match selected values to other source columns. For
          example, try{" "}
          {
            'CALCULATE([Revenue], TREATAS({("Cards", "East")}, [Product], [Region]))'
          }
          . ISFILTERED checks direct filters and ISCROSSFILTERED includes
          related axes. Use RELATED with either lookup, SELECTEDVALUE, SWITCH,
          PRODUCT or MEDIAN. Search by one or more keys with
          LOOKUPVALUE(Teams[Name], Teams[ID], Sales[TeamID], "Unknown") inside
          SUMX or CONCATENATEX. Use CONTAINS(Sales, Sales[Status], "Paid") to
          check for a matching row. Statistical measures include VAR.P, VAR.S,
          STDEV.P, STDEV.S, PERCENTILE.INC and PERCENTILE.EXC. Use their X
          variants for row expressions, such as VARX.P(Sales, Sales[Amount] *
          2). PV, FV and PMT accept a periodic rate, period count, cash flows
          and an optional payment timing (0 for end or 1 for beginning).
          Calculate returns with XIRR(Flows, [Amount], [Date], 0.1, BLANK()) or
          present value with XNPV(Flows, [Amount], [Date], 0.08). For loans use
          IPMT, PPMT, NPER, CUMIPMT or CUMPRINC. Convert annual rates using
          EFFECT and NOMINAL. For calendar measures, try YEAR(MAX([Date])),
          DATEDIFF(MIN([Date]), MAX([Date]), DAY) or NETWORKDAYS(MIN([Date]),
          MAX([Date])). Use date serials or ISO text. Group by Date to compare
          TOTALYTD(SUM([Amount]), [Date]) with CALCULATE(SUM([Amount]),
          PREVIOUSMONTH([Date])). For snapshots, use
          OPENINGBALANCEMONTH([Stock], [Date]) or CLOSINGBALANCEYEAR([Stock],
          [Date],, "3/31"). Missing boundary dates return blank for SUM. To find
          the latest recorded change, define Net = SUM([Amount]), then use
          LASTNONBLANK([Date], [Net]) for its date and LASTNONBLANKVALUE([Date],
          [Net]) for its value. Use FIRSTNONBLANK and FIRSTNONBLANKVALUE for the
          earliest entry.
        </small>
        {selected && (
          <div>
            <div className="line10">
              <label>
                Imported measure
                <select
                  aria-label="Imported measure"
                  value={choice}
                  onChange={(e) => {
                    choose(+e.target.value);
                    warn("");
                  }}
                >
                  {available.map((m, i) => (
                    <option key={i} value={i}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                onClick={() => {
                  try {
                    patch({
                      measures: withMeasure(cfg.measures, available, choice),
                    });
                    warn("");
                  } catch (e) {
                    warn(e.message);
                  }
                }}
              >
                Add to preview
              </button>
            </div>
            <small
              style={{
                display: "block",
                overflowWrap: "anywhere",
                maxHeight: 72,
                overflow: "auto",
              }}
            >
              {selected.inferred
                ? "Suggested row count (empty source expression) · "
                : ""}
              {selected.formula}
            </small>
            {message && <small role="alert">{message}</small>}
          </div>
        )}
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
                        <td key={j}>
                          {typeof v === "boolean" ? String(v).toUpperCase() : v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {refreshError && <p role="alert">{refreshError}</p>}
        <div className="line10">
          <button onClick={close}>Cancel</button>
          {s.modelReport && reports.length > 1 && (
            <button disabled={!preview.rows} onClick={refreshAll}>
              Refresh all reports
            </button>
          )}
          <div className="grow" />
          <button className="chosen" disabled={!preview.rows} onClick={commit}>
            {s.modelReport ? "Refresh report" : "Create report"}
          </button>
        </div>
      </section>
    </div>
  );
}
