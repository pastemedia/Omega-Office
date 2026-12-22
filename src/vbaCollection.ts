import { argumentsAt } from "./vbaStatements";

// Collections live only for one macro run. Charge array shifts and keyed
// searches to the same work budget as loops and range reads.
export class VbaCollection {
  private entries: { item: any; key?: string }[] = [];
  private keys = new Set<string>();
  private readers = 0;
  constructor(private spend: () => void) {}
  get count() {
    return this.entries.length;
  }
  private position(index: unknown) {
    if (typeof index === "string") {
      const key = index.toLowerCase();
      const i = this.entries.findIndex((entry) => {
        this.spend();
        return entry.key === key;
      });
      if (i >= 0) return i;
    } else if (
      typeof index === "number" &&
      Number.isInteger(index) &&
      index >= 1 &&
      index <= this.count
    )
      return index - 1;
    throw Error("Collection index or key not found");
  }
  item(index: unknown) {
    return this.entries[this.position(index)].item;
  }
  *items() {
    this.readers++;
    try {
      for (const entry of this.entries) yield entry.item;
    } finally {
      this.readers--;
    }
  }
  change(
    remove: boolean,
    raw: string,
    evaluate: (s: string) => any,
    scalar: (v: any) => any,
  ) {
    if (this.readers) throw Error("Do not modify a Collection during For Each");
    const { args, rest } = argumentsAt(raw);
    const fields = remove ? ["index"] : ["item", "key", "before", "after"];
    const slots = new Map<number, any>();
    let named = false;
    if (rest || args.length > fields.length)
      throw Error("Invalid Collection arguments");
    for (const [i, arg] of args.entries()) {
      const match = arg.match(/^([a-z_]\w*)\s*:=\s*(.+)$/i);
      if (!match && named) throw Error("Expected a named argument");
      if (match) named = true;
      const slot = match ? fields.indexOf(match[1].toLowerCase()) : i;
      if (slot < 0 || slots.has(slot))
        throw Error("Unknown or repeated Collection argument");
      if (arg) {
        const value = evaluate(match ? match[2] : arg);
        slots.set(slot, slot === 0 && !remove ? value : scalar(value));
      }
    }
    if (!slots.has(0)) throw Error("Missing Collection " + fields[0]);
    if (remove) {
      const i = this.position(slots.get(0));
      for (let j = i; j < this.count; j++) this.spend();
      const [entry] = this.entries.splice(i, 1);
      if (entry.key !== undefined) this.keys.delete(entry.key);
    } else {
      if (this.count >= 20000) throw Error("Collection size limit reached");
      if (slots.has(2) && slots.has(3))
        throw Error("Choose either Before or After");
      const key = slots.has(1) ? String(slots.get(1)).toLowerCase() : undefined;
      if (key !== undefined && (!key || this.keys.has(key)))
        throw Error("Expected a unique, nonempty Collection key");
      const i = slots.has(2)
        ? this.position(slots.get(2))
        : slots.has(3)
          ? this.position(slots.get(3)) + 1
          : this.count;
      for (let j = i; j <= this.count; j++) this.spend();
      this.entries.splice(i, 0, { item: slots.get(0), key });
      if (key !== undefined) this.keys.add(key);
    }
  }
}
