import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import JSZip from "jszip";
import { PDFDocument, degrees } from "pdf-lib";
import pptxgen from "pptxgenjs";
export async function pages(p, dir, native) {
  const label = (name) => p.getByLabel(name, { exact: true });
  const save = async (text, file) => {
    const dest = path.join(dir, file);
    const download = native ? null : p.waitForEvent("download");
    await p.getByText(text, { exact: true }).click();
    if (download) await (await download).saveAs(dest);
    for (let i = 0; i < 150 && !fs.existsSync(dest); i++) await delay(100);
    return fs.readFileSync(dest);
  };
  const deck = new pptxgen();
  const slide = deck.addSlide();
  slide.addText([
    { text: "Revenue", options: { bold: true } },
    { text: " FY25", options: { italic: true } },
  ]);
  slide.addNotes("Speaker notes");
  deck.addSlide().addText("Keep me");
  const original = await JSZip.loadAsync(
    await deck.write({ outputType: "arraybuffer" }),
  );
  const source = path.join(dir, "Report.pptx");
  fs.writeFileSync(
    source,
    await original.generateAsync({ type: "nodebuffer" }),
  );
  await label("Original Office file").setInputFiles(source);
  await label("Slide 1 · Run 1").fill("Income & expenses");
  await label("Notes 1 · Run 1").fill("Talk track");
  const copy = await JSZip.loadAsync(
    await save("Save edited copy", "Report - Edited.pptx"),
  );
  for (const [name, part] of Object.entries(original.files)) {
    if (part.dir) continue;
    const now = await copy.file(name).async("string");
    if (name === "ppt/slides/slide1.xml") {
      assert.match(now, /Income &amp; expenses/);
      assert.match(now, /FY25/);
      assert.match(now, /i="1"/);
      assert.match(now, /b="1"/);
    } else if (name === "ppt/notesSlides/notesSlide1.xml")
      assert.match(now, /Talk track/);
    else
      assert.deepEqual(
        await copy.file(name).async("nodebuffer"),
        await part.async("nodebuffer"),
        name,
      );
  }
  console.log(
    "PPTX text and notes changed with all other package parts intact",
  );
  const files = [];
  for (const heights of [[200, 300], [400]]) {
    const doc = await PDFDocument.create();
    for (const h of heights) {
      const page = doc.addPage([180, h]);
      page.setRotation(degrees(90));
      page.setTrimBox(5, 5, 170, h - 10);
    }
    const file = path.join(dir, "Input" + files.length + ".pdf");
    fs.writeFileSync(file, await doc.save());
    files.push(file);
  }
  await label("PDF sources").setInputFiles(files);
  await label("Page range 1").fill("0");
  assert.ok(await p.getByText("Save PDF copy", { exact: true }).isDisabled());
  await label("Page range 1").fill("2-1,2");
  await p.getByTitle("Rotate selection", { exact: true }).first().click();
  await p.getByTitle("Move selection down", { exact: true }).first().click();
  const pdf = await PDFDocument.load(await save("Save PDF copy", "Pages.pdf"));
  assert.deepEqual(
    pdf
      .getPages()
      .map((page) => [
        page.getHeight(),
        page.getRotation().angle,
        page.getTrimBox().height,
      ]),
    [
      [400, 90, 390],
      [300, 180, 290],
      [200, 180, 190],
      [300, 180, 290],
    ],
  );
  console.log(
    "PDF selection validation, merging, rotation, ordering and trim boxes passed",
  );
}
