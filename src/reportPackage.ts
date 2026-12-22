import { pivotDefinition } from "./pivotConfig";
import { catalogPreset, modelCells } from "./modelCatalog";
import type JSZip from "jszip";
import { rectangle } from "./ranges";

const ns = "https://github.com/pastemedia/Omega-Office/ns/reports/1";
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml";
const props = "http://schemas.openxmlformats.org/officeDocument/2006/customXml";
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const limit = 2 * 1024 * 1024;

// Store report definitions only. Never serialize whole sheets, caches, macros
// or arbitrary properties from an imported workbook.
function definition(raw: any, target: string, names: Set<string>) {
  const check = (ok: boolean) => {
    if (!ok) throw Error("Invalid Omega report definition for " + target);
  };
  check(raw && typeof raw === "object" && !Array.isArray(raw));
  const cfg: any = {};
  const widths: Record<string, number> = {};
  const sources = new Set([target]);
  function source(key: string, range: string) {
    const name = raw[key],
      ref = raw[range];
    check(typeof name === "string" && names.has(name) && !sources.has(name));
    sources.add(name);
    const area = typeof ref === "string" && ref.length <= 24 && rectangle(ref);
    check(
      area &&
        area.size <= modelCells &&
        area.y < area.bottom &&
        area.right - area.x < 100,
    );
    widths[key] = area.right - area.x + 1;
    cfg[key] = name;
    cfg[range] = ref;
  }
  function index(key: string, min = 0, max = 99) {
    const value = raw[key];
    check(Number.isInteger(value) && value >= min && value <= max);
    cfg[key] = value;
  }
  check(names.has(target));
  source("source", "ref");
  index("group");
  cfg.related = "";
  cfg.relatedRef = "A1:B10";
  cfg.one = cfg.many = 0;
  if (raw.related) {
    source("related", "relatedRef");
    index("one");
    index("many");
  }
  if (raw.secondary) {
    check(!!raw.related);
    source("secondary", "secondaryRef");
    index("one2");
    index("many2");
  }
  if (raw.split != null) index("split", -1, cfg.secondary ? 199 : 99);
  if (raw.filter != null) index("filter", -1);
  if (cfg.filter >= 0 && raw.match != null) {
    check(typeof raw.match === "string" && raw.match.length <= 65536);
    const match = JSON.parse(raw.match);
    check(
      match === null || ["number", "boolean", "string"].includes(typeof match),
    );
    cfg.match =
      typeof match === "string"
        ? JSON.stringify(match.trim().toLowerCase())
        : raw.match;
  }
  check(
    typeof raw.measures === "string" &&
      raw.measures.length <= 6000 &&
      !!raw.measures.trim(),
  );
  check(cfg.group < (widths.related ?? widths.source));
  if (cfg.related) check(cfg.many < widths.source && cfg.one < widths.related);
  if (cfg.secondary)
    check(cfg.many2 < widths.source && cfg.one2 < widths.secondary);
  if (cfg.filter >= 0) check(cfg.filter < widths.source);
  if (cfg.split >= 0)
    check(
      cfg.split >= 100
        ? cfg.split - 100 < widths.secondary
        : cfg.split < widths.source,
    );
  cfg.measures = raw.measures;
  return cfg;
}
// Persist just the catalog, never the binary model or an arbitrary UI preset.
// Resolve ranges and column indexes again when reading untrusted custom XML.
function catalogDefinition(raw, target: string, names: Set<string>) {
  const fail = () => {
    throw Error("Invalid model catalog for " + target);
  };
  if (
    !names.has(target) ||
    !Array.isArray(raw?.links) ||
    raw.links.length > 256 ||
    !Array.isArray(raw.measures) ||
    raw.measures.length > 512
  )
    fail();
  function width(ref) {
    const range = typeof ref === "string" && ref.length <= 24 && rectangle(ref);
    if (
      !range ||
      range.y === range.bottom ||
      range.size > modelCells ||
      range.right - range.x >= 100
    )
      fail();
    return range.right - range.x + 1;
  }
  const columns = width(raw.ref);
  const index = (k, max) => Number.isInteger(k) && k >= 0 && k < max;
  const links = raw.links.map(
    ({ related, relatedRef, many, one, group, inactive = false }) => {
      const fields = width(relatedRef);
      if (
        !names.has(related) ||
        related === target ||
        !index(many, columns) ||
        !index(one, fields) ||
        !index(group, fields) ||
        typeof inactive !== "boolean"
      )
        fail();
      return {
        related,
        relatedRef,
        many,
        one,
        group,
        ...(inactive ? { inactive } : {}),
      };
    },
  );
  const measures = raw.measures.map(({ name, formula, inferred }) => {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 256 ||
      /[=\r\n\[\]]/.test(name) ||
      typeof formula !== "string" ||
      !formula.trim() ||
      formula.length > 6000 ||
      typeof inferred !== "boolean"
    )
      fail();
    return { name, formula, inferred };
  });
  return { ref: raw.ref, links, measures };
}
export async function saveReports(zip: JSZip, sheets: any[], types: string) {
  const names = new Set(sheets.map((s) => s.name));
  const reports = sheets
    .filter((s) => s.modelReport || s.pivot || s.modelCatalog)
    .map((s) =>
      s.pivot
        ? {
            target: s.name,
            kind: "pivot",
            config: pivotDefinition(s.pivot, s.name, names),
          }
        : s.modelCatalog && !s.modelReport
          ? {
              target: s.name,
              kind: "catalog",
              config: catalogDefinition(
                {
                  ref: s.importedLinks?.ref,
                  links: s.modelCatalog.links,
                  measures: s.modelCatalog.measures,
                },
                s.name,
                names,
              ),
            }
          : {
              target: s.name,
              config: definition(s.modelReport, s.name, names),
            },
    );
  if (!reports.length) return types;
  const payload = JSON.stringify(reports)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const body = xml + '<reports xmlns="' + ns + '">' + payload + "</reports>";
  if (new TextEncoder().encode(body).length > limit)
    throw Error(
      "Report definitions exceed 2 MB. Save an Omega project instead.",
    );
  zip.file("customXml/item1.xml", body);
  const id = crypto.randomUUID().toUpperCase();
  zip.file(
    "customXml/itemProps1.xml",
    xml +
      `<ds:datastoreItem ds:itemID="{${id}}" xmlns:ds="${props}"><ds:schemaRefs><ds:schemaRef ds:uri="${ns}"/></ds:schemaRefs></ds:datastoreItem>`,
  );
  zip.file(
    "customXml/_rels/item1.xml.rels",
    xml +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}Props" Target="itemProps1.xml"/></Relationships>`,
  );
  const path = "xl/_rels/workbook.xml.rels";
  const links = await zip.file(path).async("string");
  zip.file(
    path,
    links.replace(
      "</Relationships>",
      `<Relationship Id="rIdOmegaReports" Type="${rel}" Target="../customXml/item1.xml"/></Relationships>`,
    ),
  );
  return types.replace(
    "</Types>",
    '<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>',
  );
}

// Read only internal workbook relationships, with a cumulative inflated size
// limit. Unknown namespaces and damaged metadata leave ordinary cells usable.
export function bounded(part: JSZip.JSZipObject, remaining: number) {
  return new Promise<string>((resolve, reject) => {
    const stream = (
      part as JSZip.JSZipObject & {
        internalStream(type: "uint8array"): JSZip.JSZipStreamHelper<Uint8Array>;
      }
    ).internalStream("uint8array");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    stream
      .on("data", (chunk) => {
        try {
          remaining -= chunk.byteLength;
          if (remaining < 0) throw Error("Report data too large");
          text += decoder.decode(chunk, { stream: true });
        } catch (error) {
          stream.pause();
          reject(error);
        }
      })
      .on("end", () => {
        try {
          resolve(text + decoder.decode());
        } catch (error) {
          reject(error);
        }
      })
      .on("error", reject)
      .resume();
  });
}
export async function readReports(
  zip: JSZip,
  links: Element[],
  sheets: Element[],
) {
  const names = new Set(sheets.map((s) => s.getAttribute("name")));
  const reports = new Map<string, any>();
  let remaining = limit,
    skipped = false;
  for (const link of links) {
    if (
      link.getAttribute("Type") !== rel ||
      link.getAttribute("TargetMode") === "External"
    )
      continue;
    const path = link
      .getAttribute("Target")
      ?.match(/^(?:\.\.\/|\/)(customXml\/item\d+\.xml)$/)?.[1];
    const part = path && zip.file(path);
    if (!part) continue;
    try {
      const text = await bounded(part, remaining);
      remaining -= new TextEncoder().encode(text).length;
      if (!text.includes(ns)) continue;
      if (/<!DOCTYPE/i.test(text)) throw Error("Unexpected document type");
      const root = new DOMParser().parseFromString(
        text,
        "application/xml",
      ).documentElement;
      if (
        root.namespaceURI !== ns ||
        root.localName !== "reports" ||
        root.children.length
      )
        throw Error("Invalid report part");
      const list = JSON.parse(root.textContent);
      if (!Array.isArray(list) || list.length > sheets.length)
        throw Error("Invalid report list");
      for (const entry of list) {
        try {
          const { target, config } = entry;
          if (reports.has(target)) throw Error("Duplicate report");
          if (entry.kind === "catalog") {
            const { ref, links, measures } = catalogDefinition(
              config,
              target,
              names,
            );
            reports.set(target, {
              modelCatalog: { links, measures },
              importedLinks: catalogPreset(target, ref, links),
            });
          } else if (entry.kind === "pivot") {
            reports.set(target, {
              pivot: pivotDefinition(config, target, names),
            });
          } else if (entry.kind === undefined) {
            reports.set(target, {
              modelReport: definition(config, target, names),
            });
          } else skipped = true;
        } catch {
          skipped = true;
        }
      }
    } catch {
      skipped = true;
      break;
    }
  }
  // A pivot can use another summary as input, but not its own output.
  const checked = new Set<string>();
  for (const target of reports.keys()) {
    const chain = new Set<string>();
    let next = target;
    while (reports.get(next)?.pivot && !checked.has(next)) {
      if (chain.has(next)) {
        for (const name of chain) reports.delete(name);
        skipped = true;
        break;
      }
      chain.add(next);
      next = reports.get(next).pivot.source;
    }
    for (const name of chain) checked.add(name);
  }
  return { reports, skipped };
}
