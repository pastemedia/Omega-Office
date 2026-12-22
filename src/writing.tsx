import { repeatRows } from "./tableHeaders";
import { repaint, themeValues } from "./liveTheme";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
function results(root, query, exact, whole) {
  if (!query) return [];
  const groups = [],
    walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode,
      p = node.parentElement;
    if (p.closest("sup[data-note],sup[data-endnote]")) {
      groups.push({ key: null, text: "", nodes: [] });
      continue;
    }
    const key = p.closest("p,h1,h2,h3,h4,h5,h6,li,td,th,div,blockquote,pre");
    if (groups.at(-1)?.key !== key) groups.push({ key, text: "", nodes: [] });
    const group = groups.at(-1);
    group.nodes.push({ node, offset: group.text.length });
    group.text += node.textContent;
  }
  const ranges = [];
  const regex = new RegExp(
    query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    exact ? "gu" : "giu",
  );
  for (const g of groups)
    for (const m of g.text.matchAll(regex)) {
      const range = document.createRange(),
        a = m.index,
        b = a + m[0].length;
      if (
        whole &&
        (/[\p{L}\p{M}\p{N}_]$/u.test(g.text.slice(0, a)) ||
          /^[\p{L}\p{M}\p{N}_]/u.test(g.text.slice(b)))
      )
        continue;
      const from = g.nodes.find((x) => x.offset + x.node.length > a),
        to = g.nodes.find((x) => x.offset + x.node.length >= b);
      range.setStart(from.node, a - from.offset);
      range.setEnd(to.node, b - to.offset);
      ranges.push(range);
    }
  return ranges;
}
export function Writing({ el, cmd, sync, range, notice, data, mode, set }) {
  const [host, mount] = useState<Element | null>(null);
  React.useLayoutEffect(
    () => mount(document.querySelector(".dochead .wrSearch")),
    [],
  );
  const [query, find] = useState(""),
    [replacement, edit] = useState(""),
    [exact, toggle] = useState(false),
    [whole, wholeWords] = useState(false),
    [url, link] = useState(""),
    [index, step] = useState(0);
  useEffect(() => {
    function key(e) {
      if (!e.altKey && e.ctrlKey && ["f", "h"].includes(e.key)) {
        e.preventDefault();
        set("Find");
        document.querySelector<HTMLInputElement>(".wordfind")?.select();
      }
      if (e.key === "Escape") set("");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function search(action) {
    const matches = results(el.current, query, exact, whole);
    if (!matches.length) return notice("No matches");
    const i =
      action === "Previous"
        ? (index ? index - 2 + matches.length : matches.length - 1) %
          matches.length
        : index % matches.length;
    if (action === "Next" || action === "Previous") {
      const r = matches[i];
      el.current.focus();
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      range.current = r.cloneRange();
      r.startContainer.parentElement.scrollIntoView({ block: "center" });
      step(i + 1);
      notice(i + 1 + " of " + matches.length);
      return;
    }
    const targets =
      action === "Replace all"
        ? matches
        : [matches[Math.max(0, index - 1) % matches.length]];
    const count = targets.length;
    for (const r of targets.reverse()) {
      r.deleteContents();
      r.insertNode(document.createTextNode(replacement));
    }
    sync();
    step(0);
    notice("Replaced " + count);
  }
  const [size, hover] = useState([3, 3]);
  function insertTable(x, y) {
    cmd(
      "insertHTML",
      '<table style="width:100%;border-collapse:collapse">' +
        ("<tr>" + "<td>Cell</td>".repeat(x) + "</tr>").repeat(y) +
        "</table><p><br></p>",
    );
    set("");
  }
  const [edge, setEdge] = useState("all"),
    [line, setLine] = useState("solid"),
    [ink, setInk] = useState("#395579"),
    [weight, setWeight] = useState(1);
  function table(action, value?) {
    const n = range.current?.startContainer;
    const cell = (n?.nodeType === 1 ? n : n?.parentElement)?.closest("td,th");
    if (!cell || !el.current.contains(cell))
      return notice("Click inside the table first");
    const row = cell.parentElement,
      t = row.closest("table");
    if (action === "Apply cell border") {
      const sides =
        edge === "all" ? ["top", "right", "bottom", "left"] : [edge];
      for (const side of sides)
        cell.style.setProperty(
          "border-" + side,
          line === "none" ? "none" : weight + "pt " + line + " " + ink,
        );
    } else if (action === "Nested table") {
      cell.insertAdjacentHTML(
        "beforeend",
        '<table border="1" style="width:100%"><tbody><tr><td>Cell</td><td>Cell</td></tr><tr><td>Cell</td><td>Cell</td></tr></tbody></table><p><br></p>',
      );
    } else if (action === "Remove formula") {
      delete cell.dataset.calc;
      cell.removeAttribute("title");
    } else if (/^(Sum|Average|Min|Max|Count) (above|left)$/.test(action)) {
      if (!cell.dataset.calc && !["", "Cell"].includes(cell.textContent.trim()))
        return notice("Choose an empty result cell");
      cell.dataset.calc = action;
      cell.title = action;
    } else if (action === "Border weight") {
      for (const r of t.rows)
        for (const c of r.cells) {
          c.style.borderStyle = "solid";
          c.style.borderWidth = Math.min(8, Math.max(1, +value)) + "px";
        }
    } else if (action === "Merge right") {
      const next = cell.nextElementSibling;
      if (!next || next.rowSpan !== 1 || cell.rowSpan !== 1)
        return notice("Choose adjacent cells in the same row");
      cell.colSpan += next.colSpan;
      cell.append(document.createElement("br"), ...Array.from(next.childNodes));
      next.remove();
    } else if (action === "Split cell") {
      if (cell.colSpan < 2) return notice("Select a merged cell");
      while (cell.colSpan > 1) {
        cell.colSpan--;
        row.insertCell(cell.cellIndex + 1).innerHTML = "<br>";
      }
    } else if (action === "Theme table") {
      t.dataset.gridDesign = JSON.stringify({
        first: true,
        rows: true,
        fills: { firstRow: "accent1:80:", band1Horz: "accent1:24:" },
      });
    } else if (action === "Reset cell fill") {
      delete cell.dataset.fixedFill;
      delete cell.dataset.themeFill;
      cell.style.backgroundColor = "";
    } else if (action === "Banded rows") {
      delete t.dataset.gridDesign;
      for (const row of t.rows)
        for (const c of row.cells) {
          delete c.dataset.fixedFill;
          delete c.dataset.themeFill;
        }
      for (const r of t.rows)
        for (const c of r.cells)
          c.style.backgroundColor = !r.rowIndex
            ? "#c9dff9"
            : r.rowIndex % 2
              ? "#ffffff"
              : "#edf4fe";
    } else if (action === "Keep row together") {
      if (row.dataset.keepRow === "yes") {
        delete row.dataset.keepRow;
        notice("Long rows may continue on the next page.");
      } else {
        row.dataset.keepRow = "yes";
        notice("Row kept together.");
      }
    } else if (
      [
        "Repeat header",
        "Repeat through this row",
        "Clear repeating headers",
      ].includes(action)
    ) {
      const count =
        action === "Repeat through this row"
          ? row.rowIndex + 1
          : action === "Clear repeating headers" ||
              t.rows[0].dataset.repeat === "yes"
            ? 0
            : 1;
      try {
        repeatRows(t, count);
      } catch (e) {
        return notice(e.message);
      }
      notice(
        count
          ? "Repeating " +
              count +
              " header row" +
              (count === 1 ? "" : "s") +
              "."
          : "Repeating headers cleared.",
      );
    } else if (action === "Cell fill") {
      cell.dataset.fixedFill = "yes";
      delete cell.dataset.themeFill;
      cell.style.backgroundColor = value;
    } else if (action === "Border")
      for (const r of t.rows)
        for (const c of r.cells) c.style.border = "1px solid " + value;
    else if (action === "Row height") {
      row.style.height = value + "px";
      delete row.dataset.exactHeight;
    } else if (action === "Column width")
      for (const r of t.rows) {
        if (r.cells[cell.cellIndex])
          r.cells[cell.cellIndex].style.width = value + "px";
      }
    else if (
      [...t.rows].some(
        (r) =>
          [...r.cells].some((c) => c.colSpan !== 1 || c.rowSpan !== 1) ||
          r.cells.length !== row.cells.length,
      )
    )
      return notice("Choose a rectangular table without merged cells");
    if (action === "Add row") {
      const r = t.insertRow(row.rowIndex + 1);
      if (r.parentElement === t.tHead) r.dataset.repeat = "yes";
      for (const c of row.cells) r.insertCell().innerHTML = "<br>";
    }
    if (action === "Add column")
      for (const r of t.rows)
        r.insertCell(cell.cellIndex + 1).innerHTML = "<br>";
    if (action === "Delete row" && t.rows.length > 1) row.remove();
    if (action === "Delete column" && row.cells.length > 1) {
      const k = cell.cellIndex;
      for (const r of t.rows) r.deleteCell(k);
    }
    repaint(t, themeValues(data.wordTheme));
    sync();
  }
  return (
    <>
      {host &&
        createPortal(
          <form
            onSubmit={(e) => {
              e.preventDefault();
              search("Next");
            }}
          >
            <Search />
            <input
              aria-label="Search document"
              placeholder="Search document"
              value={query}
              onChange={(e) => {
                find(e.target.value);
                step(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  find("");
                  step(0);
                  el.current.focus();
                }
              }}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear document search"
                onClick={() => {
                  find("");
                  step(0);
                }}
              >
                <X />
              </button>
            )}
          </form>,
          host,
        )}
      {mode && (
        <div className="tools extraTools">
          {mode === "Find" ? (
            <>
              <input
                autoFocus
                className="wordfind"
                placeholder="Find text"
                value={query}
                onChange={(e) => {
                  find(e.target.value);
                  step(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter")
                    search(e.shiftKey ? "Previous" : "Next");
                }}
              />
              <input
                placeholder="Replace with"
                value={replacement}
                onChange={(e) => edit(e.target.value)}
              />
              <label>
                <input
                  type="checkbox"
                  checked={exact}
                  onChange={(e) => {
                    toggle(e.target.checked);
                    step(0);
                  }}
                />
                Match case
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={whole}
                  onChange={(e) => {
                    wholeWords(e.target.checked);
                    step(0);
                  }}
                />
                Whole words
              </label>
              {["Previous", "Next", "Replace", "Replace all"].map((a) => (
                <button key={a} onClick={() => search(a)}>
                  {a}
                </button>
              ))}
            </>
          ) : mode === "Link" ? (
            <>
              <input
                autoFocus
                placeholder="https://example.com"
                value={url}
                onChange={(e) => link(e.target.value)}
              />
              <button
                onClick={() => {
                  if (!/^(https?:\/\/|mailto:)\S+$/i.test(url))
                    return notice("Use an HTTP, HTTPS or email link");
                  if (!range.current || range.current.collapsed)
                    return notice("Select the link text first");
                  cmd("createLink", url);
                  set("");
                }}
              >
                Apply link
              </button>
              <button
                onClick={() => {
                  cmd("unlink");
                  set("");
                }}
              >
                Remove link
              </button>
            </>
          ) : (
            <>
              <details className="tableChooser">
                <summary>
                  Insert {size[0]} × {size[1]}
                </summary>
                <div>
                  {Array.from({ length: 64 }, (_, i) => {
                    const x = (i % 8) + 1,
                      y = Math.floor(i / 8) + 1;
                    return (
                      <button
                        key={i}
                        title={x + " columns by " + y + " rows"}
                        className={x <= size[0] && y <= size[1] ? "chosen" : ""}
                        onMouseEnter={() => hover([x, y])}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertTable(x, y)}
                      />
                    );
                  })}
                </div>
              </details>
              {[
                "Add row",
                "Add column",
                "Delete row",
                "Delete column",
                "Merge right",
                "Split cell",
                "Banded rows",
                "Theme table",
                "Reset cell fill",
                "Repeat header",
                "Repeat through this row",
                "Clear repeating headers",
                "Keep row together",
                "Sum above",
                "Sum left",
                "Average above",
                "Min above",
                "Max above",
                "Count above",
                "Remove formula",
                "Nested table",
              ].map((a) => (
                <button key={a} onClick={() => table(a)}>
                  {a}
                </button>
              ))}
              <details>
                <summary>Cell borders</summary>
                <label>
                  Edge
                  <select
                    aria-label="Cell edge"
                    value={edge}
                    onChange={(e) => setEdge(e.target.value)}
                  >
                    {["all", "top", "right", "bottom", "left"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Line
                  <select
                    aria-label="Cell line"
                    value={line}
                    onChange={(e) => setLine(e.target.value)}
                  >
                    {["solid", "double", "dashed", "dotted", "none"].map(
                      (k) => (
                        <option key={k}>{k}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Points
                  <input
                    type="number"
                    min={0.25}
                    max={12}
                    step={0.25}
                    value={weight}
                    onChange={(e) =>
                      setWeight(Math.max(0.25, Math.min(12, +e.target.value)))
                    }
                  />
                </label>
                <label>
                  Ink
                  <input
                    type="color"
                    value={ink}
                    onChange={(e) => setInk(e.target.value)}
                  />
                </label>
                <button onClick={() => table("Apply cell border")}>
                  Apply cell border
                </button>
              </details>
              {[
                "Cell fill",
                "Border",
                "Row height",
                "Column width",
                "Border weight",
              ].map((k, i) => (
                <label key={k}>
                  {k}
                  <input
                    aria-label={k}
                    type={i < 2 ? "color" : "number"}
                    min={i === 4 ? 1 : 10}
                    max={i === 4 ? 8 : 600}
                    style={{ width: i < 2 ? 32 : 58 }}
                    onChange={(e) => table(k, e.target.value)}
                  />
                </label>
              ))}
            </>
          )}
          <button title="Close tools" onClick={() => set("")}>
            <X />
          </button>
        </div>
      )}
    </>
  );
}
