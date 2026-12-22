export type NamedFunction = { name: string; formula: string };
export const workbookFunctions = (data): NamedFunction[] =>
  data.find((s) => s.functions?.length)?.functions ?? [];
export function validFunctions(list: NamedFunction[]) {
  return (
    Array.isArray(list) &&
    list.length <= 256 &&
    list.every(
      (f) =>
        typeof f?.name === "string" &&
        /^[\p{L}_\\][\p{L}\p{N}_.\\]{0,254}$/u.test(f.name) &&
        typeof f.formula === "string" &&
        f.formula.length <= 8192 &&
        /^=LAMBDA\s*\(/i.test(f.formula),
    ) &&
    new Set(list.map((f) => f.name.toUpperCase())).size === list.length
  );
}
export function functionLookup(data) {
  const names = workbookFunctions(data);
  return new Map(names.map((f) => [f.name.toUpperCase(), f.formula]));
}

// Preserve quoted literals and escape apostrophes when the new sheet name
// contains spaces or punctuation. External workbook references stay intact.
export function renameInDefinition(
  formula: string,
  oldName: string,
  newName: string,
) {
  return formula.replace(
    /"(?:""|[^"])*"|'(?:''|[^'])*'!|[\p{L}\p{N}_.\\]+!/gu,
    (token, pos) => {
      if (token.startsWith('"') || formula[pos - 1] === "]") return token;
      const name = token
        .slice(0, -1)
        .replace(/^'|'$/g, "")
        .replaceAll("''", "'");
      return name.toUpperCase() === oldName.toUpperCase()
        ? "'" + newName.replaceAll("'", "''") + "'!"
        : token;
    },
  );
}
