import React, { useState, useLayoutEffect, useRef, useMemo } from "react";
import {
  ArrowUpLeft,
  ArrowDownRight,
  Unlink,
  Eye,
  AlertTriangle,
  Plus,
  X,
} from "lucide-react";
import { column, rowNum } from "./coordinates";
import { keyAt } from "./workbookTools";

export function AuditButtons({ action, setAudit, audit }) {
  return (
    <>
      <div className="srStack">
        {action(
          ArrowUpLeft,
          "Trace precedents",
          () => setAudit("Precedents"),
          false,
          audit === "Precedents",
        )}
        {action(
          ArrowDownRight,
          "Trace dependents",
          () => setAudit("Dependents"),
          false,
          audit === "Dependents",
        )}
        {action(Unlink, "Remove arrows", () => setAudit(""))}
      </div>
      {action(
        Eye,
        "Watch window",
        () => setAudit("Watch"),
        false,
        audit === "Watch",
      )}
      {action(
        AlertTriangle,
        "Error checking",
        () => setAudit("Errors"),
        false,
        audit === "Errors",
      )}
    </>
  );
}
function Arrows({ box, cell, links, idx, reverse }) {
  const svg = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const grid = box.current,
      layer = svg.current;
    let frame = 0;
    const render = () => {
      const rect = grid.getBoundingClientRect();
      Object.assign(layer.style, {
        left: rect.left + "px",
        top: rect.top + "px",
        width: grid.clientWidth + "px",
        height: grid.clientHeight + "px",
      });
      const point = (k) => {
        const n = grid.querySelector('td[data-cell="' + k + '"]');
        if (!n) return;
        const r = n.getBoundingClientRect();
        return [
          r.left - rect.left + r.width / 2,
          r.top - rect.top + r.height / 2,
        ];
      };
      const origin = point(cell);
      layer.querySelectorAll("line").forEach((l, i) => {
        const other = links[i].i === idx && point(links[i].k);
        if (!origin || !other) {
          l.style.display = "none";
          return;
        }
        l.style.display = "";
        const [a, b] = reverse ? [origin, other] : [other, origin];
        ["x1", "y1", "x2", "y2"].forEach((k, j) =>
          l.setAttribute(k, String([...a, ...b][j])),
        );
      });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(render);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(grid);
    observer.observe(grid.querySelector("table"));
    grid.addEventListener("scroll", schedule);
    render();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      grid.removeEventListener("scroll", schedule);
    };
  }, [links, cell, idx, reverse]);
  return (
    <svg className="auditLayer" ref={svg} aria-hidden="true">
      <defs>
        <marker
          id="traceTip"
          markerWidth={6}
          markerHeight={6}
          refX={5}
          refY={3}
          orient="auto"
        >
          <path d="M0 0L6 3L0 6z" fill="#146ed8" />
        </marker>
      </defs>
      {links.slice(0, 40).map((_, i) => (
        <line
          key={i}
          stroke="#146ed8"
          strokeWidth={2}
          markerEnd="url(#traceTip)"
        />
      ))}
    </svg>
  );
}
export function AuditPane({
  audit,
  setAudit,
  box,
  engine,
  idx,
  data,
  cell,
  calculated,
  jump,
}) {
  const [watch, set] = useState([]);
  const links = useMemo(() => {
    if (audit === "Statistics")
      return data.map((s, i) => {
        let cells = 0,
          formulas = 0;
        for (const key in s.cells) {
          const v = s.cells[key];
          if (v == null || v === "") continue;
          cells++;
          if (String(v).startsWith("=")) formulas++;
        }
        const notes = Object.keys(s.extras || {}).filter(
          (k) => s.extras[k]?.note,
        ).length;
        return {
          i,
          k: "A1",
          detail: [
            cells + " filled cells",
            formulas + " formulas",
            notes + " notes",
            (s.pictures?.length || 0) + " pictures",
            (s.tables?.length || 0) + " tables",
          ].join(" · "),
        };
      });
    if (audit === "Accessibility")
      return data.flatMap((s, i) => [
        ...(s.pictures || []).flatMap((pic, n) =>
          pic.alt?.trim()
            ? []
            : [
                {
                  i,
                  k: pic.key,
                  detail:
                    "Picture " +
                    (n + 1) +
                    " needs alt text. Add a description in Page Layout → Arrange.",
                },
              ],
        ),
        ...(s.merges || []).map((ref) => ({
          i,
          k: ref.split(":")[0],
          ref,
          detail:
            "Merged cells can make navigation difficult. Consider unmerging.",
        })),
      ]);
    if (audit === "Notes")
      return data.flatMap((s, i) =>
        Object.keys(s.extras || {})
          .filter((k) => s.extras[k]?.note)
          .map((k) => ({ i, k })),
      );
    if (audit === "Watch")
      return watch.flatMap(({ name, k }) => {
        const i = data.findIndex((s) => s.name === name);
        return i < 0 ? [] : [{ i, k }];
      });
    if (audit === "Errors") {
      const entries = [];
      for (const [i, s] of data.entries())
        for (const k of Object.keys(s.cells)) {
          if (
            String(s.cells[k]).startsWith("=") &&
            /^#(DIV\/0!|NAME\?|REF!|VALUE!|N\/A|NUM!|NULL!|SPILL!|CYCLE!|ERROR!|CALC!)/.test(
              String(calculated[i][rowNum(k) - 1]?.[column(k)]),
            )
          )
            entries.push({ i, k });
          if (entries.length >= 100) return entries;
        }
      return entries;
    }
    if (!audit) return [];
    return engine.trace(idx, cell, audit === "Dependents");
  }, [audit, idx, cell, data, watch, calculated]);
  if (!audit) return null;
  const tracing = ["Precedents", "Dependents"].includes(audit);
  const name = data[idx].name;
  return (
    <>
      {tracing && (
        <Arrows
          {...{ links, cell, box, idx }}
          reverse={audit === "Dependents"}
        />
      )}
      <aside
        className="auditPane panel"
        aria-label={
          ["Statistics", "Notes", "Accessibility"].includes(audit)
            ? audit
            : "Formula inspection"
        }
      >
        <div className="row">
          <b>
            {audit}
            {tracing ? " · " + cell : ""}
          </b>
          <div className="grow" />
          <button title="Close audit" onClick={() => setAudit("")}>
            <X />
          </button>
        </div>
        {audit === "Watch" && (
          <button
            disabled={watch.some((w) => w.name === name && w.k === cell)}
            onClick={() => set([...watch, { name, k: cell }])}
          >
            <Plus />
            Watch {cell}
          </button>
        )}
        {audit === "Accessibility" && (
          <small>
            Checks pictures for missing descriptions and flags merged cells.
          </small>
        )}
        {!links.length && (
          <small>
            {audit === "Watch"
              ? "Select a cell and add it to watch its calculated value."
              : "No matching cells found."}
          </small>
        )}
        {links.map(({ i, k, ref, detail }, n) => (
          <div key={n} className="row">
            <button
              className="auditLink"
              onClick={() => jump({ i, k: ref || k })}
            >
              <b>
                {data[i].name}!{ref || k}
              </b>
              {detail ? (
                <span>{detail}</span>
              ) : audit === "Notes" ? (
                <span
                  style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {[data[i].extras[k].author, data[i].extras[k].note]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : (
                !ref && (
                  <>
                    <span>{String(data[i].cells[k] ?? "")}</span>
                    <strong>
                      {String(calculated[i][rowNum(k) - 1]?.[column(k)] ?? "")}
                    </strong>
                  </>
                )
              )}
            </button>
            {audit === "Watch" && (
              <button
                title={"Remove " + k}
                onClick={() =>
                  set(watch.filter((w) => w.name !== data[i].name || w.k !== k))
                }
              >
                <X />
              </button>
            )}
          </div>
        ))}
        {links.length === 100 && <small>Showing up to 100 matches.</small>}
      </aside>
    </>
  );
}
