import type JSZip from "jszip";
import { bounded } from "./reportPackage";
import { pivotDefinition, nativeOperations } from "./pivotConfig";
import { rectangle } from "./ranges";
import { letter } from "./coordinates";

const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const requireValid = (ok: unknown) => {
  if (!ok) throw Error("Unsupported PivotTable");
};
function nodes(parent: Element, tag: string) {
  return Array.from(parent.children).filter(
    (n) => n.localName === tag && n.namespaceURI === ns,
  );
}
function one(parent: Element, tag: string) {
  const list = nodes(parent, tag);
  requireValid(list.length === 1);
  return list[0];
}
function integer(el: Element, name: string) {
  const v = el.getAttribute(name);
  requireValid(/^\d{1,6}$/.test(v));
  return Number(v);
}
function flag(el: Element, name: string, fallback = false) {
  const v = el.getAttribute(name);
  if (v === null) return fallback;
  requireValid(["0", "1", "true", "false"].includes(v));
  return v === "1" || v === "true";
}
function target(link: Element, kind: string) {
  requireValid(
    link?.getAttribute("Type") === rel + "/" + kind &&
      (!link.hasAttribute("TargetMode") ||
        link.getAttribute("TargetMode") === "Internal"),
  );
  const path = link.getAttribute("Target");
  const match = path.match(
    /^(?:\.\.\/|\/xl\/)?(pivotTables\/pivotTable\d+\.xml|pivotCache\/pivotCacheDefinition\d+\.xml)$/,
  );
  requireValid(match && match[1].split("/")[1].startsWith(kind));
  return "xl/" + match[1];
}
function itemText(el: Element) {
  const v = el.getAttribute("v");
  if (el.localName === "s" && v !== null) return v;
  if (el.localName === "n" && v && Number.isFinite(+v)) return String(+v);
  if (el.localName === "d" && /^\d{4}-\d\d-\d\dT00:00:00$/.test(v)) {
    const day = Date.parse(v + "Z") / 86400000 + 25569;
    if (Number.isInteger(day) && day >= 61) return String(day);
  }
  throw Error("Unsupported filter value");
}

// Read definitions through internal workbook and worksheet relationships.
// Cached records are unnecessary: editable copies always use current cells.
export function pivotReader(
  zip: JSZip,
  book: Document,
  links: Element[],
  sheets: Element[],
) {
  const names = new Set(sheets.map((s) => s.getAttribute("name")));
  let remaining = 8 * 1024 * 1024,
    attempts = 0;
  async function root(path: string, kind: string) {
    requireValid(remaining > 0 && zip.file(path));
    const text = await bounded(
      zip.file(path),
      Math.min(remaining, 2 * 1024 * 1024),
    );
    remaining -= new TextEncoder().encode(text).length;
    requireValid(!/<!DOCTYPE/i.test(text));
    const el = new DOMParser().parseFromString(
      text,
      "application/xml",
    ).documentElement;
    requireValid(
      el.localName === kind &&
        el.namespaceURI ===
          (kind === "Relationships"
            ? "http://schemas.openxmlformats.org/package/2006/relationships"
            : ns),
    );
    return el;
  }
  // Resolve only internal worksheet tables and simple, absolute workbook names.
  // Never evaluate a formula or dereference an external workbook.
  type Source = { name: string; ref: string };
  let index: Promise<Map<string, Source | null>>;
  async function sourceIndex() {
    const found = new Map<string, Source | null>();
    function add(key: string, entry: Source | null) {
      if (!key) return;
      const lower = key.toLowerCase();
      found.set(lower, found.has(lower) ? null : entry);
    }
    for (const def of Array.from(
      book.getElementsByTagNameNS(ns, "definedName"),
    )) {
      const match = def.textContent
        .trim()
        .match(
          /^(?:'((?:[^']|'')+)'|([^'!\[\]]+))!(\$[A-Z]{1,3}\$\d+:\$[A-Z]{1,3}\$\d+)$/i,
        );
      add(
        def.getAttribute("name"),
        match && !def.hasAttribute("localSheetId")
          ? {
              name: (match[1] || match[2]).replaceAll("''", "'"),
              ref: match[3],
            }
          : null,
      );
    }
    let count = 0;
    for (const sheet of sheets) {
      const id = sheet.getAttributeNS(rel, "id");
      const link = links.find(
        (l) =>
          l.getAttribute("Id") === id &&
          l.getAttribute("Type") === rel + "/worksheet" &&
          l.getAttribute("TargetMode") !== "External",
      );
      const file = link
        ?.getAttribute("Target")
        ?.match(/^(?:\/xl\/)?worksheets\/(sheet\d+\.xml)$/)?.[1];
      const path = "xl/worksheets/_rels/" + file + ".rels";
      if (!file || !zip.file(path)) continue;
      const relationships = await root(path, "Relationships");
      for (const entry of Array.from(relationships.children)) {
        if (
          entry.getAttribute("Type") !== rel + "/table" ||
          entry.getAttribute("TargetMode") === "External"
        )
          continue;
        const table = entry
          .getAttribute("Target")
          ?.match(/^(?:\.\.\/|\/xl\/)tables\/(table\d+\.xml)$/)?.[1];
        if (!table) continue;
        requireValid(++count <= 256);
        const t = await root("xl/tables/" + table, "table");
        const area = rectangle(t.getAttribute("ref") || "");
        const header = t.getAttribute("headerRowCount") ?? "1";
        const totals = t.getAttribute("totalsRowCount") ?? "0";
        const range =
          area && header === "1" && /^[01]$/.test(totals)
            ? {
                name: sheet.getAttribute("name"),
                ref:
                  area.a +
                  ":" +
                  letter(area.right) +
                  (area.bottom + 1 - Number(totals)),
              }
            : null;
        for (const key of new Set([
          t.getAttribute("name")?.toLowerCase(),
          t.getAttribute("displayName")?.toLowerCase(),
        ]))
          add(key, range);
      }
    }
    return found;
  }
  return async function read(link: Element) {
    try {
      requireValid(++attempts <= 64);
      const path = target(link, "pivotTable");
      const t = await root(path, "pivotTableDefinition");
      const id = t.getAttribute("cacheId");
      requireValid(id && /^\d+$/.test(id));
      const refs = Array.from(
        book.getElementsByTagNameNS(ns, "pivotCache"),
      ).filter((c) => c.getAttribute("cacheId") === id);
      requireValid(refs.length === 1);
      const rid = refs[0].getAttributeNS(rel, "id");
      const cachePath = target(
        links.find((l) => l.getAttribute("Id") === rid),
        "pivotCacheDefinition",
      );
      const rels = await root(
        path.replace("pivotTables/", "pivotTables/_rels/") + ".rels",
        "Relationships",
      );
      const direct = Array.from(rels.children).filter(
        (l) => l.getAttribute("Type") === rel + "/pivotCacheDefinition",
      );
      requireValid(
        direct.length === 1 &&
          target(direct[0], "pivotCacheDefinition") === cachePath,
      );
      const cache = await root(cachePath, "pivotCacheDefinition");
      const source = one(cache, "cacheSource");
      requireValid(source.getAttribute("type") === "worksheet");
      const ref = one(source, "worksheetSource");
      requireValid(!ref.hasAttributeNS(rel, "id"));
      const key = ref.getAttribute("name");
      const directSource = {
        name: ref.getAttribute("sheet"),
        ref: ref.getAttribute("ref"),
      };
      const resolved = key
        ? (await (index ??= sourceIndex())).get(key.toLowerCase())
        : directSource;
      requireValid(
        resolved &&
          names.has(resolved.name) &&
          (!directSource.name || directSource.name === resolved.name),
      );
      const name = resolved.name;
      const area = rectangle(resolved.ref.replaceAll("$", ""));
      requireValid(
        area &&
          area.bottom > area.y &&
          area.size <= 250000 &&
          area.right - area.x < 100,
      );
      if (key && directSource.ref)
        requireValid(
          rectangle(directSource.ref.replaceAll("$", ""))?.ref === area.ref,
        );
      const fields = nodes(one(cache, "cacheFields"), "cacheField");
      const pivots = nodes(one(t, "pivotFields"), "pivotField");
      requireValid(
        fields.length === area.right - area.x + 1 &&
          fields.length === pivots.length,
      );
      requireValid(
        !fields.some(
          (f) =>
            flag(f, "databaseField", true) === false ||
            f.hasAttribute("formula") ||
            nodes(f, "fieldGroup").length,
        ),
      );
      requireValid(
        !["filters", "rowHierarchiesUsage", "colHierarchiesUsage"].some(
          (k) => nodes(t, k).length,
        ),
      );
      requireValid(
        !nodes(cache, "calculatedItems").length &&
          !nodes(cache, "cacheHierarchies").length,
      );
      const items = nodes(one(t, "dataFields"), "dataField");
      requireValid(items.length > 0 && items.length <= 8);
      const measures = items.map((measure) => {
        requireValid(
          (measure.getAttribute("showDataAs") ?? "normal") === "normal",
        );
        const agg = measure.getAttribute("subtotal") ?? "sum";
        const op = nativeOperations.find((o) => o.toLowerCase() === agg);
        const value = integer(measure, "fld");
        requireValid(op && value < fields.length);
        return { op, value };
      });
      // Excel uses -2 for the Values axis. Normalize Values on rows or
      // columns into adjacent summary columns, with one grouping field.
      const rows = nodes(one(t, "rowFields"), "field");
      const columns = nodes(t, "colFields").length
        ? nodes(one(t, "colFields"), "field")
        : [];
      const real = (field: Element) => field.getAttribute("x") !== "-2";
      const axes = [...rows, ...columns].filter((f) => !real(f));
      requireValid(axes.length === (measures.length > 1 ? 1 : 0));
      const rowFields = rows.filter(real),
        colFields = columns.filter(real);
      requireValid(rowFields.length === 1 && colFields.length <= 1);
      const row = integer(rowFields[0], "x");
      const column = colFields.length ? integer(colFields[0], "x") : -1;
      requireValid(
        row < fields.length &&
          column < fields.length &&
          row !== column &&
          measures.every((m) => m.value !== row && m.value !== column),
      );
      const used = [row, column, ...measures.map((m) => m.value)];
      const pages = new Map<number, Element>();
      if (nodes(t, "pageFields").length) {
        for (const page of nodes(one(t, "pageFields"), "pageField")) {
          const x = integer(page, "fld");
          requireValid(x < fields.length && !used.includes(x) && !pages.has(x));
          pages.set(x, page);
        }
      }
      const filters = {};
      for (const [i, f] of pivots.entries()) {
        requireValid(!flag(f, "autoShow") && !nodes(f, "autoSortScope").length);
        const axis =
          i === row
            ? "axisRow"
            : i === column
              ? "axisCol"
              : pages.has(i)
                ? "axisPage"
                : null;
        requireValid(f.getAttribute("axis") === axis);
        const page = pages.get(i);
        // A page selection indexes pivot items, which in turn index shared cache values.
        if (page?.hasAttribute("item")) {
          const item = nodes(one(f, "items"), "item")[integer(page, "item")];
          requireValid(
            item &&
              !flag(item, "h") &&
              (item.getAttribute("t") ?? "data") === "data",
          );
          const shared = one(fields[i], "sharedItems").children;
          filters[i + area.x] = [itemText(shared[integer(item, "x")])];
          continue;
        }
        if (!nodes(f, "items").length) continue;
        const items = nodes(one(f, "items"), "item");
        if (!items.some((i) => flag(i, "h"))) continue;
        requireValid(axis);
        const shared = one(fields[i], "sharedItems").children;
        const keep = items.filter(
          (item) =>
            !flag(item, "h") && (item.getAttribute("t") ?? "data") === "data",
        );
        requireValid(keep.length > 0 && keep.length <= 500);
        filters[i + area.x] = keep.map((item) =>
          itemText(shared[integer(item, "x")]),
        );
      }
      const config = pivotDefinition(
        {
          source: name,
          bounds: { top: area.y, left: area.x, right: area.right },
          row: row + area.x,
          column: column < 0 ? -1 : column + area.x,
          value: measures[0].value + area.x,
          op: measures[0].op,
          additional: measures
            .slice(1)
            .map((m) => ({ ...m, value: m.value + area.x })),
          end: area.bottom + 1,
          totals: flag(t, "colGrandTotals", true),
          filters,
          dateFields: fields.flatMap((field, x) => {
            const items = nodes(field, "sharedItems")[0];
            return items &&
              flag(items, "containsDate") &&
              !flag(items, "containsNonDate", true)
              ? [area.x + x]
              : [];
          }),
          sort:
            pivots[row].getAttribute("sortType") === "ascending"
              ? "Label"
              : "Source",
        },
        null,
        names,
      );
      requireValid(fields.every((f) => f.getAttribute("name")?.trim()));
      const headers = fields.map((f, x) => [
        letter(x + area.x) + (area.y + 1),
        f.getAttribute("name"),
      ]);
      // Only index layouts with row labels on the left and consecutive
      // measures across columns. Other layouts can still be copied.
      const location = nodes(t, "location")[0];
      const box = rectangle(
        location?.getAttribute("ref")?.replaceAll("$", "") || "",
      );
      const lookup =
        box &&
        location.getAttribute("firstDataCol") === "1" &&
        !rows.some((f) => !real(f)) &&
        (axes.length === 0 || columns.at(-1) === axes[0])
          ? {
              rowTotals: column >= 0 && flag(t, "rowGrandTotals", true),
              x: box.x,
              y: box.y,
              right: box.right,
              bottom: box.bottom,
              first: Number(location.getAttribute("firstDataRow")),
              captions: items.map((f) => f.getAttribute("name") || ""),
            }
          : undefined;
      return {
        lookup,
        name: t.getAttribute("name")?.slice(0, 100) || "PivotTable",
        config,
        headers,
      };
    } catch {
      return null;
    }
  };
}
