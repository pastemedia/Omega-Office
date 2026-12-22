import type { HyperFormula, SimpleCellAddress } from "hyperformula";
import { column, letter, rowNum } from "./coordinates";

// Match the entire qualified address before skipping quoted worksheet names.
// A string such as "B1#" or a structured column name is never an address.
const address = String.raw`(?:(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?\$?[A-Z]{1,3}\$?[1-9]\d{0,6}`;
const literal = String.raw`"(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]*\]`;
const boundary = String.raw`(?<![\p{L}\p{N}_.!$\]])`;
const excel = new RegExp(
  boundary + String.raw`_xlfn\.ANCHORARRAY\(\s*(${address})\s*\)|${literal}`,
  "giu",
);
const hash = new RegExp(boundary + "(" + address + ")#|" + literal, "giu");
const directSpill = new RegExp("^=" + address + "#$", "iu");

export function hasSpill(text: string) {
  return (
    typeof text === "string" &&
    text.includes("#") &&
    [...text.matchAll(hash)].some((match) => match[1])
  );
}
export function spillSyntax(text: string, writing: boolean) {
  if (writing && !text.includes("#")) return text;
  if (!writing && !/ANCHORARRAY/i.test(text)) return text;
  return text.replace(writing ? hash : excel, (whole, ref) =>
    !ref ? whole : writing ? "_xlfn.ANCHORARRAY(" + ref + ")" : ref + "#",
  );
}
export function bindSpills(
  formula: string,
  h: HyperFormula,
  origin: SimpleCellAddress,
  sheets,
) {
  let found = false;
  if (!formula.includes("#")) return { found, expression: formula };
  const expression = formula.replace(hash, (whole, ref) => {
    if (!ref) return whole;
    found = true;
    const cut = ref.lastIndexOf("!");
    const name = ref.slice(0, cut).replace(/^'|'$/g, "").replaceAll("''", "'");
    const sheet =
      cut < 0
        ? origin.sheet
        : sheets.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
    const key = ref
      .slice(cut + 1)
      .replaceAll("$", "")
      .toUpperCase();
    const col = column(key),
      row = rowNum(key) - 1;
    if (sheet < 0 || col >= 16384 || row >= 1048576) return "#REF!";
    const start = { sheet, col, row };
    const source = sheets[sheet].cells[key];
    if (
      typeof source !== "string" ||
      !source.startsWith("=") ||
      sheets[sheet].formats?.[key] === "@"
    )
      return "#REF!";
    const range = h.arrayMapping.getArrayByCorner(start)?.getRangeOrUndef();
    const value = h.getCellValue(start);
    if (value && typeof value === "object") return "#REF!";
    // One-cell dynamic outputs are stored as ordinary formula vertices.
    if (
      !range &&
      !arrayCall.test(expandTrim(source)) &&
      !directSpill.test(source)
    )
      return "#REF!";
    const end = range?.end ?? start;
    const prefix =
      cut < 0 ? "" : "'" + sheets[sheet].name.replaceAll("'", "''") + "'!";
    return (
      prefix +
      key +
      (end.col === col && end.row === row
        ? ""
        : ":" + letter(end.col) + (end.row + 1))
    );
  });
  return { found, expression };
}
const arrayCall =
  /^=(TRANSPOSE|GROUPBY|PIVOTBY|TRIMRANGE|TEXTSPLIT|MAP|BYROW|BYCOL|MAKEARRAY|SCAN|LET|LAMBDA|MODE\.MULT|XLOOKUP|FREQUENCY|LINEST|LOGEST|TREND|GROWTH|MINVERSE|UNIQUE|FILTER|SORT|SORTBY|SEQUENCE|RANDARRAY|HSTACK|VSTACK|TAKE|DROP|CHOOSEROWS|CHOOSECOLS|WRAPROWS|WRAPCOLS|EXPAND|TOROW|TOCOL)\(/i;
export const arrayFormula = {
  test: (value: string) => arrayCall.test(expandTrim(value)) || hasSpill(value),
};

// Both dots apply to both axes. A leading dot drops leading blanks,
// a trailing dot drops trailing blanks. Leave quoted content untouched.
const qualified = String.raw`(?:(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?`;
const endPoint = String.raw`(?:\$?[A-Z]{1,3}(?:\$?[1-9]\d{0,6})?|\$?[1-9]\d{0,6})`;
const trimRef = new RegExp(
  boundary +
    String.raw`(${qualified}${endPoint})(\.:\.?|:\.)(${endPoint})(?![\p{L}\p{N}_.$!])|${literal}`,
  "giu",
);
export function expandTrim(text: string) {
  if (
    typeof text !== "string" ||
    (!text.includes(".:") && !text.includes(":."))
  )
    return text;
  return text.replace(trimRef, (all, a, op, b) => {
    if (!op) return all;
    const mode = op === ".:" ? 1 : op === ":." ? 2 : 3;
    return "TRIMRANGE(" + a + ":" + b + "," + mode + "," + mode + ")";
  });
}
