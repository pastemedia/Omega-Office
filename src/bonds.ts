import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  CellError,
  ErrorType,
} from "hyperformula";
const num = { argumentType: A.NUMBER };
const zero = { ...num, defaultValue: 0 };
const invalid = () => new CellError(ErrorType.NUM);
const dates = [
  "COUPDAYBS",
  "COUPDAYS",
  "COUPDAYSNC",
  "COUPNUM",
  "COUPPCD",
  "COUPNCD",
];
const durations = ["DURATION", "MDURATION"];
const properties = (names: string[], count: number) =>
  Object.fromEntries(
    names.map((name) => [
      name,
      { method: "bond", parameters: [...Array(count).fill(num), zero] },
    ]),
  );

// Discount N regular payments without iterating over decades of cash flows per cell.
// The first payment is w coupon periods from settlement. Return the present value
// and the weighted payment time, measured in coupon periods.
function cashflows(
  n: number,
  w: number,
  payment: number,
  principal: number,
  rate: number,
) {
  const a = Math.log1p(rate),
    last = w + n - 1;
  const principalPV = principal * Math.exp(-last * a);
  if (!payment) return { pv: principalPV, time: last };
  const sum = rate === 0 ? n : Math.expm1(-n * a) / Math.expm1(-a);
  const couponPV = payment * Math.exp(-w * a) * sum;
  const pv = principalPV + couponPV;
  // The two reciprocal terms lose precision when yields are close to zero.
  const average =
    Math.abs(n * a) < 0.001
      ? (n - 1) / 2 - ((n * n - 1) * a) / 12 + ((n ** 4 - 1) * a ** 3) / 720
      : 1 / rate - n / Math.expm1(n * a);
  return { pv, time: (couponPV * (w + average) + principalPV * last) / pv };
}

function solveYield(
  price: (rate: number) => number,
  target: number,
  f: number,
) {
  let low = -1,
    high = 1;
  while (price(high) > target && high < 1e12) high *= 2;
  if (price(high) > target) return invalid();
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (price(mid) > target) low = mid;
    else high = mid;
  }
  const result = (low + high) / 2;
  if (
    !Number.isFinite(price(result)) ||
    Math.abs(price(result) - target) > target * 1e-8
  )
    return invalid();
  return Math.abs(result) < 1e-14 ? 0 : result * f;
}
class Bonds extends FunctionPlugin {
  static implementedFunctions: any = {
    ACCRINT: {
      method: "irregular",
      parameters: [
        num,
        num,
        num,
        num,
        { ...num, defaultValue: 1000 },
        num,
        zero,
        { argumentType: A.BOOLEAN, defaultValue: true },
      ],
    },
    ...Object.fromEntries(
      ["ODDFPRICE", "ODDFYIELD", "ODDLPRICE", "ODDLYIELD"].map((name) => [
        name,
        {
          method: "irregular",
          parameters: [
            ...Array(name.startsWith("ODDF") ? 8 : 7).fill(num),
            zero,
          ],
        },
      ]),
    ),
    ...properties(dates, 3),
    ...properties(durations, 5),
    ...properties(["PRICE", "YIELD"], 6),
  };
  irregular(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(ast.args, state, this.metadata(name), (...args) => {
      const accruedOnly = name === "ACCRINT",
        first = name.startsWith("ODDF");
      const fromIssue = accruedOnly ? args.pop() : true;
      const basis = Math.trunc(args.pop()),
        f = Math.trunc(args.pop());
      if (![1, 2, 4].includes(f) || basis < 0 || basis > 4) return invalid();
      const dates = args.splice(0, first ? 4 : 3).map(Math.trunc);
      if (dates.some((d) => d < 1 || d > 2958465)) return invalid();
      // Explicit empty arguments are coerced to zero by the engine.
      if (accruedOnly && ast.args[4]?.type === "EMPTY") args[1] = 1000;
      const [rate, value, redemption] = args;
      const [settle, maturity, issue, initial] = dates;
      const anchor = accruedOnly ? maturity : first ? initial : issue;
      const h = this.dateTimeHelper,
        base = h.numberToSimpleDate(anchor);
      const eom = base.day === h.daysInMonth(base.year, base.month);
      const step = 12 / f;
      // Keep every quasi-coupon anchored to the original day, even across February.
      const boundary = (index: number) => {
        const m = base.month - 1 + index * step,
          offset = Math.floor(m / 12);
        const year = base.year + offset,
          month = m - 12 * offset + 1;
        const max = h.daysInMonth(year, month);
        return h.dateToNumber({
          year,
          month,
          day: eom ? max : Math.min(base.day, max),
        });
      };
      const floorIndex = (date: number) => {
        const d = h.numberToSimpleDate(date);
        const i = Math.floor(
          ((d.year - base.year) * 12 + d.month - base.month) / step,
        );
        return boundary(i) > date ? i - 1 : i;
      };
      const days = (a: number, b: number) => {
        if (basis !== 0 && basis !== 4) return b - a;
        let x = h.numberToSimpleDate(a),
          y = h.numberToSimpleDate(b);
        if (basis === 0) [x, y] = h.toBasisUS(x, y);
        const day = (d: number) => (basis === 4 ? Math.min(30, d) : d);
        return (
          360 * (y.year - x.year) +
          30 * (y.month - x.month) +
          day(y.day) -
          day(x.day)
        );
      };
      // Only the two end fragments require calendar calculations.
      const periods = (a: number, b: number) => {
        const i = floorIndex(a),
          j = floorIndex(b);
        const length = (k: number) =>
          basis === 1
            ? boundary(k + 1) - boundary(k)
            : (basis === 3 ? 365 : 360) / f;
        if (i === j) return days(a, b) / length(i);
        return (
          (boundary(i) === a ? 1 : days(a, boundary(i + 1)) / length(i)) +
          (j - i - 1) +
          days(boundary(j), b) / length(j)
        );
      };
      if (accruedOnly) {
        const [issued, firstPayment, settled] = dates;
        if (
          issued >= settled ||
          issued >= firstPayment ||
          rate <= 0 ||
          value <= 0
        )
          return invalid();
        const start =
          !fromIssue && settled > firstPayment ? firstPayment : issued;
        return (value * rate * periods(start, settled)) / f;
      }
      const yieldMode = name.endsWith("YIELD");
      if (
        issue >= settle ||
        settle >= maturity ||
        rate < 0 ||
        redemption <= 0 ||
        value < 0 ||
        (yieldMode && !value)
      )
        return invalid();
      const coupon = (100 * rate) / f,
        earned = coupon * periods(issue, settle);
      if (!first) {
        const final = redemption + coupon * periods(issue, maturity);
        const remaining = periods(settle, maturity);
        if (remaining <= 0) return invalid();
        return yieldMode
          ? (f * (final / (value + earned) - 1)) / remaining
          : final / (1 + (value * remaining) / f) - earned;
      }
      const n = floorIndex(maturity);
      if (settle >= initial || initial >= maturity || boundary(n) !== maturity)
        return invalid();
      const w = periods(settle, initial),
        stub = coupon * periods(issue, initial);
      const pv = (r: number) =>
        stub * Math.exp(-w * Math.log1p(r)) +
        cashflows(n, 1 + w, coupon, redemption, r).pv;
      if (!yieldMode) return pv(value / f) - earned;
      return solveYield(pv, value + earned, f);
    });
  }
  bond(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(ast.args, state, this.metadata(name), (...args) => {
      const basis = Math.trunc(args.pop()),
        f = Math.trunc(args.pop()),
        start = Math.trunc(args[0]),
        end = Math.trunc(args[1]);
      if (
        ![1, 2, 4].includes(f) ||
        basis < 0 ||
        basis > 4 ||
        start < 1 ||
        end > 2958465 ||
        start >= end
      )
        return invalid();
      const h = this.dateTimeHelper,
        settle = h.numberToSimpleDate(start),
        maturity = h.numberToSimpleDate(end);
      const eom = maturity.day === h.daysInMonth(maturity.year, maturity.month);
      const step = 12 / f;
      // Anchor every coupon to maturity so February never shifts future months.
      const coupon = (back: number) => {
        const index = maturity.year * 12 + maturity.month - 1 - step * back;
        const year = Math.floor(index / 12),
          month = (index % 12) + 1,
          max = h.daysInMonth(year, month);
        return h.dateToNumber({
          year,
          month,
          day: eom ? max : Math.min(max, maturity.day),
        });
      };
      let count = Math.floor(
        ((maturity.year - settle.year) * 12 + maturity.month - settle.month) /
          step,
      );
      if (coupon(count) > start) count++;
      const previous = coupon(count),
        next = coupon(count - 1);
      if (name === "COUPNUM") return count;
      if (name === "COUPPCD") return previous;
      if (name === "COUPNCD") return next;
      const days =
        basis === 1 ? next - previous : (basis === 3 ? 365 : 360) / f;
      if (name === "COUPDAYS") return days;
      let accrued = start - previous,
        remaining = next - start;
      if (basis === 0 || basis === 4) {
        let a = h.numberToSimpleDate(previous),
          b = settle;
        if (basis === 0) [a, b] = h.toBasisUS(a, b);
        accrued =
          360 * (b.year - a.year) +
          30 * (b.month - a.month) +
          (basis === 4
            ? Math.min(30, b.day) - Math.min(30, a.day)
            : b.day - a.day);
        remaining = days - accrued;
      }
      if (name === "COUPDAYBS") return accrued;
      if (name === "COUPDAYSNC") return remaining;
      const [, , rate, value, redemption = 100] = args;
      if (rate < 0 || redemption <= 0 || value < 0) return invalid();
      const payment = (100 * rate) / f,
        interest = (payment * accrued) / days,
        w = remaining / days;
      if (durations.includes(name)) {
        const result = cashflows(count, w, payment, 100, value / f).time / f;
        return name === "MDURATION" ? result / (1 + value / f) : result;
      }
      // Excel applies simple interest when only one coupon remains.
      if (name === "PRICE")
        return (
          (count === 1
            ? (redemption + payment) / (1 + (w * value) / f)
            : cashflows(count, w, payment, redemption, value / f).pv) - interest
        );
      if (!value || w < 0) return invalid();
      const target = value + interest;
      if (count === 1)
        return w > 0
          ? (f * ((redemption + payment) / target - 1)) / w
          : invalid();
      const price = (r: number) =>
        cashflows(count, w, payment, redemption, r).pv;
      return solveYield(price, target, f);
    });
  }
}
HyperFormula.registerFunctionPlugin(Bonds, {
  enGB: Object.fromEntries(
    Object.keys(Bonds.implementedFunctions).map((k) => [k, k]),
  ),
});
