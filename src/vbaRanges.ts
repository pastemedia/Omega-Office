import { rectangle } from "./ranges";
import { each, keyAt } from "./workbookTools";
import { letter, COLUMNS } from "./coordinates";

type Rect = NonNullable<ReturnType<typeof rectangle>>;
export class SheetRange {
  constructor(readonly rect: Rect) {}
}
export function requireRange(obj): Rect {
  if (!(obj instanceof SheetRange)) throw Error("Expected a worksheet range");
  return obj.rect;
}
export function reference(text: string) {
  if (
    !/^\$?[a-z]{1,3}\$?[1-9]\d{0,6}(?::\$?[a-z]{1,3}\$?[1-9]\d{0,6})?$/i.test(
      text,
    )
  )
    throw Error("Invalid range");
  const r = rectangle(text.replace(/\$(?=[A-Za-z0-9])/g, ""));
  if (!r) throw Error("Invalid range");
  return new SheetRange(r);
}
export function region(x: number, y: number, w = 1, h = 1) {
  if (
    ![x, y, w, h].every(Number.isSafeInteger) ||
    x < 0 ||
    y < 0 ||
    w < 1 ||
    h < 1 ||
    x + w > COLUMNS ||
    y + h > 1048576
  )
    throw Error("Range outside worksheet");
  return reference(keyAt(x, y) + ":" + keyAt(x + w - 1, y + h - 1));
}
export function member(id: string, obj, args, read) {
  if (id === ".count" && !args.length && obj instanceof Axis) return obj.count;
  const r = requireRange(obj),
    w = r.right - r.x + 1,
    h = r.bottom - r.y + 1;
  if (!args.length) {
    switch (id) {
      case ".value":
      case ".value2":
        return read(obj);
      case ".row":
        return r.y + 1;
      case ".column":
        return r.x + 1;
      case ".count":
        return r.size;
      case ".cells":
        return obj;
      case ".rows":
        return new Axis(h);
      case ".columns":
        return new Axis(w);
      case ".address": {
        const address = (x, y) => "$" + letter(x) + "$" + (y + 1);
        return (
          address(r.x, r.y) +
          (r.size === 1 ? "" : ":" + address(r.right, r.bottom))
        );
      }
    }
  }
  if (args.length === 1 || args.length === 2) {
    const [a, b] = args;
    if (id === ".offset") return region(r.x + (b ?? 0), r.y + (a ?? 0), w, h);
    if (id === ".resize") return region(r.x, r.y, b ?? w, a ?? h);
    if (id === ".cells") {
      if (
        !Number.isInteger(a) ||
        a < 1 ||
        (b != null && (!Number.isInteger(b) || b < 1))
      )
        throw Error("Invalid Cells indices");
      return b == null
        ? region(r.x + ((a - 1) % w), r.y + Math.floor((a - 1) / w))
        : region(r.x + b - 1, r.y + a - 1);
    }
  }
  throw Error("Unsupported range member " + id);
}
export class Axis {
  constructor(readonly count: number) {}
}
export function aggregate(id, args, read, spend) {
  if (
    !args.length ||
    ![
      "sum",
      "average",
      "min",
      "max",
      "count",
      "counta",
      "product",
      "median",
    ].includes(id)
  )
    throw Error("Unsupported worksheet function " + id);
  let count = 0,
    total = 0,
    product = 1,
    min = Infinity,
    max = -Infinity,
    nonempty = 0;
  const sample = [];
  function include(v) {
    spend();
    if (v == null) return;
    nonempty++;
    if (typeof v !== "number") return;
    count++;
    total += v;
    product *= v;
    min = Math.min(min, v);
    max = Math.max(max, v);
    if (id === "median") sample.push(v);
  }
  for (const arg of args) {
    if (arg instanceof SheetRange)
      each(arg.rect, (k, x, y) => include(read(k, x, y)));
    else include(arg);
  }
  switch (id) {
    case "sum":
      return total;
    case "count":
      return count;
    case "counta":
      return nonempty;
    case "product":
      return count ? product : 0;
    case "max":
      return count ? max : 0;
    case "min":
      return count ? min : 0;
    case "average":
      if (count) return total / count;
      break;
    case "median":
      if (count) {
        sample.sort((a, b) => a - b);
        return (sample[(count - 1) >> 1] + sample[count >> 1]) / 2;
      }
      break;
  }
  throw Error("Expected numeric values for " + id);
}
