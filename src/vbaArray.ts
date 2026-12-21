import { each } from "./workbookTools";

// A Range.Value snapshot always has two one-based dimensions, even for a
// single row or column. Only scalar cells may enter the snapshot.
export class WorksheetArray {
  private constructor(
    readonly rows: number,
    readonly columns: number,
    private data: any[],
  ) {}
  static capture(r, read, spend) {
    const values = [];
    each(r, (key, x, y) => {
      spend();
      values.push(read(key, x, y) ?? null);
    });
    return new WorksheetArray(r.bottom - r.y + 1, r.right - r.x + 1, values);
  }
  forEach(include) {
    this.data.forEach((v) => include(v));
  }
  copy(spend) {
    return new WorksheetArray(
      this.rows,
      this.columns,
      this.data.map((v) => {
        spend();
        return v;
      }),
    );
  }
  bound(dim) {
    if (dim === 1) return this.rows;
    if (dim === 2) return this.columns;
    throw Error("Use array dimension 1 or 2");
  }
  index(args) {
    const [row, col] = args;
    if (
      args.length !== 2 ||
      !Number.isSafeInteger(row) ||
      !Number.isSafeInteger(col) ||
      row < 1 ||
      col < 1 ||
      row > this.rows ||
      col > this.columns
    )
      throw Error("Array subscript out of range");
    return (row - 1) * this.columns + col - 1;
  }
  get(args) {
    return this.data[this.index(args)];
  }
  set(args, v) {
    this.data[this.index(args)] = v;
  }
}
