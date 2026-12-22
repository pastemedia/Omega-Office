import { Document, Paragraph, Footer, TextRun, PageNumber, Packer } from "docx";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

export async function folios(p, dir, native) {
  const source = path.join(dir, "SectionNumbers.docx");
  const expected = ["iv", "v", "9", "10", "K", "L", "0", "1"];
  const sections = [
    ["Introduction", "lowerRoman", 4],
    ["Main text", "decimal", 9],
    ["Appendix", "upperLetter", undefined],
    ["Index", "decimal", 0],
  ].map(([heading, formatType, start]) => ({
    properties: { page: { pageNumbers: { formatType, start } } },
    footers: {
      default: new Footer({
        children: [
          new Paragraph({
            children: [
              new TextRun({
                children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES],
              }),
            ],
          }),
        ],
      }),
    },
    children: [
      new Paragraph(heading),
      new Paragraph({ text: heading + " continued", pageBreakBefore: true }),
    ],
  }));
  const original = await JSZip.loadAsync(
    await Packer.toBuffer(new Document({ sections })),
  );
  const footerPath = "word/footer1.xml";
  const marked = (await original.file(footerPath).async("string"))
    .replace(
      ">PAGE</w:instrText>",
      ">PA</w:instrText></w:r><w:r><w:instrText>GE</w:instrText>",
    )
    .replaceAll(
      '<w:fldChar w:fldCharType="end"/>',
      '<w:t>999</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/>',
    );
  assert.match(marked, /999/);
  original.file(footerPath, marked);
  fs.writeFileSync(
    source,
    await original.generateAsync({ type: "nodebuffer" }),
  );
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = async (file) => {
    await p.locator("main>input").setInputFiles(file);
    await p
      .locator(".page hr[data-section]")
      .nth(2)
      .waitFor({ state: "attached" });
    const markers = await p
      .locator(".page hr[data-section]")
      .evaluateAll((nodes) =>
        nodes.map((n) => [n.dataset.restart ?? "", n.dataset.numberFormat]),
      );
    assert.deepEqual(markers, [
      ["9", "decimal"],
      ["", "upperLetter"],
      ["0", "decimal"],
    ]);
  };
  await open(source);
  await click("Dismiss");
  await p.getByLabel("Project name", { exact: true }).fill("FolioProof");
  const dest = path.join(dir, "FolioProof.docx");
  const download = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (download) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const saved = await JSZip.loadAsync(fs.readFileSync(dest));
  const footer = await saved.file(footerPath).async("string");
  assert.doesNotMatch(footer, /999/);
  assert.match(footer, />PAGE</);
  assert.match(footer, />NUMPAGES</);
  const xml = await saved.file("word/document.xml").async("string");
  const pg = xml.match(/<w:pgNumType\b[^>]*>/g);
  assert.equal(pg.length, 4);
  assert.match(pg[2], /w:fmt="upperLetter"/);
  assert.doesNotMatch(pg[2], /w:start/);
  assert.match(pg[3], /w:start="0"/);
  await home();
  await open(dest);
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, "FolioProof.pdf"), bytes);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), expected.length);
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  assert.deepEqual(
    await p
      .locator(".leaf")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.folio)),
    expected,
  );
  await click("← Editor");
  await home();
  console.log(
    "Eight-page PDF, DOCX section starts, format-only continuation, zero restart and Book folios passed",
  );
}
