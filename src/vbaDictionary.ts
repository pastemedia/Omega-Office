import { WorksheetArray } from "./vbaArray";
import { argumentsAt } from "./vbaStatements";

type Scalar = string | number | boolean;
type Entry = { key: Scalar; value: Scalar | null };
function checked(x: unknown): Scalar {
  if (
    typeof x === "string" ||
    typeof x === "boolean" ||
    (typeof x === "number" && Number.isFinite(x))
  )
    return x;
  throw Error("Expected a scalar Dictionary key or item");
}

// A workbook never gets a host object. Separate the lookup index from
// iteration order so that renaming a key does not move its item.
export class VbaDictionary {
  private order = new Set<Entry>();
  private lookup = new Map<Scalar, Entry>();
  private readers = 0;
  private mode = 0;
  constructor(
    private spend: () => void,
    private fold: boolean,
  ) {}
  private index(key: Scalar) {
    this.spend();
    return typeof key === "string" &&
      (this.mode === 1 || (this.mode === -1 && this.fold))
      ? key.toLowerCase()
      : key;
  }
  private writable() {
    if (this.readers)
      throw Error("Do not change Dictionary keys during For Each");
  }
  private put(key: Scalar, value: Scalar | null, add = false) {
    const index = this.index(key),
      prior = this.lookup.get(index);
    if (prior) {
      if (add) throw Error("Duplicate Dictionary key");
      prior.value = value;
      return;
    }
    this.writable();
    if (this.order.size >= 20000) throw Error("Dictionary size limit reached");
    const entry = { key, value };
    this.order.add(entry);
    this.lookup.set(index, entry);
  }
  *items() {
    this.readers++;
    try {
      for (const entry of this.order) yield entry.key;
    } finally {
      this.readers--;
    }
  }
  read(name: string, args: any[], scalar: (x: any) => any) {
    if (!args.length) {
      if (name === ".count") return this.order.size;
      if (name === ".comparemode") return this.mode;
      if (name === ".keys" || name === ".items")
        return WorksheetArray.vector(
          Array.from(this.order, (e) => (name === ".keys" ? e.key : e.value)),
          0,
          this.spend,
        );
    }
    if (args.length === 1 && (name === ".exists" || name === ".item")) {
      const key = checked(scalar(args[0])),
        entry = this.lookup.get(this.index(key));
      if (name === ".exists") return !!entry;
      if (!entry) this.put(key, null);
      return entry?.value ?? null;
    }
    throw Error("Invalid Dictionary property or arguments");
  }
  change(name: string, raw: string, value: (text: string) => any) {
    if (name === "comparemode") {
      if (this.order.size)
        throw Error("Set CompareMode before adding Dictionary keys");
      const mode = value(raw);
      if (![-1, 0, 1].includes(mode))
        throw Error("Expected a Dictionary comparison mode");
      this.mode = mode;
      return;
    }
    if (name === "removeall") {
      if (raw && !/^\(\s*\)$/.test(raw))
        throw Error("RemoveAll takes no arguments");
      this.writable();
      this.order.clear();
      this.lookup.clear();
      return;
    }
    if (!raw.startsWith("(")) throw Error("Expected Dictionary arguments");
    const { args, rest } = argumentsAt(raw);
    const assignment = name === "key" || name === "item";
    if (
      args.length !== (name === "add" ? 2 : 1) ||
      args.some((a) => !a) ||
      (assignment ? !/^=\s*\S/.test(rest) : !!rest)
    )
      throw Error("Invalid Dictionary arguments");
    const slots = new Map<string, Scalar>();
    let named = false;
    for (const [i, arg] of args.entries()) {
      const match = arg.match(/^([a-z_]\w*)\s*:=\s*(.+)$/i);
      if (named && !match) throw Error("Expected a named argument");
      if (match) named = true;
      const slot = match ? match[1].toLowerCase() : i ? "item" : "key";
      if (
        slots.has(slot) ||
        (slot !== "key" && !(slot === "item" && name === "add"))
      )
        throw Error("Invalid Dictionary argument name");
      slots.set(slot, checked(value(match ? match[2] : arg)));
    }
    const key = slots.get("key");
    if (name === "add") return this.put(key, slots.get("item"), true);
    if (name === "item")
      return this.put(key, checked(value(rest.slice(1).trim())));
    this.writable();
    const index = this.index(key),
      entry = this.lookup.get(index);
    if (!entry) throw Error("Dictionary key not found");
    if (name === "remove") {
      this.lookup.delete(index);
      this.order.delete(entry);
      return;
    }
    const next = checked(value(rest.slice(1).trim())),
      target = this.index(next);
    if (target !== index && this.lookup.has(target))
      throw Error("Duplicate Dictionary key");
    this.lookup.delete(index);
    entry.key = next;
    this.lookup.set(target, entry);
  }
}
