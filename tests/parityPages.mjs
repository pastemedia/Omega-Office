import { Document, Footer, Paragraph, TextRun, PageNumber, Packer } from "docx";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

export async function parityPages(p, dir, native) {
  const input = path.join(dir, "Facing chapters.docx");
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
                PageNumber.TOTAL_PAGES,
              ],
            }),
          ],
        }),
      ],
    });

  const titles = [
    "Planning the edition",
    "Choosing paper",
    "Proofing colour",
    "Final inspection",
  ];
  const sections = titles.map((text, i) => ({
    properties: {
      type: [undefined, "oddPage", "evenPage", "evenPage"][i],
      page: {
        size:
          i === 1
            ? { width: 12240, height: 15840, orientation: "landscape" }
            : { width: 11906, height: 16838 },
        pageNumbers:
          i < 2
            ? { start: 1, formatType: i ? "decimal" : "lowerRoman" }
            : undefined,
      },
    },
    footers: i
      ? undefined
      : { default: footer("Press guide"), even: footer("Studio") },
    children: [
      new Paragraph({
        children: [
          new TextRun({ text, size: 42, bold: true, color: "15574F" }),
        ],
      }),
      new Paragraph(
        [
          "Plan the cover, endpapers and signatures before committing to a print run.",
          "Check opacity and grain direction with a folded sample.",
          "Compare the proof with the approved swatch in daylight.",
          "Inspect the binding and trim before packing.",
        ][i],
      ),
    ],
  }));
  fs.writeFileSync(
    input,
    await Packer.toBuffer(
      new Document({ evenAndOddHeaderAndFooters: true, sections }),
    ),
  );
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

    assert.deepEqual(
      await p
        .locator(".page hr[data-section]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.section)),
      ["Odd page", "Even page", "Even page"],
    );
  }
  await open(input);
  const name = "Press guide";
  await label("Project name").fill(name);
  const dest = path.join(dir, name + ".docx");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (dl) await (await dl).saveAs(dest);
  for (let i = 0; i < 120 && !fs.existsSync(dest); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(dest));

  const xml = await z.file("word/document.xml").async("string");
  assert.deepEqual(
    [...xml.matchAll(/<w:type w:val="(oddPage|evenPage)"/g)].map((m) => m[1]),
    ["oddPage", "evenPage", "evenPage"],
  );
  await home();
  await open(dest);
  await label("Project name").fill(name);
  await p.evaluate(() => {
    window.parityLabels = [];
    window.parityListener = () => {
      const rule = Array.from(document.querySelectorAll("style"))
        .map((sheet) => sheet.textContent)
        .join("")
        .match(/@counter-style omegaPdfLabels\{[^}]*symbols:([^;]+)/);
      if (rule)
        window.parityLabels.push(
          Array.from(rule[1].matchAll(/"([^"]*)"/g), (m) =>
            m[1].replace(/\\([a-f0-9]+) /g, (_, hex) =>
              String.fromCodePoint(parseInt(hex, 16)),
            ),
          ),
        );
    };
  });
  async function desktopPdf(count) {
    await p.evaluate(() => {
      window.removeEventListener("beforeprint", window.parityListener);
      window.addEventListener("beforeprint", window.parityListener);
    });
    const file = path.join(dir, name + ".pdf");
    if (!native) {
      await p.evaluate(() => {
        window.office = {
          printBytes: async () =>
            new Uint8Array(await window.measureParityPdf()),
          save: async (name, bytes) =>
            window.saveParityPdf(name, Array.from(bytes)),
        };
      });
    }
    try {
      await click("Export");
      await click("PDF");
      for (let i = 0; i < 160 && !fs.existsSync(file); i++) await delay(100);
      const doc = await PDFDocument.load(fs.readFileSync(file));
      assert.equal(doc.getPageCount(), count);
      assert.ok(doc.getPages().every((page) => !page.node.Annots()?.size()));
      const labels = await p.evaluate(() => window.parityLabels.splice(0));

      assert.deepEqual(labels, [
        ["i / 6", "\u200b", "1 / 6", "2 / 6", "\u200b", "4 / 6"],
      ]);
      assert.deepEqual(
        doc.getPages().map((sheet) => sheet.getWidth() > sheet.getHeight()),
        [false, false, true, false, false, false],
      );
      assert.deepEqual(doc.getPage(1).getSize(), doc.getPage(0).getSize());
      assert.deepEqual(doc.getPage(4).getSize(), doc.getPage(3).getSize());
    } finally {
      if (!native) await p.evaluate(() => delete window.office);
    }
  }
  if (!native) {
    await p.exposeFunction("measureParityPdf", async () =>
      Array.from(
        await p.pdf({
          preferCSSPageSize: true,
          printBackground: true,
          tagged: true,
        }),
      ),
    );
    await p.exposeFunction("saveParityPdf", (filename, bytes) => {
      fs.writeFileSync(
        path.join(dir, path.basename(filename)),
        Buffer.from(bytes),
      );
      return true;
    });
  }
  await desktopPdf(6);

  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );

  const leaves = await p
    .locator(".leaf")
    .evaluateAll((nodes) => nodes.map((n) => n.textContent.trim()));
  assert.equal(leaves.length, 6);
  assert.deepEqual(
    leaves.filter((t) => !t),
    ["", ""],
  );
  for (const [i, j] of [0, 2, 3, 5].entries())
    assert.ok(leaves[j].includes(titles[i]));
  await click("← Editor");
  await p.evaluate(() => {
    window.removeEventListener("beforeprint", window.parityListener);
    delete window.parityLabels;
    delete window.parityListener;
  });
  await home();
  console.log(
    "Writer odd and even chapter starts, DOCX round trip, mixed paper PDF and blank book leaves passed",
  );
}
