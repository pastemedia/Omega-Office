// Evaluate keys once per row. Sorting must not run arbitrary DAX expressions.
type Key = number | string | null;
const collator = new Intl.Collator("en", { sensitivity: "accent" });
function compare(a: Key, b: Key) {
  if (a == null) a = typeof b === "string" ? "" : 0;
  if (b == null) b = typeof a === "string" ? "" : 0;
  if (typeof a !== typeof b)
    throw Error("Use a single data type for each order expression");
  return typeof a === "string"
    ? collator.compare(a, b as string)
    : a - (b as number);
}
function key(value): Key {
  if (value == null) return null;
  if (typeof value === "string" || Number.isFinite(value)) return value;
  throw Error("Order expressions must return numbers or text");
}
export function orderedTable(
  fn: string,
  params,
  resolve,
  forRow,
  spend: () => void,
) {
  const top = fn === "TOPN";
  const join = fn === "CONCATENATEX";
  if (!join && (params.length < (top ? 3 : 2) || (!top && params.length > 5)))
    throw Error(
      top
        ? "Use TOPN(n, table, expression, order)"
        : "Use RANKX(table, expression, value, order, ties)",
    );
  const input = params[top ? 1 : 0](resolve);
  const source = input?.rows;
  if (!Array.isArray(source)) throw Error(fn + " expects a table");
  const direction = (arg) => {
    if (!arg || arg.variable === "desc") return -1;
    if (arg.variable === "asc") return 1;
    const v = arg(resolve);
    if (v === 1 || v === true) return 1;
    if (v === 0 || v === false) return -1;
    throw Error("Order must be ASC or DESC");
  };
  if (!top && !join) {
    const target = key((params[2] ?? params[1])(resolve)),
      order = direction(params[3]),
      ties = params[4]?.variable ?? (params[4] ? "" : "skip");
    if (ties !== "dense" && ties !== "skip")
      throw Error("Use DENSE or SKIP for ties");
    const distinct = new Set<Key>();
    let rank = 1;
    for (const item of source) {
      spend();
      const value = key(params[1](forRow(item)));
      if (compare(value, target) * order < 0) {
        if (ties === "dense")
          distinct.add(
            typeof value === "string"
              ? value.normalize().toLowerCase()
              : (value ?? (typeof target === "string" ? "" : 0)),
          );
        else rank++;
      }
    }
    return rank + distinct.size;
  }
  const n = join ? source.length : params[0](resolve);
  if (!Number.isSafeInteger(n))
    throw Error("TOPN requires an integer row count");
  if (n <= 0)
    return {
      groupFields: input.groupFields,
      extraCount: input.extraCount,
      projection: input.projection,
      expanded: input.expanded,
      rows: [],
    };
  const orders = [];
  const start = join ? 3 : 2;
  for (let i = start; i < params.length; i += 2)
    orders.push(direction(params[i + 1]));
  const entries = source.map((item) => {
    const context = forRow(item);
    return {
      item,
      keys: orders.map((_, i) => {
        spend();
        return key(params[start + 2 * i](context));
      }),
    };
  });
  function byKey(a, b) {
    for (let i = 0; i < orders.length; i++) {
      spend();
      const diff = compare(a.keys[i], b.keys[i]);
      if (diff) return diff * orders[i];
    }
    return 0;
  }
  entries.sort(byKey);
  let end = Math.min(n, entries.length);
  while (end < entries.length && byKey(entries[end - 1], entries[end]) === 0)
    end++;
  return {
    groupFields: input.groupFields,
    extraCount: input.extraCount,
    projection: input.projection,
    expanded: input.expanded,
    rows: entries.slice(0, end).map((e) => e.item),
  };
}
