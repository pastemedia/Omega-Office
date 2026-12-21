import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {
  Document,
  Paragraph,
  Packer,
  Table,
  TableRow,
  TableCell,
  TextRun,
} from "docx";

export async function writer25(p, dir) {
  const text = "A long entry, with formatting and accents e\u0301. ".repeat(
    145,
  );
  const cell = (value, bold = false) =>
    new TableCell({
      children: [
        new Paragraph({ children: [new TextRun({ text: value, bold })] }),
      ],
    });
  const table = new Table({
    rows: [
      new TableRow({
        tableHeader: true,
        children: [cell("Item"), cell("Notes")],
      }),
      new TableRow({ children: [cell("Alpha"), cell(text, true)] }),
      new TableRow({ children: [cell("Beta"), cell("Final")] }),
    ],
  });
  const file = path.join(dir, "TallRow.docx");
  fs.writeFileSync(
    file,
    await Packer.toBuffer(new Document({ sections: [{ children: [table] }] })),
  );
  await p.locator("main>input").setInputFiles(file);
  await p.locator(".page td").first().click();
  await p.getByText("Book layout", { exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const parts = await p.locator(".typeset table").evaluateAll((tables) =>
    tables.map((t) => ({
      header: t.rows[0].textContent,
      rows: Array.from(t.tBodies[0].rows, (r) =>
        Array.from(r.cells, (c) => c.textContent),
      ),
      fits: t.parentElement.scrollHeight <= t.parentElement.clientHeight + 1,
    })),
  );
  assert.ok(parts.length >= 3);
  assert.ok(parts.every((part) => part.header === "ItemNotes" && part.fits));
  const rows = parts.flatMap((t) => t.rows);
  assert.deepEqual(rows.pop(), ["Beta", "Final"]);
  assert.equal(rows.map((r) => r[0]).join(""), "Alpha");
  assert.equal(rows.map((r) => r[1]).join(""), text);
  await p.getByText("← Editor", { exact: true }).click();
  await p.getByTitle("Home", { exact: true }).click();
  console.log("Tall row continuation and repeated headers passed");
}
