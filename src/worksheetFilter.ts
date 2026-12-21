import { rectangle } from "./ranges";
import { wildcard } from "./wildcard";

export const comparisons = {
  equal: "Equals",
  notEqual: "Does not equal",
  lessThan: "Less than",
  lessThanOrEqual: "At most",
  greaterThan: "Greater than",
  greaterThanOrEqual: "At least",
};
type Condition = { operator: keyof typeof comparisons; val: string };
export type Rule = {
  col: number;
  values?: string[];
  tests?: Condition[];
  and?: boolean;
};
const yes = (v: string) => v === "1" || v === "true";
const text = (v) => String(v ?? "").toUpperCase();

export function readFilter(node: Element) {
  const ref = node.getAttribute("ref")?.replaceAll("$", "") || "";
  const r = rectangle(ref);
  if (!r || r.bottom - r.y > 100000) return;
  const rules: Rule[] = [];
  for (const child of Array.from(node.children)) {
    if (child.localName === "sortState") continue;
    const col = Number(child.getAttribute("colId")),
      group = child.firstElementChild;
    if (
      child.localName !== "filterColumn" ||
      !Number.isInteger(col) ||
      col < 0 ||
      col > r.right - r.x ||
      !group ||
      rules.some((rule) => rule.col === col)
    )
      return;
    const entries = Array.from(group.children);
    if (group.localName === "filters") {
      if (
        entries.some((n) => n.localName !== "filter" || !n.hasAttribute("val"))
      )
        return;
      const values = entries.map((n) => n.getAttribute("val"));
      if (yes(group.getAttribute("blank"))) values.push("");
      rules.push({ col, values });
    } else if (group.localName === "customFilters") {
      if (!entries.length || entries.length > 2) return;
      const tests: Condition[] = [];
      for (const n of entries) {
        const operator = n.getAttribute("operator") || "equal";
        if (
          n.localName !== "customFilter" ||
          !Object.hasOwn(comparisons, operator) ||
          !n.hasAttribute("val")
        )
          return;
        tests.push({
          operator: operator as Condition["operator"],
          val: n.getAttribute("val"),
        });
      }
      rules.push({ col, tests, and: yes(group.getAttribute("and")) });
    } else return;
  }
  return { ref: r.ref, rules };
}

export function writeFilter(tag: string, rules: Rule[]) {
  const enc = (v: string) =>
    v
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll("\n", "&#10;")
      .replaceAll("\r", "&#13;")
      .replaceAll("\t", "&#9;");
  const columns = rules
    .map(({ col, values, tests, and }) => {
      if (!Number.isInteger(col) || col < 0)
        throw Error("Invalid filter column");
      const body = values
        ? '<filters blank="' +
          Number(values.includes("")) +
          '">' +
          values
            .filter(Boolean)
            .map((v) => '<filter val="' + enc(v) + '"/>')
            .join("") +
          "</filters>"
        : '<customFilters and="' +
          Number(!!and) +
          '">' +
          tests
            .map(
              (t) =>
                '<customFilter operator="' +
                enc(t.operator) +
                '" val="' +
                enc(t.val) +
                '"/>',
            )
            .join("") +
          "</customFilters>";
      return '<filterColumn colId="' + col + '">' + body + "</filterColumn>";
    })
    .join("");
  return tag.replace(/\/>$/, ">") + columns + "</autoFilter>";
}

function test({ operator, val }: Condition, spend: () => void) {
  const rhs = text(val);
  const pattern = /[?*]|~~/.test(rhs) ? wildcard(rhs, spend) : null;
  return (value) => {
    const actual = text(value);
    const numeric =
      rhs.trim() !== "" &&
      Number.isFinite(+rhs) &&
      actual.trim() !== "" &&
      Number.isFinite(+actual);
    const x = numeric ? +actual : actual,
      y = numeric ? +rhs : rhs;
    if (operator === "equal" || operator === "notEqual") {
      const equal = pattern ? pattern(actual) : x === y;
      return operator === "equal" ? equal : !equal;
    }
    if (!actual || (Number.isFinite(+rhs) && !numeric)) return false;
    if (operator === "greaterThan") return x > y;
    if (operator === "greaterThanOrEqual") return x >= y;
    if (operator === "lessThan") return x < y;
    return x <= y;
  };
}

// Excel persists visibility until Reapply. Keep it separate from manual hiding.
export function applyFilter(
  s,
  ref: string,
  rules: Rule[],
  valueAt: (y: number, x: number) => unknown,
  importing = false,
) {
  const r = rectangle(ref);
  if (!r || r.bottom === r.y || r.bottom - r.y > 100000)
    throw Error("Choose a header and up to 100,000 data rows.");
  let budget = 10000000;
  const spend = () => {
    if (--budget < 0)
      throw Error("Reduce the number of rows or simplify the criteria.");
  };
  const checks = rules.map((rule) => {
    const set = rule.values && new Set(rule.values.map(text)),
      tests = rule.tests?.map((t) => test(t, spend));
    return (y: number) => {
      spend();
      const value = valueAt(y, r.x + rule.col);
      return set
        ? set.has(text(value))
        : rule.and
          ? tests.every((fn) => fn(value))
          : tests.some((fn) => fn(value));
    };
  });
  const rowSettings = { ...s.rowSettings };
  for (const n of Object.keys(rowSettings))
    if (rowSettings[n].filtered) {
      const { filtered, ...rest } = rowSettings[n];
      if (rest.hidden || rest.height) rowSettings[n] = rest;
      else delete rowSettings[n];
    }
  if (checks.length)
    for (let y = r.y + 1; y <= r.bottom; y++) {
      if (checks.every((fn) => fn(y))) continue;
      rowSettings[y + 1] = {
        ...rowSettings[y + 1],
        filtered: true,
        ...(importing ? { hidden: false } : {}),
      };
    }
  return { autoFilter: r.ref, filterRules: rules, rowSettings };
}
