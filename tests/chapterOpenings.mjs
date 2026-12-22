import {
  Document,
  Header,
  Footer,
  Paragraph,
  TextRun,
  PageNumber,
  Packer,
} from "docx";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

export async function chapterOpenings(p, dir, native) {
  const input = path.join(dir, "Press handbook.docx");
  const header = (t) => new Header({ children: [new Paragraph(t)] });
  const footer = (t, number = true) =>
    new Footer({
      children: [
        new Paragraph({
          children: [
            new TextRun({
              children: [t, ...(number ? ["  ", PageNumber.CURRENT] : [])],
            }),
          ],
        }),
      ],
    });
  const body = (title, text, breakBefore = false) => [
    new Paragraph({
      pageBreakBefore: breakBefore,
      spacing: { before: 680, after: 200 },
      children: [
        new TextRun({ text: title, size: 46, bold: true, color: "15574F" }),
      ],
    }),
    new Paragraph({
      children: [new TextRun({ text, size: 26, color: "1C3247" })],
    }),
  ];
  const chapters = [
    {
      properties: { titlePage: true },
      headers: {
        first: header("Press handbook"),
        default: header("Workshop"),
        even: header("Bench notes"),
      },
      footers: {
        first: footer("Volume one"),
        default: footer("Production"),
        even: footer("Press room"),
      },
      children: body(
        "Paper and ink",
        "A pocket guide for the production team.",
      ),
    },
    {
      properties: {
        titlePage: true,
        page: { pageNumbers: { start: 7, formatType: "decimal" } },
      },
      headers: { first: header("Chapter two") },
      footers: { first: footer("Opening proof", false) },
      children: [
        ...body(
          "Choosing paper",
          "Check the stock against the approved sample.",
        ),
        ...body(
          "Grain direction",
          "Fold with the grain to prevent cracking.",
          true,
        ),
        ...body("Surface finish", "Check for scuffing after drying.", true),
      ],
    },
    {
      properties: { titlePage: false },
      children: body("Ink coverage", "Compare the proof under neutral light."),
    },
    {
      properties: { titlePage: true },
      children: body(
        "Finishing",
        "Allow the printed sheets to dry before binding.",
      ),
    },
  ];
  fs.writeFileSync(
    input,
    await Packer.toBuffer(
      new Document({ evenAndOddHeaderAndFooters: true, sections: chapters }),
    ),
  );
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const close = () => p.getByTitle("Close Word tools").click();
  async function open(file) {
    await p.locator("main>input").setInputFiles(file);
    await p
      .locator(".page hr[data-section]")
      .nth(2)
      .waitFor({ state: "attached" });
    if (await p.getByText("Dismiss", { exact: true }).count())
      await click("Dismiss");
    await click("Word tools");
    await p
      .locator(".wordPanel")
      .getByText("Pagination", { exact: true })
      .click();
    assert.ok(await label("Show first page number").isChecked());
  }
  async function sections() {
    await p
      .locator(".wordPanel")
      .getByText("Sections", { exact: true })
      .click();
    for (const i of [2, 3, 4])
      await click("Section " + i + " headers and footers");
    assert.ok(await label("Section 2 different first page").isChecked());
    assert.ok(!(await label("Section 3 different first page").isChecked()));
    assert.ok(await label("Section 4 different first page").isChecked());
    assert.ok(
      await label("Section 4 first header link to previous").isChecked(),
    );
  }
  await open(input);
  await label("Include first page count").check();
  await sections();
  assert.equal(
    await label("Section 2 first header").inputValue(),
    "Chapter two",
  );
  await label("Section 2 first header").fill("Stock & grain");
  assert.equal(
    await label("Section 4 first header").inputValue(),
    "Stock & grain",
  );
  await label("Section 4 first footer link to previous").uncheck();
  await label("Section 4 first footer").fill("Binding");
  await label("Section 4 first footer page numbers").check();
  await label("Section 4 different first page").uncheck();
  await label("Section 4 different first page").check();
  assert.equal(await label("Section 4 first footer").inputValue(), "Binding");
  await close();
  const name = "Chapter openings";
  await label("Project name").fill(name);
  const dest = path.join(dir, name + ".docx");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (dl) await (await dl).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(dest));
  const xml = await z.file("word/document.xml").async("string");
  assert.equal((xml.match(/<w:titlePg\s*\/>/g) || []).length, 3);
  assert.equal(
    (xml.match(/<w:headerReference[^>]*w:type="first"/g) || []).length,
    2,
  );
  assert.equal(
    (xml.match(/<w:footerReference[^>]*w:type="first"/g) || []).length,
    3,
  );
  await home();
  await open(dest);
  assert.ok(await label("Include first page count").isChecked());
  await sections();
  assert.equal(
    await label("Section 4 first header").inputValue(),
    "Stock & grain",
  );
  assert.equal(await label("Section 4 first footer").inputValue(), "Binding");
  assert.ok(await label("Section 4 first footer page numbers").isChecked());
  await close();
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, name + ".pdf"), bytes);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 6);
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const pages = await p
    .locator(".leaf")
    .evaluateAll((nodes) =>
      nodes.map((n) =>
        [".running", ".folio"].map((sel) =>
          n.querySelector(sel).textContent.replace(/\s+/g, " ").trim(),
        ),
      ),
    );
  assert.deepEqual(pages, [
    ["Press handbook", "Volume one · 1 / 6"],
    ["Stock & grain", "Opening proof"],
    ["Workshop", "Production · 8"],
    ["Bench notes", "Press room · 9"],
    ["Workshop", "Production · 10"],
    ["Stock & grain", "Binding · 11"],
  ]);
  await click("← Editor");
  await home();
  console.log(
    "Section opening text, skipped chapter links, independent first footers, page count, restart, DOCX reopen and six-page PDF passed",
  );
}
