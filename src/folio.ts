// Use only Word formats with an equivalent print counter style.
const styles = new Map([
  ["decimal", "decimal"],
  ["upperRoman", "upper-roman"],
  ["lowerRoman", "lower-roman"],
  ["upperLetter", "upper-alpha"],
  ["lowerLetter", "lower-alpha"],
]);
export function folioFormat(value: string) {
  return styles.has(value) ? value : undefined;
}
export function folioStart(value: unknown) {
  return /^\d{1,5}$/.test(String(value)) && Number(value) <= 32767
    ? Number(value)
    : undefined;
}
export function hasFolios(data) {
  return (
    data.numbers ||
    (data.evenAndOddHeaders && data.evenNumbers) ||
    (data.titlePage && data.firstNumbers)
  );
}
export function printNumber(
  data,
  counter = "page",
  format = data.pageFormat,
  even = false,
) {
  if (!(even ? data.evenNumbers : data.numbers)) return "none";
  const style = styles.get(format) ?? "decimal";
  return (
    "counter(" +
    counter +
    ", " +
    style +
    ")" +
    ((even ? data.evenPageCount : data.pageCount)
      ? ' " / " counter(pages)'
      : "")
  );
}
// CSS resets run on every page matching a named @page rule. Seed a
// distinct counter for each restart on the first physical page instead.
// Increment it only on pages in that numbering sequence.
export function firstIncrement(data, seeds: string[] = []) {
  return hasFolios(data)
    ? "@page :first {counter-increment: page " +
        (folioStart(data.pageStart) ?? 1) +
        " " +
        seeds.join(" ") +
        ";}"
    : "";
}

// A field instruction can span several runs. Cached PAGE, SECTIONPAGES and NUMPAGES
// results between separate and end belong to the old document layout.
export function readFooter(doc: Document) {
  const stack: { code: string; result: boolean; generated: boolean }[] = [];
  let numbers = false,
    pageCount = false,
    sectionCount = false,
    text = "",
    suppress = 0;
  function field(code: string) {
    const kind = /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i
      .exec(code)?.[1]
      .toUpperCase();
    if (kind === "PAGE") numbers = true;
    if (kind === "SECTIONPAGES") sectionCount = true;
    if (kind === "NUMPAGES") pageCount = true;
    return !!kind;
  }
  for (const node of Array.from(doc.getElementsByTagNameNS("*", "*"))) {
    const current = stack.at(-1);
    if (node.localName === "fldSimple")
      field(node.getAttribute("w:instr") ?? "");
    if (node.localName === "fldChar") {
      const type = node.getAttribute("w:fldCharType");
      if (type === "begin")
        stack.push({ code: "", result: false, generated: false });
      if (current && type === "separate" && !current.result) {
        current.result = true;
        current.generated = field(current.code);
        if (current.generated) suppress++;
      }
      if (current && type === "end") {
        if (!current.result) field(current.code);
        if (current.generated) suppress--;
        stack.pop();
      }
    }
    if (current && !current.result && node.localName === "instrText")
      current.code += node.textContent;
    if (node.localName === "t" && !suppress && !node.closest("fldSimple"))
      text += node.textContent;
  }
  return {
    numbers,
    pageCount,
    sectionCount,
    footer: text.replace(
      numbers && sectionCount && pageCount
        ? /\s*\/\s*·\s*total\s*$/i
        : numbers && (pageCount || sectionCount)
          ? /\s*\/\s*$/
          : /\s+$/,
      "",
    ),
  };
}

// Absence links a part to its predecessor. An empty string explicitly
// suppresses inherited text. A footer owns its PAGE, SECTIONPAGES and NUMPAGES fields.
export const runningParts = [
  ["firstHeader", "sectionFirstHeader", "first header"],
  [
    "firstFooter",
    "sectionFirstFooter",
    "first footer",
    "firstNumbers",
    "firstPageCount",
    "firstSectionCount",
  ],
  ["header", "running", "header"],
  ["footer", "sectionFooter", "footer", "numbers", "pageCount", "sectionCount"],
  ["evenHeader", "runningEven", "even header"],
  [
    "evenFooter",
    "sectionEvenFooter",
    "even footer",
    "evenNumbers",
    "evenPageCount",
    "evenSectionCount",
  ],
] as const;
export function sectionFields(previous, ds: DOMStringMap) {
  // First-page parts can link across a section that does not display them.
  // The title-page switch itself belongs only to the current section.
  const fields = { ...previous, titlePage: ds.titlePage === "true" };
  for (const [name, key, , numbers, total, local] of runningParts) {
    if (ds[key] === undefined) continue;
    fields[name] = ds[key];
    if (numbers) {
      fields[numbers] = ds[numbers] === "true";
      fields[total] = ds[total] === "true";
      fields[local] = ds[local] === "true";
    }
  }
  return fields;
}
export function marginContent(fields, even = false) {
  const head = even ? fields.evenHeader : fields.header;
  const foot = even ? fields.evenFooter : fields.footer;
  return (
    '@top-left{content:"' +
    cssString(head) +
    '"}@bottom-left{content:"' +
    cssString(foot) +
    '"}'
  );
}
export const cssString = (s) =>
  Array.from(String(s || ""))
    .map((v) => String.fromCharCode(92) + v.codePointAt(0).toString(16) + " ")
    .join("");

export function folioText(n: number, format: string) {
  if (n < 1 || n > 32767 || !Number.isInteger(n)) return String(n);
  let text = "";
  if (format === "upperRoman" || format === "lowerRoman") {
    for (const [k, v] of [
      [1000, "M"],
      [900, "CM"],
      [500, "D"],
      [400, "CD"],
      [100, "C"],
      [90, "XC"],
      [50, "L"],
      [40, "XL"],
      [10, "X"],
      [9, "IX"],
      [5, "V"],
      [4, "IV"],
      [1, "I"],
    ] as const)
      while (n >= k) {
        text += v;
        n -= k;
      }
  } else if (format === "upperLetter" || format === "lowerLetter") {
    while (n) {
      n--;
      text = String.fromCharCode(65 + (n % 26)) + text;
      n = Math.floor(n / 26);
    }
  } else return String(n);
  return format.startsWith("lower") ? text.toLowerCase() : text;
}

// Chromium's :first matches the document only. Use a section-local counter
// with a one-symbol style and fall back to the normal left/right page text.
export function openingMargins(
  fields,
  leaf: string,
  even: boolean,
  counter: string,
  format: string,
  restart?: number,
) {
  let rules = "";
  const tag = leaf + (even ? "Left" : "Right");
  function style(
    id: string,
    system: string,
    symbol: string,
    fallback?: string,
  ) {
    rules +=
      "@counter-style " +
      id +
      "{system:" +
      system +
      ';symbols:"' +
      cssString(symbol || "\u200b") +
      '";suffix:"";' +
      (fallback ? "fallback:" + fallback + ";" : "") +
      "}";
    return id;
  }
  function text(id: string, first: string, later: string) {
    const base = style(tag + id + "Base", "cyclic", later);
    return (
      "counter(" + leaf + ", " + style(tag + id, "fixed 1", first, base) + ")"
    );
  }
  const head = text(
    "Head",
    fields.firstHeader,
    even ? fields.evenHeader : fields.header,
  );
  const foot = text(
    "Foot",
    fields.firstFooter,
    even ? fields.evenFooter : fields.footer,
  );
  const show = even ? fields.evenNumbers : fields.numbers;
  const count = even ? fields.evenPageCount : fields.pageCount;
  let number = printNumber(fields, counter, format, even);
  if (restart != null && !!show !== !!fields.firstNumbers && !count) {
    const fallback = show
      ? (styles.get(format) ?? "decimal")
      : style(tag + "Empty", "cyclic", "");
    const symbol = fields.firstNumbers ? folioText(restart, format) : "";
    number =
      "counter(" +
      counter +
      ", " +
      style(tag + "Number", "fixed " + restart, symbol, fallback) +
      ")";
  }
  return {
    rules,
    content:
      "@top-left{content:" +
      head +
      "}@bottom-left{content:" +
      foot +
      "}@bottom-right{content:" +
      number +
      "}",
  };
}

// Section length is independent of the printed page number and its format.
export function folioLabel(
  page: string,
  show: boolean,
  documentTotal: boolean,
  sectionTotal: boolean,
  length: number,
  count: number,
) {
  const parts = [];
  if (show) parts.push(page);
  if (sectionTotal) parts.push(String(length));
  if (documentTotal && !sectionTotal) parts.push(String(count));
  return (
    parts.join(" / ") +
    (documentTotal && sectionTotal ? " · " + count + " total" : "")
  );
}
