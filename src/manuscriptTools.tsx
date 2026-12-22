import { runningParts, sectionFields } from "./folio";
import { columnRoom } from "./pagination";
import { ColumnWidths } from "./columnWidths";
import React, { useState } from "react";
export function equation(kind, a, b) {
  const span = document.createElement("span");
  span.dataset.equation = kind;
  span.dataset.base = a;
  span.dataset.arg = b;
  span.setAttribute("contenteditable", "false");
  span.setAttribute("aria-label", kind + " " + a + " " + b);
  function piece(t, text) {
    const n = document.createElement(t);
    n.textContent = text;
    span.append(n);
  }
  if (kind === "Fraction") {
    piece("span", a);
    piece("span", b);
  } else if (kind === "Root") {
    if (b) piece("sup", b);
    span.append("√");
    piece("span", a);
  } else {
    span.append(a);
    if (kind !== "Expression") piece(kind === "Power" ? "sup" : "sub", b);
  }
  return span;
}
export function SectionTools({ el, sync, paragraph, notice, data }) {
  const [cols, setCols] = useState(2),
    [land, turn] = useState(false),
    [space, inset] = useState(18),
    [widths, setWidths] = useState(undefined),
    [gap, setGap] = useState(data.columnGapTwips ?? 390),
    [separator, setSeparator] = useState(!!data.columnSeparator),
    [binding, setBinding] = useState(data.gutterTwips ?? 0),
    [restart, start] = useState(""),
    [format, numbering] = useState("decimal"),
    [running, setRunning] = useState(""),
    [kind, choose] = useState("Next page");
  const breaks = Array.from<HTMLElement>(
    el.current.querySelectorAll("hr[data-section]"),
  );
  let inherited = data;
  const previous = breaks.map((hr) => {
    const before = inherited;
    inherited = sectionFields(inherited, hr.dataset);
    return before;
  });
  function insert() {
    try {
      const p = paragraph();
      if (
        p.parentElement !== el.current ||
        p.nextElementSibling?.hasAttribute("data-section")
      )
        throw Error("Click a top-level paragraph without a break after it.");
      const hr = document.createElement("hr");
      hr.dataset.section = kind;
      hr.dataset.cols = String(cols);
      if (widths) hr.dataset.coltracks = JSON.stringify(widths);
      else delete hr.dataset.coltracks;
      hr.dataset.colgap = String(gap);
      hr.dataset.colsep = String(separator);
      hr.dataset.land = String(land);
      hr.dataset.margin = String(space);
      hr.dataset.twipsgutter = String(binding);
      if (restart !== "") hr.dataset.restart = restart;
      hr.dataset.numberFormat = format;
      if (running) hr.dataset.running = running;
      hr.title =
        kind +
        " · " +
        cols +
        " column(s) · " +
        (land ? "Landscape" : "Portrait");
      p.after(hr);
      if (!hr.nextSibling) {
        const after = document.createElement("p");
        after.append(document.createElement("br"));
        hr.after(after);
      }
      sync();
    } catch (e) {
      notice(e.message);
    }
  }
  return (
    <>
      <h3>New section after paragraph</h3>
      <label>
        Break
        <select value={kind} onChange={(e) => choose(e.target.value)}>
          {["Next page", "Continuous", "Odd page", "Even page"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Columns
        <select
          aria-label="Section columns"
          value={cols}
          onChange={(e) => {
            setWidths(undefined);
            setCols(+e.target.value);
          }}
        >
          {[1, 2, 3].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {cols > 1 && (
        <>
          <ColumnWidths
            value={widths}
            count={cols}
            gap={gap}
            available={Math.round(
              (data.paper === "Letter"
                ? land
                  ? 15840
                  : 12240
                : land
                  ? 16838
                  : 11906) -
                Math.round((2 * space * 1440) / 25.4) -
                binding,
            )}
            change={setWidths}
            prefix="Section "
          />
          {!widths && (
            <label>
              Section column gap (pt)
              <input
                type="number"
                min={0}
                max={720}
                step={0.05}
                value={gap / 20}
                onChange={(e) =>
                  setGap(
                    Math.round(
                      Math.min(720, Math.max(0, +e.target.value)) * 20,
                    ),
                  )
                }
              />
            </label>
          )}
          <label>
            Section column separator
            <input
              type="checkbox"
              checked={separator}
              onChange={(e) => setSeparator(e.target.checked)}
            />
          </label>
        </>
      )}
      <label>
        Landscape
        <input
          type="checkbox"
          checked={land}
          onChange={(e) => turn(e.target.checked)}
        />
      </label>
      <label>
        Margins (mm)
        <input
          type="number"
          min="5"
          max="45"
          value={space}
          onChange={(e) => inset(+e.target.value)}
        />
      </label>
      <label>
        Section gutter (mm)
        <input
          type="number"
          min={0}
          max={254}
          step={0.01}
          value={Number(((binding * 25.4) / 1440).toFixed(2))}
          onChange={(e) =>
            setBinding(
              Math.round(
                (Math.max(0, Math.min(254, +e.target.value)) * 1440) / 25.4,
              ),
            )
          }
        />
      </label>
      <label>
        Restart numbering
        <input
          aria-label="Section start number"
          placeholder="Continue"
          type="number"
          min="0"
          max="32767"
          value={restart}
          onChange={(e) => start(e.target.value)}
        />
      </label>
      <select
        aria-label="Section numbering"
        value={format}
        onChange={(e) => numbering(e.target.value)}
      >
        {[
          "decimal",
          "lowerRoman",
          "upperRoman",
          "lowerLetter",
          "upperLetter",
        ].map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <input
        aria-label="Section header"
        placeholder="Section header"
        value={running}
        onChange={(e) => setRunning(e.target.value)}
      />
      <button
        className="primary"
        disabled={
          space < 5 ||
          space > 45 ||
          (restart !== "" && (!/^\d+$/.test(restart) || +restart > 32767))
        }
        onClick={insert}
      >
        Insert section break
      </button>
      <small>
        These settings apply to DOCX and new PDF pages. The editor scrolls
        continuously. Word may start a new page when orientation changes.
      </small>
      {breaks.map((hr, i) => (
        <React.Fragment key={i}>
          <details>
            <summary>Section {i + 2} headers and footers</summary>
            <label>
              Different first page
              <input
                type="checkbox"
                aria-label={"Section " + (i + 2) + " different first page"}
                checked={hr.dataset.titlePage === "true"}
                onChange={(e) => {
                  if (e.target.checked) hr.dataset.titlePage = "true";
                  else delete hr.dataset.titlePage;
                  sync();
                }}
              />
            </label>
            {hr.dataset.titlePage === "true" && (
              <small>
                Use Book layout for exact placement of opening page numbers.
                Continuous sections may share a page.
              </small>
            )}
            {runningParts.map(([name, key, caption, numbers, total, local]) => {
              if (name.startsWith("first") && hr.dataset.titlePage !== "true")
                return null;
              if (name.startsWith("even") && !data.evenAndOddHeaders)
                return null;
              const title = "Section " + (i + 2) + " " + caption;
              const ds = hr.dataset;
              const linked = ds[key] === undefined;
              const prior = previous[i];
              return (
                <div key={key}>
                  <label>
                    {caption} · Link to previous
                    <input
                      type="checkbox"
                      aria-label={title + " link to previous"}
                      checked={linked}
                      onChange={(e) => {
                        for (const prop of [key, numbers, total, local]) {
                          if (!prop) continue;
                          if (e.target.checked) delete ds[prop];
                          else
                            ds[prop] =
                              prop === key
                                ? (prior[name] ?? "")
                                : String(!!prior[prop]);
                        }
                        sync();
                      }}
                    />
                  </label>
                  <input
                    aria-label={title}
                    disabled={linked}
                    placeholder={caption}
                    value={linked ? (prior[name] ?? "") : ds[key]}
                    onChange={(e) => {
                      ds[key] = e.target.value;
                      sync();
                    }}
                  />
                  {numbers && !linked && (
                    <>
                      <label>
                        Page numbers
                        <input
                          type="checkbox"
                          aria-label={title + " page numbers"}
                          checked={ds[numbers] === "true"}
                          onChange={(e) => {
                            ds[numbers] = String(e.target.checked);
                            if (!e.target.checked)
                              ds[total] = ds[local] = "false";
                            sync();
                          }}
                        />
                      </label>
                      <label>
                        Include page count
                        <input
                          type="checkbox"
                          aria-label={title + " page count"}
                          checked={ds[total] === "true"}
                          onChange={(e) => {
                            ds[total] = String(e.target.checked);
                            if (e.target.checked) ds[numbers] = "true";
                            sync();
                          }}
                        />
                      </label>
                      <label>
                        Include section page count
                        <input
                          type="checkbox"
                          aria-label={title + " section page count"}
                          checked={ds[local] === "true"}
                          onChange={(e) => {
                            ds[local] = String(e.target.checked);
                            if (e.target.checked) ds[numbers] = "true";
                            sync();
                          }}
                        />
                      </label>
                      {ds[local] === "true" && (
                        <small>
                          Use desktop PDF export or Book layout for section counts.
                        </small>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </details>
          {+hr.dataset.cols > 1 && (
            <details>
              <summary>Section {i + 2} column widths</summary>
              <ColumnWidths
                prefix={"Section " + (i + 2) + " "}
                value={hr.dataset.coltracks}
                gap={hr.dataset.colgap}
                count={+hr.dataset.cols}
                available={columnRoom(data, hr)}
                change={(value) => {
                  if (value) hr.dataset.coltracks = JSON.stringify(value);
                  else delete hr.dataset.coltracks;
                  sync();
                }}
              />
            </details>
          )}
          <div className="flowRow">
            <button onClick={() => hr.scrollIntoView({ block: "center" })}>
              {i + 2} · {hr.dataset.section} · {hr.dataset.cols} col ·{" "}
              {hr.dataset.land === "true" ? "Landscape" : "Portrait"} ·{" "}
              {hr.dataset.margin} mm · Gutter{" "}
              {Number(
                (((Number(hr.dataset.twipsgutter) || 0) * 25.4) / 1440).toFixed(
                  2,
                ),
              )}{" "}
              mm
            </button>
            <button
              onClick={() => {
                hr.dataset.cols = String(cols);
                if (widths) hr.dataset.coltracks = JSON.stringify(widths);
                else delete hr.dataset.coltracks;
                hr.dataset.colgap = String(gap);
                hr.dataset.colsep = String(separator);
                hr.dataset.land = String(land);
                hr.dataset.margin = String(space);
                for (const side of ["left", "right", "top", "bottom"])
                  delete hr.dataset["twips" + side];
                hr.dataset.twipsgutter = String(binding);
                hr.dataset.section = kind;
                if (running) hr.dataset.running = running;
                hr.dataset.restart = restart;
                hr.dataset.numberFormat = format;
                sync();
              }}
            >
              Apply settings
            </button>
            <button
              onClick={() => {
                hr.remove();
                sync();
              }}
            >
              Remove
            </button>
          </div>
        </React.Fragment>
      ))}
    </>
  );
}
export function Equations({ el, cmd, range, sync, notice, data }) {
  const [kind, set] = useState("Fraction"),
    [a, base] = useState("x + 1"),
    [b, arg] = useState("2"),
    [current, edit] = useState(null);
  const list = Array.from<HTMLElement>(
    el.current.querySelectorAll("span[data-equation]"),
  );
  const existing = list.includes(current);
  function apply() {
    const node = equation(kind, a, kind === "Expression" ? "" : b);
    if (existing) {
      current.replaceWith(node);
      sync();
      edit(null);
      return;
    }
    if (!range.current || !el.current.contains(range.current.startContainer))
      return notice("Click in the document before inserting an equation.");
    cmd("insertHTML", node.outerHTML + "&nbsp;");
  }
  return (
    <>
      <h3>Equation editor</h3>
      <select
        aria-label="Equation type"
        value={kind}
        onChange={(e) => set(e.target.value)}
      >
        {["Expression", "Fraction", "Power", "Subscript", "Root"].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <div
        className="mathPreview"
        dangerouslySetInnerHTML={{ __html: equation(kind, a, b).outerHTML }}
      />
      <label>
        {kind === "Fraction" ? "Numerator" : "Expression"}
        <input
          aria-label="Equation base"
          value={a}
          onChange={(e) => base(e.target.value)}
        />
      </label>
      {kind !== "Expression" && (
        <label>
          {
            {
              Fraction: "Denominator",
              Power: "Exponent",
              Subscript: "Index",
              Root: "Degree (optional)",
            }[kind]
          }
          <input
            aria-label="Equation argument"
            value={b}
            onChange={(e) => arg(e.target.value)}
          />
        </label>
      )}
      <div className="symbols">
        {Array.from("±×÷≤≥≠≈∞πθαβΣ∫∂∆").map((c) => (
          <button key={c} onClick={() => base(a + c)}>
            {c}
          </button>
        ))}
      </div>
      <button
        className="primary"
        disabled={
          !a.trim() || (!["Root", "Expression"].includes(kind) && !b.trim())
        }
        onClick={apply}
      >
        {existing ? "Update equation" : "Insert equation"}
      </button>
      {existing && <button onClick={() => edit(null)}>Cancel edit</button>}
      <small>
        Choose an existing expression to edit it. Each template becomes a Word
        math object.
      </small>
      {list.map((n, i) => (
        <button
          key={i}
          onClick={() => {
            edit(n);
            set(n.dataset.equation);
            base(n.dataset.base);
            arg(n.dataset.arg);
            n.scrollIntoView({ block: "center" });
          }}
        >
          {n.dataset.equation} · {n.dataset.base} {n.dataset.arg}
        </button>
      ))}
    </>
  );
}
export function Grammar({ el, sync }) {
  const [ignored, ignore] = useState([]);
  const problems = [];
  const rules = [
    [/\b([a-z]+)\s+\1\b/gi, "Repeated word", (m) => m[1]],
    [
      /\b(he|she|it)\s+(are|have|do|were)\b/gi,
      "Check subject agreement",
      (m) =>
        m[1] +
        " " +
        { are: "is", have: "has", do: "does", were: "was" }[m[2].toLowerCase()],
    ],
    [
      /\b(they|we|you)\s+(is|has|does|was)\b/gi,
      "Check subject agreement",
      (m) =>
        m[1] +
        " " +
        { is: "are", has: "have", does: "do", was: "were" }[m[2].toLowerCase()],
    ],
    [
      /\b(could|would|should|might|must) of\b/gi,
      "Use an auxiliary verb",
      (m) => m[1] + " have",
    ],
    [
      /\b(a) (apple|orange|umbrella|example|error|hour|idea|issue|event)\b/gi,
      "Check the article",
      (m) => m[1] + "n " + m[2],
    ],
    [/\bi\b/g, "Capitalise the pronoun", () => "I"],
    [/[ \t]+[,.!?;]/g, "Extra space before punctuation", (m) => m[0].trim()],
    [
      /[a-z][.!?] [a-z]/g,
      "Sentence capitalisation",
      (m) => m[0].slice(0, -1) + m[0].slice(-1).toUpperCase(),
    ],
  ] as const;
  const walker = document.createTreeWalker(el.current, NodeFilter.SHOW_TEXT);
  while (walker.nextNode() && problems.length < 80) {
    const n = walker.currentNode as Text;
    if (
      n.parentElement.closest(
        "pre,code,a,[data-equation],[data-merge],[data-ref],[data-caption]",
      )
    )
      continue;
    for (const [pattern, reason, correct] of rules)
      for (const m of n.data.matchAll(pattern)) {
        const id = reason + "|" + m[0];
        if (!ignored.includes(id))
          problems.push({
            id,
            n,
            reason,
            from: m[0],
            to: correct(m),
            pos: m.index,
          });
        if (problems.length >= 80) break;
      }
  }
  return (
    <>
      <h3>English grammar · {problems.length}</h3>
      <small>
        Offline rules for common patterns within text runs. Check context before
        applying. Ignore hides matching suggestions during this session.
      </small>
      {!problems.length && <p>No suggestions from these rules.</p>}
      {problems.map(({ n, id, reason, from, to, pos }, i) => (
        <div className="accessIssue" key={i}>
          <small>{reason}</small>
          <button
            onClick={() => {
              n.parentElement.scrollIntoView({ block: "center" });
              getSelection().setBaseAndExtent(n, pos, n, pos + from.length);
            }}
          >
            <del>{from}</del> → <b>{to}</b>
          </button>
          <div className="row">
            <button
              className="chosen"
              onClick={() => {
                if (
                  n.isConnected &&
                  n.data.slice(pos, pos + from.length) === from
                ) {
                  n.replaceData(pos, from.length, to);
                  sync();
                }
              }}
            >
              Apply fix
            </button>
            <button onClick={() => ignore([...ignored, id])}>Ignore</button>
          </div>
        </div>
      ))}
    </>
  );
}
