import { Document, Footer, Paragraph, TextRun, PageNumber, Packer } from "docx";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

export async function sectionCounts(p, dir, native) {
  const input = path.join(dir, "Local totals.docx");
  const footer = (label) =>
    new Footer({
      children: [
        new Paragraph({
          children: [
            new TextRun({
              children: [
                label + "  ",
                PageNumber.CURRENT,
                " / ",
                PageNumber.TOTAL_PAGES_IN_SECTION,
              ],
            }),
          ],
        }),
      ],
    });
  const chapters = [
    [
      [
        "Before going to press",
        "Check the sheet size and grain direction before choosing a binding.",
      ],
      [
        "Check the proof",
        "Compare the approved sample with the production stock.",
      ],
    ],
    [
      ["On the press", "Confirm the colour sequence with the press operator."],
      ["Registration", "Inspect the register marks under magnification."],
      ["Ink and drying", "Allow the sheet to dry before measuring the colour."],
    ],
    [["Finishing", "Fold a sample and inspect the spine for cracking."]],
  ];
  const sections = chapters.map((pages, i) => ({
    properties: {
      titlePage: i === 0,
      page: {
        pageNumbers: {
          start: 1,
          formatType: i === 0 ? "lowerRoman" : "decimal",
        },
      },
    },
    footers: i
      ? undefined
      : {
          default: footer("Guide"),
          even: footer("Studio"),
          first: footer("Proof"),
        },
    children: pages.flatMap(([title, copy], j) => [
      new Paragraph({
        pageBreakBefore: j > 0,
        spacing: { before: 720, after: 320 },
        children: [
          new TextRun({ text: title, size: 42, bold: true, color: "15574F" }),
        ],
      }),
      new Paragraph({
        children: [new TextRun({ text: copy, size: 25, color: "203548" })],
      }),
    ]),
  }));
  const original = await JSZip.loadAsync(
    await Packer.toBuffer(
      new Document({ evenAndOddHeaderAndFooters: true, sections }),
    ),
  );
  for (const part of original.file(/^word\/footer\d+.xml$/)) {
    const text = await part.async("string");
    assert.match(text, />SECTIONPAGES</);
    original.file(
      part.name,
      text
        .replace(
          ">SECTIONPAGES</w:instrText>",
          ">SECTION</w:instrText></w:r><w:r><w:instrText>PAGES</w:instrText>",
        )
        .replaceAll(
          '<w:fldChar w:fldCharType="end"/>',
          '<w:t>997</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/>',
        ),
    );
  }
  fs.writeFileSync(input, await original.generateAsync({ type: "nodebuffer" }));
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  async function open(file) {
    await p.locator("main>input").setInputFiles(file);
    await p
      .locator(".page hr[data-section]")
      .nth(1)
      .waitFor({ state: "attached" });
    if (await p.getByText("Dismiss", { exact: true }).count())
      await click("Dismiss");
    await click("Word tools");
    await p
      .locator(".wordPanel")
      .getByText("Pagination", { exact: true })
      .click();
    for (const which of ["", "first ", "even "])
      assert.ok(
        await label("Include " + which + "section page count").isChecked(),
      );
  }
  async function controls() {
    await p
      .locator(".wordPanel")
      .getByText("Sections", { exact: true })
      .click();
    await click("Section 2 headers and footers");
  }
  const close = () => p.getByTitle("Close Word tools").click();
  await open(input);
  await label("Include first page count").check();
  await controls();
  await label("Section 2 footer link to previous").uncheck();
  assert.ok(await label("Section 2 footer section page count").isChecked());
  await label("Section 2 footer").fill("Press");
  await label("Section 2 footer page count").check();
  await close();
  const name = "Section totals";
  await label("Project name").fill(name);
  const dest = path.join(dir, name + ".docx");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (dl) await (await dl).saveAs(dest);
  for (let i = 0; i < 120 && !fs.existsSync(dest); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(dest));
  const parts = await Promise.all(
    z.file(/^word\/footer\d+.xml$/).map((f) => f.async("string")),
  );
  assert.equal(
    parts.filter((text) => text.includes(">SECTIONPAGES<")).length,
    4,
  );
  assert.equal(parts.filter((text) => text.includes(">NUMPAGES<")).length, 2);
  assert.doesNotMatch(parts.join(""), />997</);
  await home();
  await open(dest);
  await controls();
  assert.equal(await label("Section 2 footer").inputValue(), "Press");
  assert.ok(await label("Section 2 footer section page count").isChecked());
  await close();
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const actual = await p
    .locator(".leaf .folio")
    .evaluateAll((nodes) =>
      nodes.map((n) => n.textContent.replace(/\s+/g, " ").trim()),
    );
  assert.deepEqual(actual, [
    "Proof · i / 2 · 6 total",
    "Studio · ii / 2",
    "Press · 1 / 3 · 6 total",
    "Studio · 2 / 3",
    "Press · 3 / 3 · 6 total",
    "Studio · 1 / 1",
  ]);
  const pdf = path.join(dir, name + " - Book.pdf");
  if (native) {
    await click("Export book PDF");
    for (let i = 0; i < 180 && !fs.existsSync(pdf); i++) await delay(100);
  } else
    await p.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
  assert.equal(
    (await PDFDocument.load(fs.readFileSync(pdf))).getPageCount(),
    6,
  );
  await click("← Editor");
  await click("Word tools");
  const panel = p.locator(".wordPanel");
  await panel.getByText("Pagination", { exact: true }).click();
  await p.locator(".page p").filter({ hasText: "Fold a sample" }).click();
  await p.keyboard.press("End");
  await panel
    .getByRole("group", { name: "Page break before", exact: true })
    .getByRole("button", { name: "On", exact: true })
    .click();
  await close();
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const reflow = await p
    .locator(".leaf .folio")
    .evaluateAll((nodes) =>
      nodes.map((n) => n.textContent.replace(/\s+/g, " ").trim()),
    );
  assert.deepEqual(reflow, [
    "Proof · i / 2 · 7 total",
    "Studio · ii / 2",
    "Press · 1 / 3 · 7 total",
    "Studio · 2 / 3",
    "Press · 3 / 3 · 7 total",
    "Studio · 1 / 2",
    "Press · 2 / 2 · 7 total",
  ]);
  await click("← Editor");
  await home();
  console.log(
    "Live SECTIONPAGES, split instructions, cached results, linked footers, mixed totals, Roman numbering and six-page book PDF passed",
  );
}
