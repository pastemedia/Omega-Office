import React, { useState } from "react";
import { address, createEngine, populate } from "./engine";
import { each, editing, keyAt, setChecked, checkRange } from "./workbookTools";
import { rectangle, intersects } from "./ranges";
import { column, rowNum } from "./coordinates";

function single(v) {
  const r = rectangle(v);
  if (!r || r.size !== 1)
    throw Error("Enter a single cell address, such as B2");
  return r;
}
function writable(s, r) {
  if (s.query || s.pivot) throw Error("Edit the source worksheet instead");
  editing(s, r);
}
function solve(data, idx, output, input, goal) {
  const s = data[idx],
    result = single(output).a,
    variable = single(input);
  writable(s, variable);
  const initial = s.cells[variable.a];
  if (!Number.isFinite(initial) || s.formats?.[variable.a] === "@")
    throw Error("Change a cell containing a number");
  if (!String(s.cells[result]).startsWith("=") || s.formats?.[result] === "@")
    throw Error("Set a cell containing a formula");
  if (!goal.trim() || !Number.isFinite(+goal))
    throw Error("Enter a numeric target");
  const h = createEngine(data);
  try {
    populate(h, data, [], undefined, true);
    function evaluate(x) {
      if (!Number.isFinite(x)) throw Error("No finite solution found");
      h.setCellContents(address(idx, variable.a), x);
      const n = h.getCellValue(address(idx, result));
      if (typeof n !== "number" || !Number.isFinite(n))
        throw Error("Formula must return a number throughout the search");
      return n;
    }
    const tolerance = 1e-9 * Math.max(1, Math.abs(+goal));
    let x = initial,
      y = evaluate(x),
      lastX = x,
      lastY = y;
    for (let i = 0; i < 60; i++) {
      if (Math.abs(y - goal) <= tolerance) {
        const cells = { ...s.cells };
        setChecked(s, cells, variable.a, x);
        return { x, y, cells };
      }
      if (i > 0 && lastY === y) break;
      const next =
        i === 0
          ? x + Math.max(1, Math.abs(x) * 0.01)
          : x - ((y - goal) * (x - lastX)) / (y - lastY);
      lastX = x;
      lastY = y;
      x = next;
      y = evaluate(x);
    }
    throw Error("No solution found. Try another starting value.");
  } finally {
    h.destroy();
  }
}
export function GoalSeek({ data, idx, cell, notice, change }) {
  const [output, out] = useState(cell),
    [input, edit] = useState(""),
    [goal, target] = useState(""),
    [preview, set] = useState(null);
  const valid = preview && preview.data === data && preview.idx === idx;
  return (
    <details>
      <summary>Goal Seek</summary>
      <small>
        Find a numeric input for a target formula result on this sheet.
      </small>
      {[
        ["Set cell", output, out],
        ["To value", goal, target],
        ["By changing cell", input, edit],
      ].map(([t, v, f]: any) => (
        <label key={t}>
          {t}
          <input
            aria-label={t}
            value={v}
            onChange={(e) => {
              set(null);
              f(e.target.value.toUpperCase());
            }}
          />
        </label>
      ))}
      <button
        onClick={() => {
          set(null);
          try {
            set({ ...solve(data, idx, output, input, goal), data, idx });
          } catch (e) {
            notice(e.message);
          }
        }}
      >
        Find solution
      </button>
      {valid && (
        <>
          <p role="status">
            {input} = {+preview.x.toPrecision(12)}
            <br />
            {output} = {+preview.y.toPrecision(12)}
          </p>
          <button
            className="primary"
            onClick={() => {
              change({ cells: preview.cells });
              set(null);
            }}
          >
            Apply solution
          </button>
        </>
      )}
    </details>
  );
}
function paste(data, idx, values, r, dest, mode, transpose, skip) {
  checkRange(r);
  const s = data[idx],
    d = single(dest);
  const edge = keyAt(
    d.x + (transpose ? r.bottom - r.y : r.right - r.x),
    d.y + (transpose ? r.right - r.x : r.bottom - r.y),
  );
  const target = rectangle(d.a + ":" + edge);
  writable(s, target);
  if (s.merges?.some((m) => intersects(r, rectangle(m))))
    throw Error("Unmerge source cells first");
  const cells = { ...s.cells },
    styles = { ...s.styles },
    formats = { ...s.formats },
    extras = { ...s.extras };
  const formulas = ["All", "Formulas and constants"].includes(mode);
  const formatting = ["All", "Formats"].includes(mode);
  const h = formulas ? createEngine(data) : null;
  try {
    if (h) populate(h, data);
    each(r, (k, x, y) => {
      const dx = d.x + (transpose ? y - r.y : x - r.x),
        dy = d.y + (transpose ? x - r.x : y - r.y);
      const to = keyAt(dx, dy),
        source = s.cells[k],
        value = values[y]?.[x];
      if (skip && value == null && source == null) return;
      if (s.cells[to] == null && values[dy]?.[dx] != null)
        throw Error("Cannot overwrite an array result at " + to);
      if (formatting) {
        if (
          mode === "Formats" &&
          String(s.cells[to]).startsWith("=") &&
          (s.formats?.[k] === "@") !== (s.formats?.[to] === "@")
        )
          throw Error("Cannot change formula interpretation at " + to);
        if (s.styles[k]) styles[to] = { ...s.styles[k] };
        else delete styles[to];
        if (s.formats?.[k]) formats[to] = s.formats[k];
        else delete formats[to];
        const extra = { ...s.extras?.[to] };
        for (const prop of ["border", "fill", "alignment", "font"]) {
          if (s.extras?.[k]?.[prop]) extra[prop] = s.extras[k][prop];
          else delete extra[prop];
        }
        extras[to] = extra;
      }
      if (mode === "Formats") return;
      let v = value;
      if (formulas) {
        if (source == null && value != null)
          throw Error("Copy spilled results using Values");
        v = source;
        if (String(source).startsWith("=") && s.formats?.[k] !== "@") {
          const start = address(idx, k),
            end = address(idx, to);
          v = h.getFillRangeData(
            { start, end: start },
            { start: end, end },
            true,
          )[0][0];
          if (
            typeof v !== "string" ||
            !v.startsWith("=") ||
            v.includes("#REF!")
          )
            throw Error("Invalid formula reference at " + to);
          if (formats[to] === "@") delete formats[to];
        } else if (String(v).startsWith("=")) formats[to] = "@";
      } else if (mode !== "Values") {
        const a = s.cells[to];
        if (!Number.isFinite(a) || !Number.isFinite(v))
          throw Error(
            "Arithmetic requires numeric cells at " + k + " and " + to,
          );
        v =
          mode === "Add"
            ? a + v
            : mode === "Subtract"
              ? a - v
              : mode === "Multiply"
                ? a * v
                : a / v;
        if (!Number.isFinite(v))
          throw Error("Invalid arithmetic result at " + to);
      } else if (String(v).startsWith("=")) formats[to] = "@";
      setChecked(s, cells, to, v);
    });
    return { cells, styles, formats, extras };
  } finally {
    h?.destroy();
  }
}
export function PasteSpecial({ data, idx, values, r, change, notice }) {
  const [dest, put] = useState(""),
    [mode, choose] = useState("Values"),
    [transpose, flip] = useState(false),
    [skip, ignore] = useState(false);
  return (
    <details>
      <summary>Paste Special</summary>
      <small>
        Copy the range above to another location on this sheet. All includes
        contents and formats.
      </small>
      <label>
        Destination
        <input
          aria-label="Paste destination"
          placeholder="D1"
          value={dest}
          onChange={(e) => put(e.target.value.toUpperCase())}
        />
      </label>
      <label>
        Paste
        <select
          aria-label="Paste mode"
          value={mode}
          onChange={(e) => choose(e.target.value)}
        >
          {[
            "Values",
            "Formulas and constants",
            "Formats",
            "All",
            "Add",
            "Subtract",
            "Multiply",
            "Divide",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Transpose
        <input
          type="checkbox"
          checked={transpose}
          onChange={(e) => flip(e.target.checked)}
        />
      </label>
      <label>
        Skip blanks
        <input
          type="checkbox"
          checked={skip}
          onChange={(e) => ignore(e.target.checked)}
        />
      </label>
      <button
        className="primary"
        onClick={() => {
          try {
            change(paste(data, idx, values, r, dest, mode, transpose, skip));
            notice("Pasted at " + dest);
          } catch (e) {
            notice(e.message);
          }
        }}
      >
        Paste range
      </button>
    </details>
  );
}
