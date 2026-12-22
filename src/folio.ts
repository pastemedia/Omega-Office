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
  return data.numbers || (data.evenAndOddHeaders && data.evenNumbers);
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

// A field instruction can span several runs. Cached PAGE and NUMPAGES
// results between separate and end belong to the old document layout.
export function readFooter(doc: Document) {
  const stack: { code: string; result: boolean; generated: boolean }[] = [];
  let numbers = false,
    pageCount = false,
    text = "",
    suppress = 0;
  function field(code: string) {
    const kind = /^\s*(PAGE|NUMPAGES)\b/i.exec(code)?.[1].toUpperCase();
    if (kind === "PAGE") numbers = true;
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
    footer: text.replace(numbers && pageCount ? /\s*\/\s*$/ : /\s+$/, ""),
  };
}

// Absence links a part to its predecessor. An empty string explicitly
// suppresses inherited text. A footer owns its PAGE and NUMPAGES fields.
export const runningParts = [
  ["header", "running", "header"],
  ["footer", "sectionFooter", "footer", "numbers", "pageCount"],
  ["evenHeader", "runningEven", "even header"],
  [
    "evenFooter",
    "sectionEvenFooter",
    "even footer",
    "evenNumbers",
    "evenPageCount",
  ],
] as const;
export function sectionFields(previous, ds: DOMStringMap) {
  const fields = { ...previous };
  for (const [name, key, , numbers, total] of runningParts) {
    if (ds[key] === undefined) continue;
    fields[name] = ds[key];
    if (numbers) {
      fields[numbers] = ds[numbers] === "true";
      fields[total] = fields[numbers] && ds[total] === "true";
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
