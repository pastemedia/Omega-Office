import { dayNumber } from "./daxCalendar";
import { scalarDate } from "./expressions";
import { internalReturn } from "./returns";

export function datedFlow(fn: string, params, resolve, forRow, spend) {
  const irr = fn === "XIRR";
  if (irr ? params.length < 3 || params.length > 5 : params.length !== 4)
    throw Error("Check " + fn + " table, amount, date and rate arguments");
  const rows = params[0](resolve)?.rows;
  if (!Array.isArray(rows)) throw Error(fn + " requires a table");
  const rate = params[3]?.(resolve) ?? (irr ? 0.1 : undefined);
  if (!Number.isFinite(rate) || rate <= -1)
    throw Error("Use a rate or guess greater than -100%");
  // Net payments on the same date before seeking a root. Opposing entries
  // that cancel on every date do not determine an annualized return.
  const amounts = new Map<number, number>();
  let first = Infinity;
  for (const row of rows) {
    spend();
    const scope = forRow(row);
    const amount = params[1](scope);
    if (amount == null) continue;
    if (!Number.isFinite(amount)) throw Error("Expected a numeric cash flow");
    const day = dayNumber(scalarDate(params[2](scope)));
    first = Math.min(first, day);
    const sum = (amounts.get(day) ?? 0) + amount;
    if (!Number.isFinite(sum)) throw Error("Cash flow exceeds numeric limits");
    amounts.set(day, sum);
  }
  const periods = Array.from(amounts.keys(), (d) => (d - first) / 365);
  const values = Array.from(amounts.values());
  if (irr) {
    const answer = internalReturn(values, periods, rate, spend);
    if (answer !== null) return answer;
    if (params[4]) return params[4](resolve);
    throw Error(
      "XIRR needs a solvable series of positive and negative payments on different dates",
    );
  }
  if (!values.length) return null;
  const log = Math.log1p(rate);
  let sum = 0,
    correction = 0;
  values.forEach((v, i) => {
    if (v === 0) return;
    const term = v * Math.exp(-periods[i] * log);
    const y = term - correction,
      next = sum + y;
    correction = next - sum - y;
    sum = next;
  });
  if (!Number.isFinite(sum)) throw Error("XNPV exceeds numeric limits");
  return sum;
}

export const financeNames = new Set([
  "EFFECT",
  "NOMINAL",
  "NPER",
  "IPMT",
  "PPMT",
  "CUMIPMT",
  "CUMPRINC",
]);
export function finance(fn: string, args: number[]) {
  const invalid = () => {
    throw Error("Check " + fn + " rate, timing and payment arguments");
  };
  if (args.some((v) => v !== undefined && !Number.isFinite(v))) invalid();
  const [r, n] = args;
  if (fn === "EFFECT" || fn === "NOMINAL") {
    const m = Math.trunc(n);
    if (args.length !== 2 || !(r > 0 && m >= 1)) invalid();
    return fn === "EFFECT"
      ? Math.expm1(m * Math.log1p(r / m))
      : m * Math.expm1(Math.log1p(r) / m);
  }
  if (!(r > -1)) invalid();
  const log = Math.log1p(r);
  if (fn === "NPER") {
    const [, pmt, pv, fv = 0, type = 0] = args;
    if (
      args.length < 3 ||
      args.length > 5 ||
      ![0, 1].includes(type) ||
      ![pmt, pv].every(Number.isFinite)
    )
      invalid();
    if (r === 0) {
      if (!pmt) invalid();
      return -(pv + fv) / pmt;
    }
    const ratio = (-r * (pv + fv)) / (pmt * (1 + r * type) + r * pv);
    if (!(ratio > -1) || !Number.isFinite(ratio)) invalid();
    return Math.log1p(ratio) / log;
  }
  const cumulative = fn.startsWith("CUM");
  const [, period, term, principal, future = 0, type = 0] = args;
  const count = cumulative ? n : term,
    pv = cumulative ? term : principal,
    fv = cumulative ? 0 : future;
  const start = cumulative ? principal : period,
    end = cumulative ? future : period;
  if (
    (cumulative
      ? args.length !== 6 || r <= 0 || !(pv > 0)
      : args.length < 4 || args.length > 6) ||
    ![0, 1].includes(type) ||
    !Number.isFinite(pv) ||
    ![start, end, count].every(Number.isSafeInteger) ||
    start < 1 ||
    end < start ||
    end > count
  )
    invalid();
  if (r === 0) return fn === "IPMT" ? 0 : -(pv + fv) / count;
  const growth = Math.expm1(count * log);
  const payment = (-(pv * (1 + growth) + fv) * r) / (growth * (1 + r * type));
  // Principal grows geometrically after the first payment. For payments
  // in advance the first installment is entirely principal.
  let paid = type && start === 1 ? payment : 0;
  const from = Math.max(start, 1 + type);
  if (from <= end) {
    const initial = (-(pv + fv) * r) / growth;
    paid +=
      (initial *
        Math.exp((from - 1 - type) * log) *
        Math.expm1((end - from + 1) * log)) /
      r;
  }
  const amount =
    fn === "PPMT" || fn === "CUMPRINC"
      ? paid
      : payment * (end - start + 1) - paid;
  if (!Number.isFinite(amount)) invalid();
  return amount;
}
