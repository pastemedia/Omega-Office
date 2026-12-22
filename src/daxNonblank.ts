import { dateScalar, scalarDate } from "./expressions";

const order = new Intl.Collator("en", { sensitivity: "accent" });
// Each candidate is one distinct key with all of its matching records.
// Sort keys before evaluating the expression so a match stops the scan.
export function nonblank(fn: string, table, test, spend) {
  const { projection: col, rows } = table;
  const value = fn.endsWith("VALUE");
  const direction = fn.startsWith("FIRST") ? 1 : -1;
  let type;
  for (const row of rows) {
    const key = row[col];
    if (key == null) continue;
    if (type && typeof key !== type)
      throw Error(fn + " requires one column type");
    type = typeof key;
    spend(typeof key === "string" ? key.length + 1 : 1);
  }
  rows.sort((a, b) => {
    spend();
    const x = a[col],
      y = b[col];
    if (x == null || y == null)
      return x == null && y == null ? 0 : x == null ? -direction : direction;
    return (
      direction *
      (type === "string" ? order.compare(x, y) : Number(x) - Number(y))
    );
  });
  for (const row of rows) {
    spend();
    const result = scalarDate(test(row, value));
    if (result == null) continue;
    if (typeof result === "object")
      throw Error(fn + " expects a scalar expression");
    if (value) return result;
    return { projection: col, rows: [row], [dateScalar]: row[col] };
  }
  return value ? null : { projection: col, rows: [], [dateScalar]: null };
}
