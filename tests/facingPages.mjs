import {
  Document,
  Paragraph,
  Header,
  Footer,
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
export async function facingPages(p, dir, native) {
  const file = path.join(dir, "Field guide.docx");
  const header = (text) => new Header({ children: [new Paragraph(text)] });
  const footer = (text, number) =>
    new Footer({
      children: [
        new Paragraph({
          children: [
            new TextRun({
              children: [
                text,
                ...(number
                  ? ["  ", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES]
                  : []),
              ],
            }),
          ],
        }),
      ],
    });
  const chapters = [
    [
      "A field guide to paper",
      "A short reference for the press room.",
      "Grain direction",
      "Fold with the grain for a cleaner spine.",
    ],
    [
      "Choosing a finish",
      "Use uncoated paper for notes and pencil marks.",
      "Checking a proof",
      "Review the printed sample in daylight before approval.",
    ],
  ];
  const sections = chapters.map(([title, intro, next, body], i) => ({
    properties: {
      titlePage: i === 0,
      page: { pageNumbers: { start: i ? 7 : 1, formatType: "decimal" } },
    },
    headers: {
      first: header("Studio handbook"),
      default: header(i ? "Finishes" : "Paper selection"),
      even: header(i ? "Production" : "Materials"),
    },
    footers: {
      first: footer("First edition", false),
      default: footer(i ? "Final checks" : "Field notes", true),
      even: footer("Working copy", false),
    },
    children: [title, intro, next, body].map(
      (text, j) =>
        new Paragraph({
          pageBreakBefore: j === 2,
          spacing: { before: j % 2 ? 240 : 850 },
          children: [
            new TextRun({
              text,
              size: j % 2 ? 26 : 48,
              bold: !(j % 2),
              color: j % 2 ? "243544" : "126351",
            }),
          ],
        }),
    ),
  }));
  fs.writeFileSync(
    file,
    await Packer.toBuffer(
      new Document({ evenAndOddHeaderAndFooters: true, sections }),
    ),
  );
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  async function open(f) {
    await p.locator("main>input").setInputFiles(f);
    await p
      .locator(".page hr[data-section]")
      .first()
      .waitFor({ state: "attached" });
    if (await p.getByText("Dismiss", { exact: true }).count())
      await click("Dismiss");
    await click("Word tools");
    await p
      .locator(".wordPanel")
      .getByText("Pagination", { exact: true })
      .click();
    assert.ok(await label("Different odd and even pages").isChecked());
    assert.ok(await label("Different first page").isChecked());
    assert.equal(await label("Even page header").inputValue(), "Materials");
  }
  const close = () => p.getByTitle("Close Word tools").click();
  async function section() {
    await p
      .locator(".wordPanel")
      .getByText("Sections", { exact: true })
      .click();
    await click("Section 2 headers and footers");
  }
  await open(file);
  assert.equal(await label("Even page footer").inputValue(), "Working copy");
  assert.ok(!(await label("Even page numbers").isChecked()));
  await label("Even page footer").fill("Press room");
  await label("Even page numbers").check();
  await label("Different odd and even pages").uncheck();
  await label("Different odd and even pages").check();
  assert.equal(await label("Even page footer").inputValue(), "Press room");
  await section();
  assert.equal(await label("Section 2 header").inputValue(), "Finishes");
  assert.equal(await label("Section 2 footer").inputValue(), "Final checks");
  assert.equal(await label("Section 2 even header").inputValue(), "Production");
  assert.equal(
    await label("Section 2 even footer").inputValue(),
    "Working copy",
  );
  await label("Section 2 header").fill("Finishes & proofs");
  await label("Section 2 even header").fill("");
  await label("Section 2 even footer link to previous").check();
  await label("Section 2 footer page count").uncheck();
  assert.equal(await label("Section 2 even footer").inputValue(), "Press room");
  await close();
  const name = "Facing pages";
  await label("Project name").fill(name);
  const dest = path.join(dir, name + ".docx");
  const download = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (download) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const zip = await JSZip.loadAsync(fs.readFileSync(dest));
  assert.match(
    await zip.file("word/settings.xml").async("string"),
    /<w:evenAndOddHeaders\s*\/>/,
  );
  const xml = await zip.file("word/document.xml").async("string");
  for (const part of ["header", "footer"])
    assert.equal(
      (
        xml.match(
          new RegExp("<w:" + part + 'Reference[^>]*w:type="even"', "g"),
        ) || []
      ).length,
      part === "header" ? 2 : 1,
    );
  const footers = await Promise.all(
    zip.file(/^word\/footer\d+.xml$/).map((x) => x.async("string")),
  );
  const even = footers.filter((x) => x.includes("Press room"));
  assert.equal(even.length, 1);
  for (const text of even) {
    assert.match(text, />PAGE</);
    assert.doesNotMatch(text, /NUMPAGES/);
  }
  await home();
  await open(dest);
  assert.ok(await label("Even page numbers").isChecked());
  assert.ok(!(await label("Include even page count").isChecked()));
  assert.equal(await label("Even page footer").inputValue(), "Press room");
  await section();
  assert.ok(await label("Section 2 even footer link to previous").isChecked());
  assert.ok(
    !(await label("Section 2 even header link to previous").isChecked()),
  );
  assert.equal(await label("Section 2 even header").inputValue(), "");
  assert.equal(
    await label("Section 2 header").inputValue(),
    "Finishes & proofs",
  );
  assert.ok(!(await label("Section 2 footer page count").isChecked()));
  await close();
  try {
    await p.emulateMedia({ media: "print" });
    assert.equal(
      await p
        .locator(".writerStudio .page")
        .first()
        .evaluate((el) => getComputedStyle(el).boxShadow),
      "none",
    );
  } finally {
    await p.emulateMedia({ media: null });
  }
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, name + ".pdf"), bytes);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 4);
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const pages = await p
    .locator(".leaf")
    .evaluateAll((nodes) =>
      nodes.map((n) =>
        [".running", ".folio"].map((selector) =>
          n.querySelector(selector).textContent.replace(/\s+/g, " ").trim(),
        ),
      ),
    );
  assert.deepEqual(pages, [
    ["Studio handbook", "First edition"],
    ["Materials", "Press room · 2"],
    ["Finishes & proofs", "Final checks · 7"],
    ["", "Press room · 8"],
  ]);
  await click("← Editor");
  await home();
  // A header introduced in chapter two must never leak into chapter one.
  const linked = path.join(dir, "Linked chapters.docx");
  fs.writeFileSync(
    linked,
    await Packer.toBuffer(
      new Document({
        sections: [
          { children: [new Paragraph("Opening")] },
          {
            headers: { default: header("Reference") },
            footers: { default: footer("Appendix", true) },
            children: [new Paragraph("Definitions")],
          },
          { children: [new Paragraph("Glossary")] },
        ],
      }),
    ),
  );
  await p.locator("main>input").setInputFiles(linked);
  await p
    .locator(".page hr[data-section]")
    .nth(1)
    .waitFor({ state: "attached" });
  await click("Dismiss");
  await click("Word tools");
  await section();
  assert.equal(await label("Section 2 header").inputValue(), "Reference");
  await click("Section 3 headers and footers");
  assert.ok(await label("Section 3 header link to previous").isChecked());
  assert.equal(await label("Section 3 footer").inputValue(), "Appendix");
  await label("Section 2 header").fill("Reference guide");
  assert.equal(await label("Section 3 header").inputValue(), "Reference guide");
  await label("Section 3 footer link to previous").uncheck();
  assert.ok(await label("Section 3 footer page count").isChecked());
  await label("Section 3 footer").fill("Glossary");
  await close();
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const leaves = await p
    .locator(".leaf")
    .evaluateAll((nodes) => nodes.map((n) => n.textContent));
  assert.equal(leaves.length, 3);
  assert.doesNotMatch(leaves[0], /Reference|Appendix/);
  assert.match(leaves[1], /Reference guide.*Appendix/);
  assert.match(leaves[2], /Reference guide.*Glossary.*Glossary/);
  await click("← Editor");
  await home();
  console.log(
    "Facing pages DOCX chapter links, blank overrides, headers, footers, first page, independent totals, section restart and four-page PDF passed",
  );
}
