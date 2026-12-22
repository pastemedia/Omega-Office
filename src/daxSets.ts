// Reports have one source table. A single-column projection retains its
// source column even when FILTER or TOPN produces no rows.
type ReportTable = { rows: any[][]; projection?: number };
export function setOperation(
  name: string,
  args: any[],
  width: number,
  normalize: (value: any) => any,
  spend: (cost?: number) => void,
) {
  if (args.some((a) => a?.groupFields))
    throw Error(
      "Use a single projected column or full source rows for " + name,
    );
  const first: ReportTable = args[0];
  if (!Array.isArray(first?.rows)) throw Error(name + " expects a table");
  const column = first.projection;
  const size = column === undefined ? width : 1;
  // Compare complete rows by position. Keep blank, empty text, numbers and
  // booleans separate, even where their display text would be identical.
  const key = (row: any[]) => {
    spend(size);
    for (const value of column === undefined ? row : [row[column]])
      if (typeof value === "string") spend(value.length);
    return column === undefined
      ? JSON.stringify(row.map(normalize))
      : normalize(row[column]);
  };
  if (name === "CONTAINSROW") {
    if (
      args.length !== size + 1 ||
      args.slice(1).some((v) => v != null && typeof v === "object")
    )
      throw Error("CONTAINSROW expects one scalar per column");
    const target =
      column === undefined ? key(args.slice(1)) : normalize(args[1]);
    return first.rows.some((row) => key(row) === target);
  }
  const result: ReportTable = { projection: column, rows: [] };
  if (name === "DISTINCT") {
    const seen = new Set();
    for (const row of first.rows) {
      const value = key(row);
      if (!seen.has(value)) result.rows.push(row);
      seen.add(value);
    }
    return result;
  }
  if (args.length < 2 || (name !== "UNION" && args.length !== 2))
    throw Error(
      name + " expects " + (name === "UNION" ? "at least " : "") + "two tables",
    );
  for (const table of args)
    if (!Array.isArray(table?.rows) || table.projection !== column)
      throw Error("Use the same source table or the same projected column");
  if (name === "UNION") {
    for (const table of args) {
      if (result.rows.length + table.rows.length > 100000)
        throw Error("UNION row limit reached (100,000)");
      spend(table.rows.length);
      for (const row of table.rows) result.rows.push(row);
    }
    return result;
  }
  const right = new Set(args[1].rows.map(key));
  result.rows = first.rows.filter(
    (row) => right.has(key(row)) === (name === "INTERSECT"),
  );
  return result;
}
