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

class Bonds extends FunctionPlugin {
  static implementedFunctions: any = {
    ...properties(dates, 3),
    ...properties(durations, 5),
    ...properties(["PRICE", "YIELD"], 6),
  };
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
    });
  }
}
HyperFormula.registerFunctionPlugin(Bonds, {
  enGB: Object.fromEntries(
    Object.keys(Bonds.implementedFunctions).map((k) => [k, k]),
  ),
});
