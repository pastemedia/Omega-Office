// A direct cell write is immutable. Keep its relationship to the prior map
// weak so the calculation hint cannot retain the whole undo chain.
const edits = new WeakMap<object, { prior: WeakRef<object>; key: string }>();
export function editedCells(cells, key, value) {
  const next = { ...cells, [key]: value };
  edits.set(next, { prior: new WeakRef(cells), key });
  return next;
}
export function changedCell(before, after) {
  const forward = edits.get(after),
    reverse = edits.get(before);
  return forward?.prior.deref() === before
    ? forward.key
    : reverse?.prior.deref() === after
      ? reverse.key
      : undefined;
}

type Entry =
  | { snapshot: any }
  | { sheet: number; key: string; present: boolean; value: any };

export function historyEntry(type: number, before, after): Entry {
  if (type === 1 && before.length === after.length) {
    const sheet = before.findIndex((item, i) => item !== after[i]);
    if (
      sheet >= 0 &&
      before.every((item, i) => i === sheet || item === after[i])
    ) {
      const old = before[sheet],
        next = after[sheet];
      const key = changedCell(old.cells, next.cells);
      // A date edit may change both the value and the number format.
      // Multi-field operations always use the full history path.
      if (
        key !== undefined &&
        Object.keys(old).length === Object.keys(next).length &&
        Object.keys(old).every(
          (k) =>
            k === "cells" || (Object.hasOwn(next, k) && old[k] === next[k]),
        )
      ) {
        return {
          sheet,
          key,
          present: Object.hasOwn(old.cells, key),
          value: old.cells[key],
        };
      }
    }
  }
  return { snapshot: before };
}

export function restoreHistory(entry: Entry, current) {
  if ("snapshot" in entry) return { data: entry.snapshot, index: 0 };
  const { sheet, key, present, value } = entry;
  const data = current.slice(),
    old = data[sheet];
  const cells = editedCells(old.cells, key, value);
  if (!present) delete cells[key];
  data[sheet] = { ...old, cells };
  return { data, index: sheet };
}
