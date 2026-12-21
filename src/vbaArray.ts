import { each } from "./workbookTools";

type Bounds = { lo: number; hi: number };
export function arrayBounds(
  args: string[],
  base: number,
  value: (raw: string) => any,
): Bounds[] {
  if (args.length > 2) throw Error("Use one or two array dimensions");
  return args.map((raw) => {
    const parts = raw.split(/\s+To\s+/i);
    if (parts.length > 2) throw Error("Invalid array bounds");
    const lo = parts.length === 2 ? value(parts[0]) : base,
      hi = value(parts.at(-1));
    if (
      ![lo, hi].every(
        (n) => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647,
      ) ||
      hi < lo
    )
      throw Error("Invalid array bounds");
    return { lo, hi };
  });
}

// Range snapshots are one-based and rectangular. Declared Variant arrays
// can have other lower bounds. An empty shape represents an unallocated array.
export class WorksheetArray {
  private constructor(
    private shape: Bounds[],
    private data: any[],
    readonly fixed = false,
  ) {}
  static pending() {
    return new WorksheetArray([], []);
  }
  static capture(r, read, spend) {
    const values = [];
    each(r, (key, x, y) => {
      spend();
      values.push(read(key, x, y) ?? null);
    });
    return new WorksheetArray(
      [
        { lo: 1, hi: r.bottom - r.y + 1 },
        { lo: 1, hi: r.right - r.x + 1 },
      ],
      values,
    );
  }
  static vector(values: any[], base: number, spend) {
    return new WorksheetArray(
      [{ lo: base, hi: base + values.length - 1 }],
      values.map((v) => {
        spend();
        return v;
      }),
    );
  }
  static allocate(
    shape: Bounds[],
    spend,
    prior?: WorksheetArray,
    fixed = false,
  ) {
    if (
      prior?.shape.length &&
      (shape.length !== prior.shape.length ||
        shape.some(
          ({ lo, hi }, i) =>
            lo !== prior.shape[i].lo ||
            (i < shape.length - 1 && hi !== prior.shape[i].hi),
        ))
    )
      throw Error("ReDim Preserve can only change the last upper bound");
    const size = shape.reduce((n, b) => n * (b.hi - b.lo + 1), 1);
    if (size > 20000) throw Error("Use up to 20,000 array elements");
    const result = new WorksheetArray(shape, [], fixed);
    for (let i = 0; i < size; i++) {
      spend();
      const col = i % result.columns,
        row = Math.floor(i / result.columns);
      result.data.push(
        prior && prior.shape.length && col < prior.columns
          ? prior.data[row * prior.columns + col]
          : null,
      );
    }
    return result;
  }
  erase(spend) {
    return this.fixed
      ? WorksheetArray.allocate(this.shape, spend, undefined, true)
      : WorksheetArray.pending();
  }
  get dimensions() {
    return this.shape.length;
  }
  get rows() {
    return this.shape.length === 2
      ? this.bound(1) - this.bound(1, true) + 1
      : 1;
  }
  get columns() {
    const d = this.shape.length;
    return this.bound(d) - this.bound(d, true) + 1;
  }
  cell(row, col) {
    return this.data[row * this.columns + col];
  }
  *items() {
    // VBA enumerates the first dimension fastest.
    for (let c = 0; c < this.columns; c++)
      for (let r = 0; r < this.rows; r++) yield this.cell(r, c);
  }
  forEach(include) {
    for (const item of this.items()) include(item);
  }
  copy(spend) {
    return new WorksheetArray(
      this.shape,
      this.data.map((v) => {
        spend();
        return v;
      }),
    );
  }
  bound(dim, lower = false) {
    if (!Number.isInteger(dim) || dim < 1 || dim > this.shape.length)
      throw Error("Invalid or unallocated array dimension");
    const b = this.shape[dim - 1];
    return lower ? b.lo : b.hi;
  }
  index(args) {
    if (!args.length || args.length !== this.shape.length)
      throw Error("Array subscript out of range");
    return this.shape.reduce((index, { lo, hi }, i) => {
      const n = args[i];
      if (!Number.isInteger(n) || n < lo || n > hi)
        throw Error("Array subscript out of range");
      return index * (hi - lo + 1) + n - lo;
    }, 0);
  }
  get(args) {
    return this.data[this.index(args)];
  }
  set(args, v) {
    this.data[this.index(args)] = v;
  }
}
