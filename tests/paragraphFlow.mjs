import { PDFDocument } from "pdf-lib";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { Document, Paragraph, Packer } from "docx";
import { setTimeout as delay } from "node:timers/promises";

export async function paragraphFlow(p, dir, native) {
  const file = path.join(dir, "Pagination.docx");
  const zip = await JSZip.loadAsync(
    await Packer.toBuffer(
      new Document({
        styles: {
          paragraphStyles: [
            {
              id: "Force",
              name: "New page",
              paragraph: {
                pageBreakBefore: true,
                keepLines: true,
                keepNext: true,
                widowControl: true,
              },
            },
            {
              id: "Together",
              name: "Continuous",
              basedOn: "Force",
              paragraph: { keepNext: false },
            },
          ],
        },
        sections: [
          {
            children: [
              new Paragraph("Introduction"),
              new Paragraph({ style: "Force", text: "First entry" }),
              new Paragraph({ style: "Force", text: "Second entry" }),
              new Paragraph({ style: "Together", text: "Third entry" }),
            ],
          },
        ],
      }),
    ),
  );
  const styles = await zip.file("word/styles.xml").async("string");
  zip.file(
    "word/styles.xml",
    styles.replace(
      /(<w:style [^>]*w:styleId="Together"[^>]*>.*?<w:pPr>)/s,
      '$1<w:pageBreakBefore w:val="0"/>',
    ),
  );
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
  const load = (f) => p.locator("main>input").setInputFiles(f);
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const para = (t) => p.locator(".page p").filter({ hasText: t });
  const panel = p.locator(".wordPanel");
  const control = (name, action) =>
    panel
      .getByRole("group", { name, exact: true })
      .getByRole("button", { name: action, exact: true })
      .click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = async () => {
    await click("Word tools");
    await panel.getByText("Pagination", { exact: true }).click();
  };
  const selectPair = async () => {
    await p.locator(".page").evaluate((root) => {
      const ps = root.querySelectorAll("p");
      const r = document.createRange();
      r.setStartBefore(ps[1]);
      r.setEndAfter(ps[2]);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      root.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    await panel.getByText("2 selected paragraphs").waitFor();
  };
  const snapshot = () =>
    p
      .locator(".page p")
      .evaluateAll((ps) =>
        ps
          .slice(1)
          .map(({ style: s }) => [
            s.breakBefore,
            s.breakInside,
            s.breakAfter,
            s.widows,
            s.orphans,
          ]),
      );
  await load(file);
  await para("First entry").waitFor();
  assert.equal((await snapshot())[2][0], "auto");
  await open();
  await selectPair();
  for (const k of [
    "Keep with next",
    "Keep lines together",
    "Page break before",
    "Widow and orphan control",
  ])
    await control(k, "Off");
  await para("Second entry").click();
  await p.keyboard.press("End");
  await control("Page break before", "Reset");
  await control("Widow and orphan control", "Reset");
  await selectPair();

  await panel.getByText("Page break before (mixed)").waitFor();
  assert.deepEqual((await snapshot()).slice(0, 2), [
    ["auto", "auto", "auto", "1", "1"],
    ["page", "auto", "auto", "2", "2"],
  ]);
  await p.getByTitle("Close Word tools").click();
  const out = path.join(dir, "FlowOverrides.docx");
  await p.getByLabel("Project name", { exact: true }).fill("FlowOverrides");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const result = await JSZip.loadAsync(fs.readFileSync(out));
  const doc = await result.file("word/document.xml").async("string");
  const definitions = await result.file("word/styles.xml").async("string");
  const paragraphs = doc.match(/<w:p(?: |>).*?<\/w:p>/gs);
  const first = paragraphs.find((x) => x.includes("First entry"));
  const second = paragraphs.find((x) => x.includes("Second entry"));
  for (const name of [
    "keepNext",
    "keepLines",
    "pageBreakBefore",
    "widowControl",
  ])
    assert.match(first, new RegExp("<w:" + name + ' w:val="(?:false|0)"'));
  assert.doesNotMatch(second, /<w:(?:pageBreakBefore|widowControl)\b/);
  assert.match(definitions, /<w:pageBreakBefore w:val="0"/);
  await home();
  await load(out);
  await para("Third entry").waitFor();
  assert.deepEqual(await snapshot(), [
    ["auto", "", "", "1", "1"],
    ["page", "", "", "2", "2"],
    ["auto", "avoid", "", "2", "2"],
  ]);
  await p.evaluate(() => document.fonts.ready.then(() => true));
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, "FlowOverrides.pdf"), bytes);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 2);
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  assert.deepEqual(await p.locator(".typeset").allTextContents(), [
    "IntroductionFirst entry",
    "Second entryThird entry",
  ]);
  await click("← Editor");
  await home();
  console.log(
    "Writer multi-paragraph selection, mixed controls, style resets, explicit Off and two-page DOCX reimport passed",
  );
}
