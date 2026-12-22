import { column, rowNum } from "./coordinates";
import { spillSyntax } from "./spillReferences";

export function spillAnchor(ref: unknown): ref is `${string}#` {
  if (typeof ref !== "string" || !/^[A-Z]{1,3}[1-9]\d{0,6}#$/.test(ref))
    return false;
  const key = ref.slice(0, -1);
  return column(key) < 16384 && rowNum(key) <= 1048576;
}

export function spillDefinition(formula: string) {
  const match =
    /^(?:'((?:[^']|'')+)'|([\p{L}\p{N}_.]+))!\$([A-Z]{1,3})\$([1-9]\d{0,6})#$/iu.exec(
      spillSyntax(formula, false),
    );
  if (!match) return;
  const ref = match[3].toUpperCase() + match[4] + "#";
  if (spillAnchor(ref))
    return { sheet: (match[1] ?? match[2]).replaceAll("''", "'"), ref };
}
export function qualifiedSpill(sheet: string, ref: string) {
  return (
    "'" +
    sheet.replaceAll("'", "''") +
    "'!" +
    ref.replace(/^([A-Z]+)(\d+)/, (_, c, r) => "$" + c + "$" + r)
  );
}

// Expand only during evaluation, after LET and LAMBDA have resolved their
// local variables. The stored formula keeps the user's original name.
export function spillNames(sheets) {
  const refs = new Map<string, string>();
  for (const sheet of sheets)
    for (const [name, ref] of Object.entries(sheet.names ?? {})) {
      if (spillAnchor(ref))
        refs.set(name.toUpperCase(), qualifiedSpill(sheet.name, ref));
    }
  return (text: string) => {
    if (!refs.size || typeof text !== "string" || !text.startsWith("="))
      return text;
    return text.replace(
      /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]*\]|(?<![\p{L}\p{N}_.!$\\])([\p{L}_\\][\p{L}\p{N}_.\\]*)(?![\p{L}\p{N}_.!$\\]|\s*[([])/gu,
      (all, name) => (name ? (refs.get(name.toUpperCase()) ?? all) : all),
    );
  };
}
