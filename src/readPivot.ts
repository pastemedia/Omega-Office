import type JSZip from "jszip";
import { bounded } from "./reportPackage";
import { pivotDefinition } from "./pivotConfig";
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
      const ref = one(source, "worksheetSource"),
        name = ref.getAttribute("sheet");
      requireValid(
        names.has(name) &&
          !ref.hasAttributeNS(rel, "id") &&
          !ref.hasAttribute("name"),
      );
      const area = rectangle(ref.getAttribute("ref").replaceAll("$", ""));
      requireValid(
        area &&
          area.y === 0 &&
          area.bottom > 0 &&
          area.size <= 250000 &&
          area.right - area.x < 100,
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
        ![
          "filters",
          "pageFields",
          "rowHierarchiesUsage",
          "colHierarchiesUsage",
        ].some((k) => nodes(t, k).length),
      );
      requireValid(
        !nodes(cache, "calculatedItems").length &&
          !nodes(cache, "cacheHierarchies").length,
      );
      const measure = one(one(t, "dataFields"), "dataField");
      requireValid(
        (measure.getAttribute("showDataAs") ?? "normal") === "normal",
      );
      const agg = measure.getAttribute("subtotal") ?? "sum";
      requireValid(
        ["sum", "count", "average", "min", "max", "product"].includes(agg),
      );
      const value = integer(measure, "fld");
      const row = integer(one(one(t, "rowFields"), "field"), "x");
      const column = nodes(t, "colFields").length
        ? integer(one(one(t, "colFields"), "field"), "x")
        : -1;
      requireValid(
        [row, column, value].every((i) => i < fields.length) &&
          new Set([row, column, value]).size === 3,
      );
      const filters = {};
      for (const [i, f] of pivots.entries()) {
        requireValid(!flag(f, "autoShow") && !nodes(f, "autoSortScope").length);
        const axis = i === row ? "axisRow" : i === column ? "axisCol" : null;
        requireValid(f.getAttribute("axis") === axis);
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
          row: row + area.x,
          column: column < 0 ? -1 : column + area.x,
          value: value + area.x,
          op: agg[0].toUpperCase() + agg.slice(1),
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
        letter(x + area.x) + "1",
        f.getAttribute("name"),
      ]);
      return {
        name: t.getAttribute("name")?.slice(0, 100) || "PivotTable",
        config,
        headers,
      };
    } catch {
      return null;
    }
  };
}
