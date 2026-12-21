// Scale the probability at the mode to one and walk down both tails.
// This avoids overflowing factorials and subtracting nearly equal CDFs.
export function binomialRange(
  trials: number,
  p: number,
  first: number,
  last = first,
) {
  const n = Math.trunc(trials),
    a = Math.trunc(first),
    b = Math.trunc(last);
  if (n < 0 || n > 1000000 || p < 0 || p > 1 || a < 0 || b < a || b > n) return;
  if (p === 0) return Number(a === 0);
  if (p === 1) return Number(b === n);
  if (a === 0 && b === n) return 1;
  const mode = Math.min(n, Math.floor((n + 1) * p));
  let total = 1,
    selected = Number(mode >= a && mode <= b);
  for (const direction of [-1, 1]) {
    let term = 1;
    for (let k = mode; direction < 0 ? k > 0 : k < n;) {
      term *=
        direction < 0
          ? (k * (1 - p)) / ((n - k + 1) * p)
          : ((n - k) * p) / ((k + 1) * (1 - p));
      if (term < 1e-310) break;
      k += direction;
      total += term;
      if (k >= a && k <= b) selected += term;
    }
  }
  return selected / total;
}
