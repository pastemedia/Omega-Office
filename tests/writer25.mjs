import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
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

export async function writer25(p, dir, native = false) {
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
  const line = (text, options = {}) =>
    new TableRow({
      cantSplit: true,
      children: [
        new TableCell({ children: [new Paragraph({ text, ...options })] }),
      ],
    });
  const pairs = Array.from({ length: 24 }, (_, i) => [
    line("Section " + (i + 1), {
      keepNext: true,
      pageBreakBefore: i === 0 || i === 1,
    }),
    line("Details " + (i + 1)),
  ]).flat();
  const story = Array.from(
    { length: 320 },
    (_, i) => "token" + String(i + 1).padStart(3, "0"),
  ).join(" ");
  const fixture = new Document({
    sections: [
      {
        children: [
          new Paragraph("Annual report"),
          new Paragraph({ text: "Schedule of entries", keepNext: true }),
          new Table({
            rows: [
              new TableRow({
                tableHeader: true,
                children: [cell("Register", true)],
              }),
              new TableRow({ children: [cell(story)] }),
              ...pairs,
              ...Array.from({ length: 40 }, (_, i) =>
                line("Appendix " + (i + 1), { keepNext: i < 39 }),
              ),
            ],
          }),
        ],
      },
    ],
  });
  const schedule = path.join(dir, "Schedule.docx");
  fs.writeFileSync(schedule, await Packer.toBuffer(fixture));
  await p.locator("main>input").setInputFiles(schedule);
  await p.locator(".page td").first().click();
  await p.getByText("Book layout", { exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const leaves = await p.locator(".leaf .typeset").evaluateAll((nodes) =>
    nodes.map((n) => ({
      text: n.textContent,
      header: n.querySelector("thead")?.textContent,
      rows: Array.from(n.querySelectorAll("tbody tr"), (r) => r.textContent),
      fits: n.scrollHeight <= n.clientHeight + 1,
    })),
  );
  assert.ok(
    leaves.every(
      (page) => page.header === "Register" && page.fits && page.rows.length,
    ),
  );
  assert.match(leaves[0].text, /Schedule of entriesRegistertoken001/);
  assert.equal(
    leaves
      .flatMap((page) => page.rows)
      .filter((r) => r.startsWith("token"))
      .join(""),
    story,
  );
  for (let i = 1; i <= 24; i++) {
    const page = leaves.find((page) => page.rows.includes("Section " + i));
    assert.ok(page?.rows.includes("Details " + i), "Detached Section " + i);
    if (i <= 2) assert.equal(page.rows[0], "Section " + i);
  }
  assert.deepEqual(
    leaves.flatMap((page) => page.rows).filter((r) => r.startsWith("Appendix")),
    Array.from({ length: 40 }, (_, i) => "Appendix " + (i + 1)),
  );
  const pdf = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, "Schedule.pdf"), pdf);
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), leaves.length);
  await p.getByText("← Editor", { exact: true }).click();
  await p.getByTitle("Home", { exact: true }).click();
  console.log(
    "Table headings, explicit breaks, kept pairs, oversized chains and PDF count passed",
  );
}
