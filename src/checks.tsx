import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  X,
  ArrowUpRight,
  CheckCircle2,
  ScanSearch,
} from "lucide-react";
import { display } from "./analysis";
import { rectangle, inside } from "./ranges";
import { accepts } from "./rules";
import { letter, column, rowNum, prefix } from "./coordinates";

export function AccessCheck({ el, sync, data }) {
  const [stamp, rescan] = useState(0);
  const issues = useMemo(() => {
    const root = el.current,
      found = [];
    if (!root) return found;
    let level = 0;
    for (const node of root.querySelectorAll(
      "img,h1,h2,h3,h4,h5,h6,a,table,[data-ref]",
    )) {
      const text = node.textContent.trim(),
        tag = node.tagName;
      const add = (title, type, value?) =>
        found.push({ title, type, node, value });
      if (tag === "IMG" && !node.alt.trim())
        add("Missing picture description", "alt");
      if (/^H[1-6]$/.test(tag)) {
        const next = +tag[1];
        if (!text) add("Empty heading", "heading");
        else if (next > level + 1)
          add("Heading skips a level", "level", level + 1);
        level = next;
      }
      if (
        tag === "A" &&
        (!text ||
          /^(click here|here|link|more|read more|https?:\/\/\S+)$/i.test(text))
      )
        add("Link needs descriptive text", "link");
      if (
        tag === "TABLE" &&
        node.rows.length &&
        !node.rows[0].querySelector("th") &&
        node.rows[0].dataset.repeat !== "yes"
      )
        add("Review table headings", "table");
      if (
        node.dataset.ref &&
        !Array.from<HTMLElement>(root.querySelectorAll("[data-bookmark]")).some(
          (n) => n.dataset.bookmark === node.dataset.ref,
        )
      )
        add("Missing bookmark · " + node.dataset.ref, "ref");
    }
    return found;
  }, [data.html, stamp]);
  function change(issue, input) {
    const { node, type, value } = issue;
    if (!el.current.contains(node)) return;
    if (type === "alt") node.alt = input;
    if (type === "level") {
      const h = document.createElement("h" + value);
      for (const a of node.attributes) h.setAttribute(a.name, a.value);
      h.append(...node.childNodes);
      node.replaceWith(h);
    }
    if (type === "link" || type === "heading") node.textContent = input;
    if (type === "table") {
      const row = node.rows[0];
      row.dataset.repeat = "yes";
      for (const cell of Array.from<HTMLTableCellElement>(row.cells)) {
        const th = document.createElement("th");
        for (const a of Array.from(cell.attributes))
          th.setAttribute(a.name, a.value);
        th.scope = "col";
        th.append(...cell.childNodes);
        cell.replaceWith(th);
      }
    }
    if (type === "ref") node.replaceWith(node.textContent);
    sync();
    rescan(stamp + 1);
  }
  return (
    <>
      <div className="row">
        <h3 aria-live="polite">
          {issues.length ? issues.length + " to review" : "No issues detected"}
        </h3>
        <div className="grow" />
        <button title="Run checks again" onClick={() => rescan(stamp + 1)}>
          <ScanSearch />
        </button>
      </div>
      <small>
        Checks pictures, headings, link labels, table headers and missing
        bookmarks. Review reading order and contrast separately.
      </small>
      {!issues.length && <CheckCircle2 color="#16876c" />}
      {issues.slice(0, 50).map((issue, i) => {
        const { node, type, value, title } = issue;
        const input = ["alt", "heading", "link"].includes(type);
        return (
          <form
            className="accessIssue"
            key={stamp + ":" + i + title}
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(
                new FormData(e.currentTarget).get("description") || "",
              ).trim();
              if (!input || v) change(issue, v);
            }}
          >
            <button
              type="button"
              title="Show in document"
              onClick={() => {
                node.scrollIntoView({ block: "center" });
                node.animate(
                  [
                    { outline: "3px solid #137aff" },
                    { outline: "3px solid transparent" },
                  ],
                  1500,
                );
              }}
            >
              {title}
              <ArrowUpRight />
            </button>
            {type === "alt" ? (
              <img alt="" src={node.src} />
            ) : (
              <small>{node.textContent.slice(0, 80)}</small>
            )}
            {input && (
              <input
                name="description"
                aria-label={
                  type === "alt" ? "Picture description" : "Descriptive text"
                }
                placeholder={
                  type === "alt"
                    ? "Describe the picture"
                    : "Enter meaningful text"
                }
                required
              />
            )}
            <button className="chosen">
              {
                {
                  alt: "Save description",
                  table: "Use first row as headers",
                  ref: "Keep as plain text",
                  level: "Use Heading " + value,
                  link: "Replace link label",
                  heading: "Set heading",
                }[type]
              }
            </button>
          </form>
        );
      })}
      {issues.length > 50 && <small>Showing the first 50 issues</small>}
    </>
  );
}
function replacementPlan(data, idx, all, q, value, matchCase, whole) {
  const rows = [],
    flags = matchCase ? "gu" : "giu";
  let skipped = 0;
  if (q) {
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);
    for (const [i, s] of data.entries()) {
      if (!all && idx !== i) continue;
      const locks = (s.locked || []).map(rectangle).filter(Boolean);
      const merges = (s.merges || []).map(rectangle).filter(Boolean);
      for (const [k, str] of Object.entries(s.cells)) {
        if (typeof str !== "string" || str.startsWith("=") || !str) continue;
        if (whole && str.length !== q.length) continue;
        const next = str.replace(pattern, () => value);
        if (next === str) continue;
        const y = rowNum(k) - 1,
          x = column(k);
        const rule =
          y > 0 && s.rules?.[prefix(k)]?.check
            ? s.rules[prefix(k)]
            : s.validations?.[k];
        if (
          s.pivot ||
          s.query ||
          next.startsWith("=") ||
          next.length > 32767 ||
          locks.some((r) => inside(r, x, y)) ||
          merges.some((r) => r.a !== k && inside(r, x, y)) ||
          !accepts(rule, next)
        ) {
          skipped++;
          continue;
        }
        rows.push({ i, k, str, next });
        if (rows.length === 200) return { rows, skipped };
      }
    }
  }
  return { rows, skipped };
}
export function WorkbookFind({
  data,
  results,
  idx,
  close,
  jump,
  apply,
  startReplace,
}) {
  const [replacing, mode] = useState(startReplace),
    [value, replace] = useState("");
  const [excluded, exclude] = useState<string[]>([]);
  const [query, set] = useState(""),
    [matchCase, match] = useState(false),
    [whole, exact] = useState(false),
    [all, scope] = useState(true),
    [kind, choose] = useState("Values");
  const q = React.useDeferredValue(query);
  const { rows, skipped } = useMemo(
    () =>
      replacementPlan(
        data,
        idx,
        all,
        replacing ? q : "",
        value,
        matchCase,
        whole,
      ),
    [data, idx, all, replacing, q, value, matchCase, whole],
  );
  useEffect(() => exclude([]), [rows]);
  const chosen = rows.filter((h) => !excluded.includes(h.i + ":" + h.k));
  function commit() {
    if (!chosen.length || query !== q) return;
    const next = data.slice();
    for (const { i, k, next: v } of chosen) {
      if (next[i] === data[i])
        next[i] = { ...data[i], cells: { ...data[i].cells } };
      if (v === "") delete next[i].cells[k];
      else next[i].cells[k] = v;
    }
    apply(next, chosen.length);
  }
  const hits = useMemo(() => {
    if (replacing) return [];
    if (!q) return [];
    const list = [],
      needle = matchCase ? q : q.toLowerCase();
    for (const [i, s] of data.entries()) {
      if (!all && idx !== i) continue;
      function add(k, v) {
        if (v == null) return;
        const str = String(v),
          text = matchCase ? str : str.toLowerCase();
        if (whole ? text === needle : text.includes(needle))
          list.push({ i, k, str });
      }
      if (kind === "Values") {
        for (const y of Object.keys(results[i])) {
          for (const x of Object.keys(results[i][y])) {
            const k = letter(+x) + (+y + 1);
            add(k, display(results[i][y][x], s.formats?.[k]));
            if (list.length >= 200) return list;
          }
        }
      } else
        for (const k of Object.keys(
          kind === "Notes" ? s.extras || {} : s.cells,
        )) {
          if (kind === "Notes") add(k, s.extras[k].note);
          else if (String(s.cells[k]).startsWith("=") && s.formats?.[k] !== "@")
            add(k, s.cells[k]);
          if (list.length >= 200) return list;
        }
    }
    return list;
  }, [replacing, q, all, kind, data, results, idx, matchCase, whole]);
  return (
    <div
      className="shade historyShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="dialog workbookFind"
        role="dialog"
        aria-label="Search workbook"
      >
        <header>
          <Search />
          <h2>{replacing ? "Replace text" : "Find in workbook"}</h2>
          <button className="link" onClick={() => mode(!replacing)}>
            {replacing ? "Find only" : "Replace text"}
          </button>
          <div className="grow" />
          <button title="Close search" onClick={close}>
            <X />
          </button>
        </header>
        <input
          autoFocus
          placeholder="Search workbook"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits.length && query === q) jump(hits[0]);
          }}
        />
        {replacing && (
          <input
            aria-label="Replacement text"
            placeholder="Replace with · leave blank to remove matches"
            value={value}
            onChange={(e) => replace(e.target.value)}
          />
        )}
        <div className="filters">
          {!replacing && (
            <select
              aria-label="Look in"
              value={kind}
              onChange={(e) => choose(e.target.value)}
            >
              <option>Values</option>
              <option>Formulas</option>
              <option>Notes</option>
            </select>
          )}
          {[
            ["All sheets", all, scope],
            ["Match case", matchCase, match],
            ["Whole cell", whole, exact],
          ].map(([t, v, f]: any) => (
            <label key={t}>
              <input
                type="checkbox"
                checked={v}
                onChange={(e) => f(e.target.checked)}
              />
              {t}
            </label>
          ))}
        </div>
        {replacing ? (
          <>
            <small>
              Plain text only. Formulas, numbers, locked cells and generated
              sheets stay unchanged.
            </small>
            <div className="foundCells">
              {rows.map((h) => {
                const id = h.i + ":" + h.k;
                return (
                  <label className="replaceHit" key={id}>
                    <input
                      type="checkbox"
                      checked={!excluded.includes(id)}
                      onChange={(e) =>
                        exclude(
                          e.target.checked
                            ? excluded.filter((k) => k !== id)
                            : [...excluded, id],
                        )
                      }
                    />
                    <strong>
                      {data[h.i].name} · {h.k}
                    </strong>
                    <span>
                      <del>{h.str}</del> → <ins>{h.next || "(empty)"}</ins>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="row">
              <small aria-live="polite">
                {chosen.length} selected · {skipped} skipped
                {rows.length === 200 ? " · first 200 only" : ""}
              </small>
              <div className="grow" />
              <button
                className="primary"
                disabled={!chosen.length || query !== q}
                onClick={commit}
              >
                Replace selected
              </button>
            </div>
          </>
        ) : (
          <>
            <small aria-live="polite">
              {q
                ? hits.length === 200
                  ? "Showing first 200 matches"
                  : hits.length + " matches"
                : "Enter text, a formatted value or part of a formula."}
            </small>
            <div className="foundCells">
              {hits.map((hit) => (
                <button key={hit.i + hit.k} onClick={() => jump(hit)}>
                  <strong>
                    {data[hit.i].name} · {hit.k}
                  </strong>
                  <span>{hit.str}</span>
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
