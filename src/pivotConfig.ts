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

export function pivotDefinition(raw: any, target: string, names: Set<string>) {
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
