// Group rows by typed tuples. Separate sets for each field would also
// admit combinations that were never selected.
type Spend = (n?: number) => void;
type Normalize = (value: any) => any;
function tuple(values: any[], norm: Normalize, spend: Spend) {
  spend(values.length);
  for (const value of values) {
    if (
      (value != null && typeof value === "object") ||
      (typeof value === "number" && !Number.isFinite(value))
    )
      throw Error("Use scalar values for grouping and virtual filters");
    if (typeof value === "string") spend(value.length);
  }
  return JSON.stringify(values.map(norm));
}
function fieldsOf(args, resolve, fn: string) {
  const fields: number[] = [];
  for (const arg of args) {
    const field = arg.variable?.endsWith("]") ? arg(resolve)?.col : undefined;
    if (!Number.isInteger(field) || fields.includes(field))
      throw Error(fn + " expects distinct source columns");
    fields.push(field);
  }
  if (!fields.length) throw Error(fn + " expects at least one source column");
  return fields;
}
export function summarize(
  args,
  resolve,
  forScope,
  projections,
  norm: Normalize,
  spend: Spend,
) {
  const input = args[0]?.(resolve);
  if (
    !Array.isArray(input?.rows) ||
    input.projection !== undefined ||
    input.groupFields
  )
    throw Error("SUMMARIZE expects a source table or filtered records");
  let i = 1;
  while (args[i]?.variable?.endsWith("]")) i++;
  const fields = fieldsOf(args.slice(1, i), resolve, "SUMMARIZE");
  const expressions = new Map<string, any>();
  for (; i < args.length; i += 2) {
    const name = args[i](resolve);
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !args[i + 1] ||
      expressions.has(norm(name))
    )
      throw Error(
        "Use unique name and expression pairs after the SUMMARIZE columns",
      );
    expressions.set(norm(name), args[i + 1]);
  }
  const groups = new Map<string, any[][]>();
  for (const record of input.rows) {
    const key = tuple(
      fields.map((x) => record[x]),
      norm,
      spend,
    );
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  const rows = [];
  for (const members of groups.values()) {
    const entry = [],
      extra = new Map<string, any>();
    for (const field of fields) entry[field] = members[0][field];
    for (const [alias, expr] of expressions) {
      const value = expr(forScope(members));
      if (value != null && typeof value === "object")
        throw Error("SUMMARIZE named expressions must return scalar values");
      extra.set(alias, value);
    }
    projections.set(entry, { fields, members, extra });
    rows.push(entry);
  }
  return { rows, groupFields: fields, extraCount: expressions.size };
}
export function virtualFilter(args, resolve, norm: Normalize, spend: Spend) {
  const fields = fieldsOf(args.slice(1), resolve, "TREATAS");
  const source = args[0](resolve);
  const entries: any[][] = [];
  function add(values: any[]) {
    if (values.length !== fields.length)
      throw Error("TREATAS needs one target column for each input column");
    entries.push(values);
  }
  if (source?.keys instanceof Set) for (const v of source.keys) add([v]);
  else if (source?.tuples) for (const values of source.tuples) add(values);
  else if (Array.isArray(source?.rows)) {
    const columns =
      source.groupFields ??
      (Number.isInteger(source.projection) ? [source.projection] : null);
    if (!columns || source.extraCount || columns.length !== fields.length)
      throw Error("Use VALUES or SUMMARIZE with matching columns for TREATAS");
    for (const item of source.rows) add(columns.map((x) => item[x]));
  } else throw Error("TREATAS expects a list or a projected table");
  function predicate(active: number[]) {
    const positions = active.map((col) => fields.indexOf(col));
    const keys = new Set<string>();
    for (const values of entries)
      keys.add(
        tuple(
          positions.map((i) => values[i]),
          norm,
          spend,
        ),
      );
    return {
      fields: active,
      virtual: true,
      restrict: predicate,
      matches: (row) =>
        keys.has(
          tuple(
            active.map((x) => row[x]),
            norm,
            spend,
          ),
        ),
    };
  }
  return predicate(fields);
}
