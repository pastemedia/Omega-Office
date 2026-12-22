export const modelCells = 100000;
type Measure = { name: string; formula: string };
const norm = (v: string) => v.trim().toLowerCase();
const quote = (s: string) => "'" + s.replaceAll("'", "''") + "'";

// Keep the original metadata sheets intact. Report candidates are plain text
// until the user explicitly adds a definition to the local preview.
export function importCatalog(tables, sources: Map<string, any>) {
  const byName = new Map<string, any>();
  for (const [name, t] of sources) {
    byName.set(norm(name), t);
    if (
      t.headers.length <= 100 &&
      t.rows.length &&
      (t.rows.length + 1) * t.headers.length <= modelCells
    ) {
      t.s.modelCatalog = { links: [], measures: [] };
    }
  }
  const lookup = (v) =>
    typeof v === "string" ? byName.get(norm(v)) : undefined;
  for (const table of tables) {
    if (table.kind !== "metadata") continue;
    const column = new Map<string, number>(table.headers.map((v, i) => [v, i]));
    for (const row of table.rows) {
      const get = (k: string) => row[column.get(k)];
      if (table.name === "Relationships") {
        const src = lookup(get("FromTableName")),
          dst = lookup(get("ToTableName"));
        if (
          !src?.s.modelCatalog ||
          !dst?.s.modelCatalog ||
          src === dst ||
          ![true, 1, false, 0].includes(get("IsActive")) ||
          get("Cardinality") !== "M:1"
        )
          continue;
        const many = src.headers.indexOf(get("FromColumnName")),
          one = dst.headers.indexOf(get("ToColumnName"));
        if (many < 0 || one < 0) continue;
        const related = dst.s.name,
          relatedRef = dst.ref;
        const label = dst.headers.findIndex(
          (_, i) => i !== one && typeof dst.rows[0][i] === "string",
        );
        const link = {
          ...(!get("IsActive") ? { inactive: true } : {}),
          related,
          relatedRef,
          one,
          many,
          group: label < 0 ? one : label,
        };
        const links = src.s.modelCatalog.links;
        if (links.length >= 256) continue;
        links.push(link);
      } else if (table.name === "Measures") {
        const src = lookup(get("TableName")),
          name = get("Name"),
          raw = get("Expression");
        const list = src?.s.modelCatalog?.measures;
        if (
          !list ||
          list.length >= 512 ||
          typeof name !== "string" ||
          !name.trim() ||
          /[=\r\n\[\]]/.test(name) ||
          name.length > 256
        )
          continue;
        const expression =
          typeof raw === "string" ? raw.trim().replace(/^=\s*/, "") : "";
        const inferred =
          !expression &&
          ["_Count ", "__XL_Count "].some((p) => name === p + get("TableName"));
        if (!inferred && (!expression || expression.length > 2048)) continue;
        // Retarget a qualified table after worksheet sanitization or truncation.
        // Never rewrite table-like strings or bracketed field names.
        const formula = inferred
          ? "COUNTROWS(" + quote(src.s.name) + ")"
          : expression.replace(
              /"(?:[^"]|"")*"|\[[^\]]*\]|'(?:[^']|'')*'|[A-Za-z_]\w*(?=\s*\[)|[\r\n]+/g,
              (token) => {
                if (/^[\r\n]/.test(token)) return " ";
                if (token.startsWith('"') || token.startsWith("["))
                  return token;
                const original = token.startsWith("'")
                  ? token.slice(1, -1).replaceAll("''", "'")
                  : token;
                const target = lookup(original)?.s.name;
                return target && target !== original ? quote(target) : token;
              },
            );
        list.push({ name: name.trim(), formula, inferred });
      }
    }
  }
  for (const { s, ref } of sources.values()) {
    if (s.modelCatalog)
      s.importedLinks = catalogPreset(s.name, ref, s.modelCatalog.links);
  }
}

// Workbook defaults must never silently switch to a dormant relationship.
export function catalogPreset(name: string, ref: string, links: any[]) {
  const active = links.filter((link) => !link.inactive);
  const first = active[0];
  const next = active.find((link) => link.related !== first.related);
  return {
    ref,
    measures: "Rows = COUNTROWS(" + quote(name) + ")",
    ...first,
    ...(next
      ? {
          secondary: next.related,
          secondaryRef: next.relatedRef,
          one2: next.one,
          many2: next.many,
        }
      : {}),
  };
}

export function withMeasure(
  existing: string,
  measures: Measure[],
  selected: number,
) {
  const known = new Map<string, Measure>();
  for (const m of measures) {
    const k = norm(m.name);
    if (known.has(k)) throw Error("Duplicate imported measure " + m.name);
    known.set(k, m);
  }
  const added = new Set<string>();
  for (const line of existing.split(/\r?\n/)) {
    const m = line.match(/^\s*([^=]+?)\s*=/);
    if (m) added.add(norm(m[1]));
  }
  const pending = new Set<string>(),
    lines: string[] = [];
  function add(m: Measure) {
    const id = norm(m.name);
    if (added.has(id)) return;
    if (pending.has(id)) throw Error("Circular measure reference: " + m.name);
    if (pending.size + lines.length >= 12)
      throw Error("Use up to 12 measures per report");
    pending.add(id);
    for (const token of m.formula.matchAll(
      /"(?:[^"]|"")*"|\b(?:RETURN|VAR)\b|'(?:[^']|'')*'\s*\[[^\]]+\]|[A-Za-z_]\w*\s*\[[^\]]+\]|\[([^\]]+)\]/gi,
    )) {
      const dependency = token[1] && known.get(norm(token[1]));
      if (dependency) add(dependency);
    }
    pending.delete(id);
    lines.push(m.name + " = " + m.formula);
    added.add(id);
  }
  if (!measures[selected]) throw Error("Choose a measure");
  add(measures[selected]);
  if (!lines.length) throw Error("This measure is already in the report");
  const text = [existing.trim(), ...lines].filter(Boolean).join("\n");
  if (text.length > 6000 || added.size > 12)
    throw Error("Use up to 12 measures and 6,000 characters");
  return text;
}
