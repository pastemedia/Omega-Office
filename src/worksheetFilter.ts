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
export type Ranking = {
  kind: "top" | "bottom" | "aboveAverage" | "belowAverage";
  amount: number;
  percent: boolean;
  cutoff?: number;
};
export type Rule = {
  ranking?: Ranking;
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
    if (group.localName === "top10" || group.localName === "dynamicFilter") {
      const dynamic = group.localName === "dynamicFilter";
      const kind = dynamic
        ? group.getAttribute("type")
        : !group.hasAttribute("top") || yes(group.getAttribute("top"))
          ? "top"
          : "bottom";
      if (
        kind !== "aboveAverage" &&
        kind !== "belowAverage" &&
        kind !== "top" &&
        kind !== "bottom"
      )
        return;
      if (dynamic && !kind.endsWith("Average")) return;
      const attr = dynamic ? "val" : "filterVal";
      const cutoff = group.hasAttribute(attr)
        ? Number(group.getAttribute(attr))
        : undefined;
      rules.push({
        col,
        ranking: {
          kind,
          amount: dynamic ? 10 : Number(group.getAttribute("val")),
          percent: !dynamic && yes(group.getAttribute("percent")),
          cutoff: Number.isFinite(cutoff) ? cutoff : undefined,
        },
      });
    } else if (group.localName === "filters") {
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
    .map(({ col, values, tests, and, ranking }) => {
      if (!Number.isInteger(col) || col < 0)
        throw Error("Invalid filter column");
      const body = ranking
        ? rankingXml(ranking)
        : values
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

function validateRank(rank: Ranking) {
  if (rank.kind === "aboveAverage" || rank.kind === "belowAverage") return;
  const max = rank.percent ? 100 : 500;
  if (!Number.isInteger(rank.amount) || rank.amount < 1 || rank.amount > max)
    throw Error("Enter a whole number from 1 to " + max + ".");
}

function rankingXml(rank: Ranking) {
  validateRank(rank);
  const hasCutoff = Number.isFinite(rank.cutoff);
  if (rank.kind === "aboveAverage" || rank.kind === "belowAverage")
    return (
      '<dynamicFilter type="' +
      rank.kind +
      '"' +
      (hasCutoff ? ' val="' + rank.cutoff + '"' : "") +
      "/>"
    );
  return (
    '<top10 top="' +
    Number(rank.kind === "top") +
    '" percent="' +
    Number(rank.percent) +
    '" val="' +
    rank.amount +
    '"' +
    (hasCutoff ? ' filterVal="' + rank.cutoff + '"' : "") +
    "/>"
  );
}

export function rankCutoff(rank: Ranking, items: number[]) {
  validateRank(rank);
  if (!items.length) return undefined;
  if (rank.kind === "aboveAverage" || rank.kind === "belowAverage") {
    // Scaling by an arbitrary maximum can move a value across a strict
    // average boundary. Only scale for overflow, using a power of two.
    if (items.every((x) => x === items[0])) return items[0];
    const scale = items.some(
      (x) => Math.abs(x) >= Number.MAX_VALUE / items.length,
    )
      ? 2 ** Math.ceil(Math.log2(items.length))
      : 1;
    let sum = 0,
      correction = 0;
    for (const x of items) {
      const next = x / scale - correction;
      const total = sum + next;
      correction = total - sum - next;
      sum = total;
    }
    return (sum / items.length) * scale;
  }
  const count = rank.percent
    ? Math.max(1, Math.floor((items.length * rank.amount) / 100))
    : rank.amount;
  items.sort(rank.kind === "top" ? (a, b) => b - a : (a, b) => a - b);
  return items[Math.min(items.length, count) - 1];
}

export function meetsRank(rank: Ranking, x: unknown) {
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(rank.cutoff)
  )
    return false;
  switch (rank.kind) {
    case "top":
      return x >= rank.cutoff;
    case "bottom":
      return x <= rank.cutoff;
    case "aboveAverage":
      return x > rank.cutoff;
    case "belowAverage":
      return x < rank.cutoff;
  }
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
  // Compute each cutoff against the complete column before intersecting
  // criteria. Preserve the saved cutoff until a user explicitly reapplies.
  const applied = rules.map((rule) => {
    if (!rule.ranking) return rule;
    validateRank(rule.ranking);
    if (importing && Number.isFinite(rule.ranking.cutoff)) return rule;
    const numbers: number[] = [];
    for (let y = r.y + 1; y <= r.bottom; y++) {
      spend();
      const x = valueAt(y, r.x + rule.col);
      if (typeof x === "number" && Number.isFinite(x)) numbers.push(x);
    }
    return {
      ...rule,
      ranking: { ...rule.ranking, cutoff: rankCutoff(rule.ranking, numbers) },
    };
  });
  const checks = applied.map((rule) => {
    const set = rule.values && new Set(rule.values.map(text)),
      tests = rule.tests?.map((t) => test(t, spend));
    return (y: number) => {
      spend();
      const value = valueAt(y, r.x + rule.col);
      if (rule.ranking) return meetsRank(rule.ranking, value);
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
  return { autoFilter: r.ref, filterRules: applied, rowSettings };
}
