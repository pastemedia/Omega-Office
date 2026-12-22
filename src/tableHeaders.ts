// Keep the DOM row group used by print and the DOCX repeat flags in sync.
// Refuse to cut a vertical merge in half when changing the header boundary.
export function repeatRows(table: HTMLTableElement, count: number) {
  const rows = Array.from(table.rows);
  if (count < 0 || (count >= rows.length && count > 0))
    throw Error("Leave at least one body row below the headings.");
  const headers = rows.slice(0, count);
  if (
    headers.some((row, i) =>
      Array.from(row.cells).some((c) => !c.rowSpan || i + c.rowSpan > count),
    )
  )
    throw Error("Include all rows of the vertically merged heading.");
  const restored = rows
    .slice(count)
    .filter((row) => row.parentElement === table.tHead);
  if (restored.length)
    (table.tBodies[0] ?? table.createTBody()).prepend(...restored);
  for (const row of rows.slice(count)) delete row.dataset.repeat;
  if (!count) table.tHead?.remove();
  else {
    const head = table.createTHead();
    for (const row of headers) {
      row.dataset.repeat = "yes";
      head.append(row);
    }
  }
}
