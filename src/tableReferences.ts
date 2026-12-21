import { inside, rectangle } from "./ranges";
import { letter } from "./coordinates";
import type { SimpleCellAddress } from "hyperformula";

const identifier = /^[\p{L}_\\][\p{L}\p{N}_.\\]*/u;
const part = /\[((?:'['#@\[\]]|[^\[\]])+)\]/g;
const columnName = (s: string) =>
  s.replace(/'(['#@\[\]])/g, "$1").toLowerCase();
export class TableReferences {
  private tables = new Map<
    string,
    {
      sheet: number;
      totals: boolean;
      prefix: string;
      box: ReturnType<typeof rectangle>;
      columns: string[];
    }
  >();
  readonly signature: string;
  constructor(sheets) {
    sheets.forEach((s, sheet) => {
      for (const t of s.tables ?? []) {
        const box = rectangle(t.ref ?? "");
        if (!box || box.size > 20000 || !t.name) continue;
        const columns = Array.from({ length: box.right - box.x + 1 }, (_, i) =>
          String(s.cells[letter(box.x + i) + (box.y + 1)] ?? "").toLowerCase(),
        );
        this.tables.set(t.name.toLowerCase(), {
          sheet,
          totals: !!t.totalsRow,
          prefix: "'" + s.name.replaceAll("'", "''") + "'!",
          box,
          columns,
        });
      }
    });
    this.signature = JSON.stringify([...this.tables]);
  }
  // Return only addresses assembled from verified table bounds.
  reference(name: string, spec: string, origin: SimpleCellAddress) {
    const t = name
      ? this.tables.get(name.toLowerCase())
      : [...this.tables.values()].find(
          (v) =>
            v.sheet === origin.sheet && inside(v.box, origin.col, origin.row),
        );
    if (!t) return "#REF!";
    const { box, columns } = t;
    let top = box.y + 1,
      bottom = box.bottom - Number(t.totals),
      left = box.x,
      right = box.right;
    let mode = spec.startsWith("[@") ? "#this row" : "";
    const fields: string[] = [];
    const parts = [...spec.matchAll(part)];
    if (spec && !parts.length) return "#REF!";
    for (const [, value] of parts) {
      const raw = value.startsWith("@") ? value.slice(1) : value;
      if (raw.startsWith("#")) {
        if (mode) return "#REF!";
        mode = raw.toLowerCase();
      } else if (raw) fields.push(columnName(raw));
    }
    if (fields.length > 2 || (fields.length === 2 && !/\]\s*:\s*\[/.test(spec)))
      return "#REF!";
    if (fields.length) {
      const first = columns.indexOf(fields[0]),
        last = columns.indexOf(fields.at(-1));
      if (first < 0 || last < first) return "#REF!";
      left += first;
      right = box.x + last;
    }
    switch (mode) {
      case "#totals":
        if (!t.totals) return "#REF!";
        top = bottom = box.bottom;
        break;
      case "#all":
        bottom = box.bottom;
        top = box.y;
        break;
      case "#headers":
        top = bottom = box.y;
        break;
      case "#this row":
        if (origin.row < top || origin.row > bottom) return "#VALUE!";
        top = bottom = origin.row;
        break;
      case "":
      case "#data":
        break;
      default:
        return "#REF!";
    }
    if (top > bottom) return "#REF!";
    const a = "$" + letter(left) + "$" + (top + 1),
      b = "$" + letter(right) + "$" + (bottom + 1);
    return (
      (t.sheet === origin.sheet ? "" : t.prefix) + a + (a === b ? "" : ":" + b)
    );
  }
  // Consume an entire bracket expression, including nested column names.
  private end(text: string, start: number) {
    let depth = 0;
    for (let i = start; i < text.length; i++) {
      if (text[i] === "'" && /['#@\[\]]/.test(text[i + 1])) {
        i++;
        continue;
      }
      if (text[i] === "[") depth++;
      if (text[i] === "]" && --depth === 0) return i + 1;
    }
    return -1;
  }
  indirect(text: string, origin: SimpleCellAddress) {
    const name = identifier.exec(text)?.[0] ?? "";
    if (!this.tables.has(name.toLowerCase()) && name) return;
    if (name && text === name) return this.reference(name, "", origin);
    if (
      text[name.length] === "[" &&
      this.end(text, name.length) === text.length
    )
      return this.reference(name, text.slice(name.length), origin);
  }
  rename(
    text: string,
    origin: SimpleCellAddress,
    table: string,
    old: string,
    title: string,
  ) {
    const target = this.tables.get(table.toLowerCase());
    const local =
      target &&
      target.sheet === origin.sheet &&
      inside(target.box, origin.col, origin.row);
    const escaped = title.replace(/['#@\[\]]/g, (c) => "'" + c);
    return this.rewrite(text, (name, spec) => {
      if (name ? name.toLowerCase() !== table.toLowerCase() : !local)
        return name + spec;
      return (
        name +
        spec.replace(part, (token, value) => {
          const row = value.startsWith("@");
          const raw = row ? value.slice(1) : value;
          if (raw.startsWith("#") || columnName(raw) !== old.toLowerCase())
            return token;
          return row ? "[@[" + escaped + "]]" : "[" + escaped + "]";
        })
      );
    });
  }
  expand(text: string, origin: SimpleCellAddress) {
    return this.rewrite(text, (name, spec) =>
      this.reference(name, spec, origin),
    );
  }
  private rewrite(
    text: string,
    replace: (name: string, spec: string) => string,
  ) {
    if (!this.tables.size || typeof text !== "string" || text[0] !== "=")
      return text;
    const tokens =
      /"(?:[^"]|"")*"|'(?:[^']|'')*'|[\p{L}_\\][\p{L}\p{N}_.\\]*|\[/gu;
    let out = "",
      last = 0,
      token;
    while ((token = tokens.exec(text))) {
      if (/^["']/.test(token[0])) continue;
      const name = token[0] === "[" ? "" : token[0];
      const pos = token.index + name.length;
      const bracket = text[pos] === "[";
      if (
        !bracket &&
        (!this.tables.has(name.toLowerCase()) || /[!(]/.test(text[pos]))
      )
        continue;
      const stop = bracket ? this.end(text, pos) : pos;
      if (stop < 0) return text;
      out +=
        text.slice(last, token.index) + replace(name, text.slice(pos, stop));
      last = tokens.lastIndex = stop;
    }
    return out + text.slice(last);
  }
}
