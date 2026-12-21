export const hiddenSheet = (s) => ["hidden", "veryHidden"].includes(s?.state);
export const enabled = (value) => ["1", "true", "on"].includes(value);
export const protectedSheet = (s) => enabled(s.protect?.sheet);
export const protectedBook = (data) =>
  enabled(data[0]?.structure?.lockStructure);
export function toggleProtection(current, flag) {
  if (
    Object.keys(current || {}).some((key) =>
      /password|hashvalue|algorithmname/i.test(key),
    )
  )
    throw Error(
      "This file uses password protection. Omega preserves it but cannot change it.",
    );
  return { ...current, [flag]: enabled(current?.[flag]) ? "0" : "1" };
}

// Check the complete mutation, including changes originating in bulk tools.
export function blocked(before, after) {
  if (!after.some((s) => !hiddenSheet(s)))
    return "Keep at least one worksheet visible";
  if (
    protectedBook(before) &&
    (before.length !== after.length ||
      before.some(
        (s, i) =>
          s.name !== after[i].name ||
          s.state !== after[i].state ||
          s.structure !== after[i].structure,
      ))
  )
    return "Unprotect the workbook to change worksheet structure";
  for (const s of before) {
    if (!protectedSheet(s)) continue;
    const next = after.find((a) => a.name === s.name);
    if (s === next) continue;
    const msg = "Unprotect " + s.name + " to make this change";
    if (!next) return msg;
    for (const field of new Set([...Object.keys(s), ...Object.keys(next)])) {
      if (
        s[field] === next[field] ||
        [
          "state",
          "printSettings",
          "printHeader",
          "printFooter",
          "pageNumbers",
          "repeat",
        ].includes(field)
      )
        continue;
      if (field !== "cells") return msg;
      for (const key of new Set([
        ...Object.keys(s.cells),
        ...Object.keys(next.cells),
      ]))
        if (!s.editable?.[key] && s.cells[key] !== next.cells[key]) return msg;
    }
  }
}
