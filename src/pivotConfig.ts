export const operations = [
  "Sum",
  "Average",
  "Count",
  "Min",
  "Max",
  "Median",
  "Distinct numbers",
  "Product",
  "% of row total",
  "% of column total",
  "% of grand total",
];
export const periods = ["None", "Month", "Quarter", "Year"];
export const orders = ["Source", "Label", "Largest"];

export function pivotDefinition(
  raw: any,
  target: string | null,
  names: Set<string>,
) {
  function check(ok: boolean) {
    if (!ok) throw Error("Invalid pivot settings for " + target);
  }
  check(
    (target === null || names.has(target)) &&
      typeof raw?.source === "string" &&
      names.has(raw.source) &&
      raw.source !== target,
  );
  const {
    source,
    row,
    column,
    value,
    secondary = -1,
    op,
    end,
    period = "None",
    sort = "Source",
    totals = false,
  } = raw;
  check(Number.isInteger(end) && end >= 2 && end <= 1048576);
  for (const field of [row, value, column, secondary])
    check(Number.isInteger(field) && field <= 16383);
  check(row >= 0 && value >= 0 && column >= -1 && secondary >= -1);
  check(
    operations.includes(op) &&
      periods.includes(period) &&
      orders.includes(sort) &&
      typeof totals === "boolean",
  );
  const config: any = {
    source,
    row,
    column,
    value,
    secondary,
    op,
    end,
    period,
    sort,
    totals,
  };
  if (raw.bounds != null) {
    const { top, left, right } = raw.bounds;
    check(
      [top, left, right].every(Number.isInteger) &&
        top >= 0 &&
        top < end - 1 &&
        left >= 0 &&
        right >= left &&
        right < 16384 &&
        right - left < 100,
    );
    check(
      [row, column, value, secondary].every(
        (x) => x === -1 || (x >= left && x <= right),
      ),
    );
    check(
      Object.keys(raw.filters ?? {}).every((k) => +k >= left && +k <= right),
    );
    config.bounds = { top, left, right };
  }
  const items = pivotValues({ ...config, additional: raw.additional });
  if (items.length > 1) config.additional = items.slice(1);
  if (raw.dateFields != null) {
    check(
      Array.isArray(raw.dateFields) &&
        raw.dateFields.length <= 100 &&
        raw.dateFields.every((i) => Number.isInteger(i) && i >= 0 && i < 16384),
    );
    config.dateFields = raw.dateFields;
  }
  if (raw.filters != null) {
    check(typeof raw.filters === "object" && !Array.isArray(raw.filters));
    config.filters = {};
    for (const [key, list] of Object.entries(raw.filters)) {
      check(/^(0|[1-9]\d{0,4})$/.test(key) && +key < 16384);
      check(
        Array.isArray(list) &&
          list.length <= 500 &&
          list.every((v) => typeof v === "string" && v.length <= 32767),
      );
      config.filters[key] = list;
    }
  }
  return config;
}

export type PivotValue = { value: number; op: string };
export const nativeOperations = [
  "Sum",
  "Average",
  "Count",
  "Min",
  "Max",
  "Product",
];
export function pivotValues(config: any): PivotValue[] {
  const { value, op, additional = [] } = config;
  if (
    !Array.isArray(additional) ||
    additional.length > 7 ||
    (additional.length && config.column >= 0)
  )
    throw Error("Use up to eight calculations with Column set to None.");
  const items = [{ value, op }, ...additional];
  const seen = new Set<string>();
  for (const item of items) {
    const key = item.value + ":" + item.op;
    if (
      !Number.isInteger(item.value) ||
      item.value < 0 ||
      item.value > 16383 ||
      !operations.includes(item.op) ||
      (config.bounds &&
        (item.value < config.bounds.left || item.value > config.bounds.right))
    )
      throw Error("Check the pivot value fields.");
    if (seen.has(key))
      throw Error(
        "Choose a different calculation or value field for each column.",
      );
    seen.add(key);
  }
  return items.map(({ value, op }) => ({ value, op }));
}
