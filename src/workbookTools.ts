import { renameInDefinition } from "./workbookFunctions";
import { rectangle, inside, intersects, parseCell } from "./ranges";
import { letter, column, rowNum } from "./coordinates";
import { createEngine, populate, autofill } from "./engine";
import { accepts } from "./rules";
export const keyAt = (x, y) => letter(x) + (y + 1);
export const region = (a, b) =>
  rectangle(
    keyAt(Math.min(column(a), column(b)), Math.min(rowNum(a), rowNum(b)) - 1) +
      ":" +
      keyAt(Math.max(column(a), column(b)), Math.max(rowNum(a), rowNum(b)) - 1),
  );
export function checkRange(r, max = 20000) {
  if (!r || r.size > max)
    throw Error(
      "Select a valid range up to " + max.toLocaleString() + " cells",
    );
}
export function each(r, fn) {
  checkRange(r);
  for (let y = r.y; y <= r.bottom; y++)
    for (let x = r.x; x <= r.right; x++) fn(keyAt(x, y), x, y);
}
export function editing(s, r) {
  checkRange(r);
  for (const m of s.merges || [])
    if (intersects(rectangle(m), r))
      throw Error("Unmerge the selected cells first");
  if ((s.locked || []).some((m) => intersects(rectangle(m), r)))
    throw Error("Unlock the range before editing");
}
export function setChecked(s, cells, k, v) {
  const rule =
    rowNum(k) > 1 && s.rules?.[letter(column(k))]?.check
      ? s.rules[letter(column(k))]
      : s.validations?.[k];
  if (!accepts(rule, v)) throw Error("Validation failed at " + k);
  if (v == null || v === "") delete cells[k];
  else cells[k] = v;
}
export function extend(data, idx, r, end, series) {
  const target = region(r.a, end),
    s = data[idx];
  editing(s, target);
  if (target.right < r.right || target.bottom < r.bottom || target.b === r.b)
    throw Error("Extend the selection down or right");
  const fill = autofill(data, idx, r, end);
  const cells = { ...s.cells },
    formats = { ...s.formats },
    styles = { ...s.styles };
  const h = r.bottom - r.y + 1,
    w = r.right - r.x + 1;
  each(target, (k, x, y) => {
    if (inside(r, x, y)) return;
    const dx = x - r.x,
      dy = y - r.y,
      source = keyAt(r.x + (dx % w), r.y + (dy % h));
    let value = fill[dy][dx];
    if (series) {
      const vertical = target.bottom > r.bottom;
      const first = s.cells[keyAt(vertical ? x : r.x, vertical ? r.y : y)];
      const second =
        s.cells[keyAt(vertical ? x : r.x + 1, vertical ? r.y + 1 : y)];
      if (typeof first === "number")
        value =
          first +
          (vertical ? dy : dx) *
            ((vertical ? h : w) > 1 && typeof second === "number"
              ? second - first
              : 1);
    }
    if (typeof s.cells[source] === "string" && !s.cells[source].startsWith("="))
      value = s.cells[source];
    setChecked(s, cells, k, value);
    if (s.formats?.[source]) formats[k] = s.formats[source];
    if (s.styles[source]) styles[k] = { ...s.styles[source] };
  });
  return { cells, formats, styles };
}
export function changeStructure(data, idx, action, cell, name = "") {
  const s = data[idx],
    h = createEngine(data);
  try {
    populate(h, data);
    if (action === "Rename") {
      name = name.trim();
      if (
        !name ||
        name.length > 31 ||
        /[\\/:?*\[\]]/.test(name) ||
        data.some((a) => a.name.toLowerCase() === name.toLowerCase())
      )
        throw Error("Choose a unique worksheet name of 1–31 characters");
      h.renameSheet(idx, name);
    }
    const row = action.endsWith("row"),
      at = row ? rowNum(cell) - 1 : column(cell),
      delta = action.startsWith("Insert") ? 1 : -1;
    if (action !== "Rename") {
      if (
        s.merges?.length ||
        s.tables?.length ||
        s.locked?.length ||
        Object.keys(s.editable || {}).length ||
        Object.keys(s.names || {}).length ||
        s.modelReport ||
        data.some(
          (t) =>
            t.modelReport?.source === s.name ||
            t.modelReport?.related === s.name ||
            t.modelReport?.secondary === s.name,
        ) ||
        s.query ||
        data.some(
          (a) =>
            a.query?.source === s.name ||
            a.query?.steps.some((t) => t.link?.sheet === s.name),
        ) ||
        s.pivot ||
        data.some((a) => a.pivot?.source === s.name)
      )
        throw Error(
          "Remove merges, names, tables, locks and linked pivots before structural edits",
        );
      if (
        s.chart ||
        s.visuals?.length ||
        s.pictures?.length ||
        Object.keys(s.sparklines || {}).length
      )
        throw Error(
          "Remove pictures, linked charts and sparklines before structural edits",
        );
      if (
        Object.keys(s.cells).some(
          (k) => (row ? rowNum(k) : column(k) + 1) === (row ? 1048576 : 16384),
        ) &&
        delta > 0
      )
        throw Error("No room at worksheet edge");
      h[
        row
          ? delta === 1
            ? "addRows"
            : "removeRows"
          : delta === 1
            ? "addColumns"
            : "removeColumns"
      ](idx, [at, 1]);
    }
    return data.map((a, i) => {
      const out = { ...a };
      if (action === "Rename") {
        if (i === idx) out.name = name;
        for (const field of ["functions", "localFunctions"])
          if (a[field]) {
            const functions = a[field].map((f) => ({
              ...f,
              formula: renameInDefinition(f.formula, s.name, name),
            }));
            if (functions.some((f) => f.formula.length > 8192))
              throw Error(
                "The new sheet name would exceed the function length limit",
              );
            if (functions.some((f, j) => f.formula !== a[field][j].formula))
              out[field] = functions;
          }
        if (
          [a.modelReport?.source, a.modelReport?.secondary].includes(s.name) ||
          (a.modelReport?.related === s.name &&
            /(?:RELATED|LOOKUPVALUE)\s*\(/i.test(a.modelReport.measures))
        )
          throw Error("A data model depends on this sheet name.");
        if (a.modelReport?.related === s.name)
          out.modelReport = { ...a.modelReport, related: name };
        if (a.query?.source === s.name)
          out.query = { ...a.query, source: name };
        if (a.query?.steps.some((t) => t.link?.sheet === s.name))
          out.query = {
            ...out.query,
            steps: a.query.steps.map((t) =>
              t.link?.sheet === s.name
                ? { ...t, link: { ...t.link, sheet: name } }
                : t,
            ),
          };
        if (a.pivot?.source === s.name)
          out.pivot = { ...a.pivot, source: name };
      }
      const shift = i === idx && action !== "Rename";
      for (const field of [
        "cells",
        "styles",
        "formats",
        "extras",
        "validations",
      ]) {
        if (!a[field]) continue;
        const dest = {};
        for (const [k, v] of Object.entries<any>(a[field])) {
          const x = column(k),
            y = rowNum(k) - 1,
            n = row ? y : x;
          if (shift && n === at && delta < 0) continue;
          const change = shift && n >= at ? delta : 0;
          const key = keyAt(row ? x : x + change, row ? y + change : y);
          dest[key] =
            field === "cells" &&
            typeof v === "string" &&
            v.startsWith("=") &&
            a.formats?.[k] !== "@"
              ? action === "Rename"
                ? renameInDefinition(v, s.name, name)
                : (h.getCellFormula({
                    sheet: i,
                    row: rowNum(key) - 1,
                    col: column(key),
                  }) ?? v)
              : v;
        }
        out[field] = dest;
      }
      if (shift) {
        const move = (n) =>
          n < at ? n : n === at && delta < 0 ? -1 : n + delta;
        if (row) {
          out.rowSettings = {};
          for (const k in a.rowSettings) {
            const y = move(+k - 1);
            if (y >= 0) out.rowSettings[y + 1] = a.rowSettings[k];
          }
        } else {
          out.rules = {};
          for (const k in a.rules) {
            const x = move(column(k));
            if (x >= 0) out.rules[letter(x)] = a.rules[k];
          }
          if (a.widths) {
            out.widths = [...a.widths];
            if (at < out.widths.length)
              out.widths.splice(
                at,
                delta < 0 ? 1 : 0,
                ...(delta > 0 ? [16] : []),
              );
          }
          out.hiddenColumns = (a.hiddenColumns || [])
            .map((n) => move(n - 1) + 1)
            .filter(Boolean);
        }
        if (a.filterRules?.length) {
          out.rowSettings = { ...(out.rowSettings ?? a.rowSettings) };
          for (const n of Object.keys(out.rowSettings))
            if (out.rowSettings[n].filtered)
              out.rowSettings[n] = { ...out.rowSettings[n], filtered: false };
          out.filterRules = undefined;
        }
        out.autoFilter = undefined;
        out.printSettings = { ...out.printSettings, printArea: undefined };
      }
      return out;
    });
  } finally {
    h.destroy();
  }
}
export function cleanRows(s, r, action, options) {
  editing(s, r);
  const cells = { ...s.cells },
    patch: any = { cells },
    target = +options.sort;
  let changes = 0;
  if (action === "Replace") {
    if (!options.find) throw Error("Enter text to find");
    each(r, (k) => {
      const v = cells[k];
      if (
        typeof v === "string" &&
        !v.startsWith("=") &&
        v.includes(options.find)
      ) {
        setChecked(
          s,
          cells,
          k,
          v.replaceAll(options.find, options.replacement),
        );
        changes++;
      }
    });
  } else if (action === "Split") {
    if (r.x !== r.right || !options.separator)
      throw Error("Select one column and enter a separator");
    each(r, (k, x, y) => {
      const v = cells[k];
      if (typeof v !== "string" || v.startsWith("=")) return;
      const parts = v.split(
        options.separator === "Tab" ? "\t" : options.separator,
      );
      if (parts.length <= 1) return;
      if (x + parts.length > 16384) throw Error("Too many columns");
      editing(s, region(k, keyAt(x + parts.length - 1, y)));
      parts.forEach((value, i) => {
        const dest = keyAt(x + i, y);
        if (i && cells[dest] != null && cells[dest] !== "")
          throw Error("Move the value at " + dest + " first");
        setChecked(s, cells, dest, parseCell(value, s.formats?.[dest]));
      });
      changes++;
    });
  } else {
    const order = [],
      seen = new Set(),
      start = r.y + Number(options.header);
    for (let y = start; y <= r.bottom; y++) {
      const id = JSON.stringify(
        Array.from(
          { length: r.right - r.x + 1 },
          (_, i) => cells[keyAt(r.x + i, y)] ?? "",
        ),
      );
      if (action === "Remove duplicates" && seen.has(id)) {
        changes++;
        continue;
      }
      seen.add(id);
      order.push(y);
    }
    const collator = new Intl.Collator(options.lang, {
      numeric: true,
      sensitivity: "base",
    });
    function cmp(a, b, c) {
      const aa = cells[keyAt(c, a)] ?? "",
        bb = cells[keyAt(c, b)] ?? "";
      return typeof aa === "number" && typeof bb === "number"
        ? aa - bb
        : collator.compare(String(aa), String(bb));
    }
    if (action === "Sort range") {
      if (target < r.x || target > r.right)
        throw Error("Choose a sort column within the range");
      order.sort(
        (a, b) =>
          (options.desc ? -1 : 1) *
          (cmp(a, b, target) ||
            (options.then !== "" ? cmp(a, b, +options.then) : 0)),
      );
      changes = order.length;
    }
    for (const field of [
      "cells",
      "styles",
      "formats",
      "extras",
      "validations",
    ]) {
      const source = s[field] || {},
        dest = (patch[field] = { ...source });
      for (let y = start; y <= r.bottom; y++)
        for (let x = r.x; x <= r.right; x++) {
          const k = keyAt(x, y),
            from = order[y - start],
            v = from == null ? undefined : source[keyAt(x, from)];
          if (
            field === "cells" &&
            typeof source[k] === "string" &&
            source[k].startsWith("=")
          )
            throw Error("Use a values-only range for this operation");
          if (v == null) delete dest[k];
          else if (field === "cells") setChecked(s, dest, k, v);
          else dest[k] = v;
        }
    }
  }
  return { patch, changes };
}
