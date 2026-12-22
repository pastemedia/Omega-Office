type Source = { fields: string[]; rows: any[][] };

// Indexes live for a single report refresh. A search in SUMX reuses its
// index across rows, groups and matrix columns, even when the key changes.
export function lookupFunctions(
  sources: Map<string, Source>,
  source: string,
  norm: (value: any) => any,
  spend: (cost?: number) => void,
) {
  const ambiguous = Symbol("different results");
  const indexes = new WeakMap<object, Map<string, any>>();

  function column(arg, expected?: string) {
    const token = arg?.variable;
    const match = token?.match(/^(.*?)\[([^\]]+)\]$/);
    if (!match) throw Error("Expected a column reference");
    const name = match[1]
      ? norm(match[1].replace(/^'|'$/g, "").replaceAll("''", "'"))
      : source;
    if (expected && name !== expected)
      throw Error("Use columns from the same table");
    const table = sources.get(name);
    const index =
      table?.fields.findIndex((field) => norm(field) === norm(match[2])) ?? -1;
    if (index < 0) throw Error("Unknown lookup column " + token);
    return { name, table, index };
  }
  function scalar(value) {
    if (
      value !== null &&
      typeof value !== "string" &&
      typeof value !== "boolean" &&
      !Number.isFinite(value)
    )
      throw Error("Lookup values must be scalar");
    spend(typeof value === "string" ? value.length + 1 : 1);
    return value;
  }
  const key = (values) => JSON.stringify(values.map((v) => norm(scalar(v))));
  return (fn, params, resolve) => {
    const lookup = fn === "LOOKUPVALUE";
    const alternate = params.length % 2 === 0;
    if (params.length < 3 || (!lookup && alternate))
      throw Error(fn + " requires column and value pairs");
    const result = lookup ? column(params[0]) : null;
    const table = lookup ? result.table : params[0](resolve);
    if (!Array.isArray(table?.rows)) throw Error("CONTAINS expects a table");
    const fields = [],
      values = [];
    for (let i = 1; i + 1 < params.length; i += 2) {
      const col = column(params[i], result?.name ?? source).index;
      if (table.projection != null && table.projection !== col)
        throw Error("Column is not present in the projected table");
      fields.push(col);
      values.push(params[i + 1](resolve));
    }
    const target = key(values);
    const rowKey = (row) => key(fields.map((i) => row[i]));
    if (!lookup) return table.rows.some((row) => rowKey(row) === target);
    const fallback = alternate ? scalar(params.at(-1)(resolve)) : null;
    let index = indexes.get(params);
    if (!index) {
      index = new Map();
      for (const row of table.rows) {
        const k = rowKey(row),
          value = scalar(row[result.index]);
        if (!index.has(k)) index.set(k, value);
        else if (norm(index.get(k)) !== norm(value)) index.set(k, ambiguous);
      }
      indexes.set(params, index);
    }
    if (!index.has(target)) return fallback;
    const value = index.get(target);
    if (value !== ambiguous) return value;
    if (alternate) return fallback;
    throw Error(
      "LOOKUPVALUE found different results. Add a search column or an alternate result.",
    );
  };
}
