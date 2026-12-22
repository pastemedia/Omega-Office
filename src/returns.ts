// Evaluate the net present value in log-rate space. Scaling all terms by
// the same positive factor avoids overflow near a return of -100 percent.
export function internalReturn(
  values: number[],
  periods: number[],
  guess: number,
  spend?: (cost: number) => void,
): number | null {
  if (!Number.isFinite(guess) || guess <= -1 || values.length < 2) return null;
  let positive = false,
    negative = false,
    max = 0,
    minTime = Infinity,
    maxTime = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!v) continue;
    positive ||= v > 0;
    negative ||= v < 0;
    max = Math.max(max, Math.abs(v));
    minTime = Math.min(minTime, periods[i]);
    maxTime = Math.max(maxTime, periods[i]);
  }
  if (!positive || !negative || minTime === maxTime) return null;
  const scaled = values.map((v) => v / max);
  const npv = (x: number) => {
    spend?.(scaled.length);
    let total = 0,
      slope = 0,
      scale = 0;
    const anchor = x >= 0 ? minTime : maxTime;
    for (let i = 0; i < scaled.length; i++) {
      if (!scaled[i]) continue;
      const amount = scaled[i] * Math.exp(-(periods[i] - anchor) * x);
      total += amount;
      slope -= amount * periods[i];
      scale += Math.abs(amount);
    }
    return { total, slope, scale };
  };
  const result = (x: number) => {
    const rate = Math.expm1(x);
    return rate <= -1 || !Number.isFinite(rate)
      ? null
      : Math.abs(rate) < 1e-14
        ? 0
        : rate;
  };
  let x = Math.log1p(guess);
  for (let i = 0; i < 40; i++) {
    const { total, slope, scale } = npv(x);
    if (scale && Math.abs(total) <= scale * 1e-13) return result(x);
    if (!slope) break;
    const next = x - total / slope;
    if (next === x || next < -36 || next > 700) break;
    x = next;
  }
  // A poor starting guess can stall Newton iteration for conventional cash flows.
  let lo = -36,
    hi = 700;
  const sign = Math.sign(npv(lo).total);
  if (!sign || sign === Math.sign(npv(hi).total)) return null;
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2;
    const { total, scale } = npv(mid);
    if (scale && Math.abs(total) <= scale * 1e-12) return result(mid);
    if (Math.sign(total) === sign) lo = mid;
    else hi = mid;
  }
  return null;
}
